const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { Duplex } = require('node:stream');
const { createAppServer } = require('../src/server');

class MockSocket extends Duplex {
  constructor() {
    super();
    this.remoteAddress = '127.0.0.1';
    this.encrypted = false;
  }
  _read() {}
  _write(chunk, encoding, callback) {
    callback();
  }
}

function dispatch(server, pathname, options = {}) {
  return new Promise((resolve, reject) => {
    const socket = new MockSocket();
    const req = new http.IncomingMessage(socket);
    req.method = (options.method || 'GET').toUpperCase();
    req.url = pathname;
    req.headers = {
      host: 'localhost',
      'content-type': 'application/json',
      ...(options.headers || {})
    };

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      return origWrite(chunk, encoding, cb);
    };
    res.end = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      origEnd(chunk, encoding, cb);
      const raw = Buffer.concat(chunks).toString('utf8');
      let data = raw;
      try {
        data = JSON.parse(raw);
      } catch {
        // non-JSON response (e.g. HTML)
      }
      resolve({ status: res.statusCode, headers: res.getHeaders(), data });
    };

    res.on('error', reject);
    server.emit('request', req, res);

    if (options.body) {
      req.push(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.push(null);
  });
}

describe('Hệ thống Quản lý Bệnh nhân, Admin & Hồ sơ Khám bệnh API', () => {
  let server;
  let tmpDir;
  let adminToken;
  let doctorToken;
  let receptionistToken;
  let createdPatientId;
  let createdRecordId;
  let createdUserId;

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medcare-test-'));
    server = createAppServer({
      dataDir: tmpDir,
      dbPath: path.join(tmpDir, 'test.sqlite'),
      secret: 'test-secret-key-at-least-32-chars-long'
    });
  });

  after(() => {
    server.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('trả về trang chủ HTML và từ chối API khi chưa đăng nhập', async () => {
    const home = await dispatch(server, '/');
    assert.equal(home.status, 200);
    assert.match(home.data, /MediCare VN/);

    const unauth = await dispatch(server, '/api/patients');
    assert.equal(unauth.status, 401);
  });

  it('đăng nhập thành công với 3 vai trò Admin, Bác sĩ, Lễ tân', async () => {
    const a = await dispatch(server, '/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: 'admin123' }
    });
    assert.equal(a.status, 200);
    assert.equal(a.data.user.role, 'admin');
    adminToken = a.data.token;

    const d = await dispatch(server, '/api/auth/login', {
      method: 'POST',
      body: { username: 'bs.hung', password: 'doctor123' }
    });
    assert.equal(d.status, 200);
    assert.equal(d.data.user.role, 'doctor');
    doctorToken = d.data.token;

    const r = await dispatch(server, '/api/auth/login', {
      method: 'POST',
      body: { username: 'letan', password: 'staff123' }
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.role, 'receptionist');
    receptionistToken = r.data.token;
  });

  it('lấy thống kê Dashboard và danh sách bệnh nhân mẫu', async () => {
    const dash = await dispatch(server, '/api/dashboard', {
      headers: { authorization: `Bearer ${adminToken}` }
    });
    assert.equal(dash.status, 200);
    assert.ok(dash.data.kpis.totalPatients >= 8);
    assert.equal(dash.data.visitTrend.length, 7);

    const pts = await dispatch(server, '/api/patients?q=Hoa', {
      headers: { authorization: `Bearer ${receptionistToken}` }
    });
    assert.equal(pts.status, 200);
    assert.ok(pts.data.patients.some((p) => p.full_name.includes('Hoa')));
  });

  it('tạo, cập nhật và xem chi tiết bệnh nhân', async () => {
    const created = await dispatch(server, '/api/patients', {
      method: 'POST',
      headers: { authorization: `Bearer ${receptionistToken}` },
      body: {
        full_name: 'Nguyễn Kiểm Thử',
        dob: '1990-05-20',
        gender: 'Nam',
        phone: '0999888777',
        allergies: 'Không',
        blood_type: 'O+'
      }
    });
    assert.equal(created.status, 201);
    assert.match(created.data.patient.patient_code, /^BN-\d+$/);
    createdPatientId = created.data.patient.id;

    const updated = await dispatch(server, `/api/patients/${createdPatientId}`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${doctorToken}` },
      body: { allergies: 'Penicillin' }
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.patient.allergies, 'Penicillin');
  });

  it('tạo, cập nhật hồ sơ khám bệnh kèm sinh hiệu & đơn thuốc', async () => {
    const created = await dispatch(server, '/api/records', {
      method: 'POST',
      headers: { authorization: `Bearer ${doctorToken}` },
      body: {
        patient_id: createdPatientId,
        department: 'Nội tổng quát',
        status: 'dang_kham',
        chief_complaint: 'Sốt cao, đau họng',
        vitals: { blood_pressure: '120/80', heart_rate: 88, temperature: 38.5, spo2: 98, weight: 65, height: 170 },
        diagnosis: 'Viêm họng cấp',
        icd_code: 'J02.9',
        prescriptions: [
          { medicine_name: 'Paracetamol 500mg', dosage: '1 viên', frequency: 'Khi sốt', duration: '3 ngày', quantity: 10, note: '' }
        ],
        exam_fee: 200000,
        payment_status: 'da_thanh_toan'
      }
    });
    assert.equal(created.status, 201);
    createdRecordId = created.data.record.id;
    assert.equal(created.data.record.prescriptions.length, 1);
    assert.equal(created.data.record.vitals.temperature, 38.5);

    const updated = await dispatch(server, `/api/records/${createdRecordId}`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${doctorToken}` },
      body: { status: 'hoan_thanh', treatment_plan: 'Nghỉ ngơi, uống nhiều nước' }
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.record.status, 'hoan_thanh');

    const ptDetail = await dispatch(server, `/api/patients/${createdPatientId}`, {
      headers: { authorization: `Bearer ${doctorToken}` }
    });
    assert.equal(ptDetail.status, 200);
    assert.equal(ptDetail.data.records.length, 1);
  });

  it('kiểm soát phân quyền Admin (RBAC) và quản lý tài khoản + audit logs', async () => {
    const forbidden = await dispatch(server, '/api/admin/users', {
      headers: { authorization: `Bearer ${doctorToken}` }
    });
    assert.equal(forbidden.status, 403);

    const forbiddenDelete = await dispatch(server, `/api/patients/${createdPatientId}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${receptionistToken}` }
    });
    assert.equal(forbiddenDelete.status, 403);

    const newUser = await dispatch(server, '/api/admin/users', {
      method: 'POST',
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        username: 'bs.test',
        password: 'password123',
        full_name: 'BS. Test',
        role: 'doctor',
        department: 'Nhi khoa'
      }
    });
    assert.equal(newUser.status, 201);
    createdUserId = newUser.data.user.id;

    const locked = await dispatch(server, `/api/admin/users/${createdUserId}`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${adminToken}` },
      body: { is_active: false }
    });
    assert.equal(locked.status, 200);
    assert.equal(locked.data.user.is_active, 0);

    const logs = await dispatch(server, '/api/admin/audit-logs', {
      headers: { authorization: `Bearer ${adminToken}` }
    });
    assert.equal(logs.status, 200);
    assert.ok(logs.data.logs.length > 0);
  });

  it('admin xóa được hồ sơ, bệnh nhân và tài khoản đã tạo', async () => {
    const delRec = await dispatch(server, `/api/records/${createdRecordId}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${adminToken}` }
    });
    assert.equal(delRec.status, 200);

    const delPt = await dispatch(server, `/api/patients/${createdPatientId}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${adminToken}` }
    });
    assert.equal(delPt.status, 200);

    const delUsr = await dispatch(server, `/api/admin/users/${createdUserId}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${adminToken}` }
    });
    assert.equal(delUsr.status, 200);
  });
});

const {
  SESSION_COOKIE_NAME,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  parseCookies
} = require('../utils/auth');
const { sendJson, sendError, readJsonBody } = require('../utils/http');

function logAudit(db, user, action, entityType, entityId, summary) {
  db.prepare(`
    INSERT INTO audit_logs (user_id, username, action, entity_type, entity_id, summary, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    user ? user.id : null,
    user ? user.username : 'system',
    action,
    entityType,
    String(entityId ?? ''),
    summary,
    new Date().toISOString()
  );
}

function getAuthenticatedUser(req, db, secret) {
  const cookies = parseCookies(req.headers.cookie);
  let token = cookies[SESSION_COOKIE_NAME];
  if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }
  if (!token) return null;

  const payload = verifyToken(token, secret);
  if (!payload || !payload.userId) return null;

  const user = db.prepare(`
    SELECT id, username, full_name, role, department, phone, email, is_active, created_at
    FROM users WHERE id = ?
  `).get(payload.userId);

  if (!user || !user.is_active) return null;
  return user;
}

function parseJsonSafe(str, fallback) {
  try {
    return JSON.parse(str || '');
  } catch {
    return fallback;
  }
}

function formatRecordRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    record_code: row.record_code,
    patient_id: row.patient_id,
    patient_code: row.patient_code,
    patient_name: row.patient_name,
    patient_dob: row.patient_dob,
    patient_gender: row.patient_gender,
    patient_phone: row.patient_phone,
    patient_allergies: row.patient_allergies,
    patient_blood_type: row.patient_blood_type,
    doctor_id: row.doctor_id,
    doctor_name: row.doctor_name || 'Chưa phân công',
    visit_date: row.visit_date,
    department: row.department,
    status: row.status,
    chief_complaint: row.chief_complaint,
    clinical_exam: row.clinical_exam,
    vitals: parseJsonSafe(row.vitals_json, {}),
    diagnosis: row.diagnosis,
    icd_code: row.icd_code,
    treatment_plan: row.treatment_plan,
    prescriptions: parseJsonSafe(row.prescriptions_json, []),
    lab_notes: row.lab_notes,
    follow_up_date: row.follow_up_date,
    exam_fee: Number(row.exam_fee || 0),
    payment_status: row.payment_status,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function generateNextCode(db, table, column, prefix) {
  const rows = db.prepare(`SELECT ${column} AS code FROM ${table} ORDER BY id DESC LIMIT 50`).all();
  let maxNum = 0;
  for (const r of rows) {
    const match = String(r.code || '').match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

function getTodayDateString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeVitals(v) {
  const src = v && typeof v === 'object' ? v : {};
  return {
    blood_pressure: String(src.blood_pressure || '').trim(),
    heart_rate: src.heart_rate !== '' && src.heart_rate != null ? Number(src.heart_rate) : null,
    temperature: src.temperature !== '' && src.temperature != null ? Number(src.temperature) : null,
    spo2: src.spo2 !== '' && src.spo2 != null ? Number(src.spo2) : null,
    weight: src.weight !== '' && src.weight != null ? Number(src.weight) : null,
    height: src.height !== '' && src.height != null ? Number(src.height) : null
  };
}

function normalizePrescriptions(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && String(item.medicine_name || '').trim())
    .map((item) => ({
      medicine_name: String(item.medicine_name || '').trim(),
      dosage: String(item.dosage || '').trim(),
      frequency: String(item.frequency || '').trim(),
      duration: String(item.duration || '').trim(),
      quantity: item.quantity !== '' && item.quantity != null ? Number(item.quantity) : 0,
      note: String(item.note || '').trim()
    }));
}

async function handleApiRequest(req, res, urlObj, db, secret) {
  const pathname = urlObj.pathname;
  const method = req.method.toUpperCase();

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { status: 'ok', time: new Date().toISOString() });
  }

  // POST /api/auth/login
  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');

    if (!username || !password) {
      return sendError(res, 400, 'Vui lòng nhập tên đăng nhập và mật khẩu');
    }

    const userRow = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      return sendError(res, 401, 'Tên đăng nhập hoặc mật khẩu không chính xác');
    }

    if (!userRow.is_active) {
      return sendError(res, 403, 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên');
    }

    const token = signToken({ userId: userRow.id, role: userRow.role }, secret);
    const safeUser = {
      id: userRow.id,
      username: userRow.username,
      full_name: userRow.full_name,
      role: userRow.role,
      department: userRow.department,
      phone: userRow.phone,
      email: userRow.email
    };

    logAudit(db, safeUser, 'LOGIN', 'auth', safeUser.id, `Đăng nhập hệ thống (${safeUser.role})`);

    return sendJson(
      res,
      200,
      { user: safeUser, token },
      {
        'Set-Cookie': `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200`
      }
    );
  }

  // POST /api/auth/logout
  if (pathname === '/api/auth/logout' && method === 'POST') {
    const currentUser = getAuthenticatedUser(req, db, secret);
    if (currentUser) {
      logAudit(db, currentUser, 'LOGOUT', 'auth', currentUser.id, 'Đăng xuất khỏi hệ thống');
    }
    return sendJson(
      res,
      200,
      { ok: true },
      {
        'Set-Cookie': `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
      }
    );
  }

  // Require authentication for all remaining /api routes
  const currentUser = getAuthenticatedUser(req, db, secret);
  if (!currentUser) {
    return sendError(res, 401, 'Phiên đăng nhập đã hết hạn hoặc chưa đăng nhập');
  }

  // GET /api/auth/me
  if (pathname === '/api/auth/me' && method === 'GET') {
    return sendJson(res, 200, { user: currentUser });
  }

  // POST /api/auth/change-password
  if (pathname === '/api/auth/change-password' && method === 'POST') {
    const body = await readJsonBody(req);
    const currentPassword = String(body.current_password || '');
    const newPassword = String(body.new_password || '');
    if (newPassword.length < 6) {
      return sendError(res, 400, 'Mật khẩu mới phải có ít nhất 6 ký tự');
    }
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(currentUser.id);
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return sendError(res, 400, 'Mật khẩu hiện tại không đúng');
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), currentUser.id);
    logAudit(db, currentUser, 'CHANGE_PASSWORD', 'auth', currentUser.id, 'Đổi mật khẩu cá nhân');
    return sendJson(res, 200, { ok: true, message: 'Đổi mật khẩu thành công' });
  }

  // GET /api/doctors
  if (pathname === '/api/doctors' && method === 'GET') {
    const doctors = db.prepare(`
      SELECT id, full_name, department, phone, role
      FROM users
      WHERE role IN ('doctor', 'admin') AND is_active = 1
      ORDER BY role DESC, full_name ASC
    `).all();
    return sendJson(res, 200, { doctors });
  }

  // GET /api/dashboard
  if (pathname === '/api/dashboard' && method === 'GET') {
    const today = getTodayDateString();
    const totalPatients = db.prepare("SELECT COUNT(*) AS c FROM patients WHERE status = 'active'").get().c;
    const totalRecords = db.prepare('SELECT COUNT(*) AS c FROM medical_records').get().c;
    const todayRecords = db.prepare('SELECT COUNT(*) AS c FROM medical_records WHERE substr(visit_date, 1, 10) = ?').get(today).c;
    const waitingRecords = db.prepare("SELECT COUNT(*) AS c FROM medical_records WHERE status IN ('cho_kham', 'dang_kham')").get().c;
    const totalRevenue = db.prepare("SELECT COALESCE(SUM(exam_fee), 0) AS s FROM medical_records WHERE payment_status = 'da_thanh_toan'").get().s;
    const activeStaff = db.prepare('SELECT COUNT(*) AS c FROM users WHERE is_active = 1').get().c;

    const statusRows = db.prepare(`
      SELECT status, COUNT(*) AS count
      FROM medical_records
      GROUP BY status
    `).all();

    const deptRows = db.prepare(`
      SELECT department, COUNT(*) AS count
      FROM medical_records
      GROUP BY department
      ORDER BY count DESC
    `).all();

    // 7-day visit trend
    const trend = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      const count = db.prepare('SELECT COUNT(*) AS c FROM medical_records WHERE substr(visit_date, 1, 10) = ?').get(dateStr).c;
      trend.push({ date: dateStr, label, count });
    }

    const recentRecordsRaw = db.prepare(`
      SELECT mr.*, p.patient_code, p.full_name AS patient_name, p.dob AS patient_dob,
             p.gender AS patient_gender, p.phone AS patient_phone, p.allergies AS patient_allergies,
             p.blood_type AS patient_blood_type, u.full_name AS doctor_name
      FROM medical_records mr
      JOIN patients p ON p.id = mr.patient_id
      LEFT JOIN users u ON u.id = mr.doctor_id
      ORDER BY mr.visit_date DESC, mr.id DESC
      LIMIT 6
    `).all();

    return sendJson(res, 200, {
      kpis: {
        totalPatients,
        totalRecords,
        todayRecords,
        waitingRecords,
        totalRevenue,
        activeStaff
      },
      statusBreakdown: statusRows,
      departmentBreakdown: deptRows,
      visitTrend: trend,
      recentRecords: recentRecordsRaw.map(formatRecordRow)
    });
  }

  // ==========================
  // PATIENTS API
  // ==========================
  if (pathname === '/api/patients' && method === 'GET') {
    const q = (urlObj.searchParams.get('q') || '').trim();
    const gender = (urlObj.searchParams.get('gender') || '').trim();
    const status = (urlObj.searchParams.get('status') || 'active').trim();
    const page = Math.max(1, Number(urlObj.searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(urlObj.searchParams.get('limit') || 20)));
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (status && status !== 'all') {
      conditions.push('p.status = ?');
      params.push(status);
    }
    if (gender && gender !== 'all') {
      conditions.push('p.gender = ?');
      params.push(gender);
    }
    if (q) {
      conditions.push('(p.full_name LIKE ? OR p.patient_code LIKE ? OR p.phone LIKE ? OR p.cccd LIKE ? OR p.bhyt_number LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like, like);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS c FROM patients p ${whereClause}`).get(...params).c;

    const rows = db.prepare(`
      SELECT p.*,
             (SELECT COUNT(*) FROM medical_records mr WHERE mr.patient_id = p.id) AS visit_count,
             (SELECT MAX(visit_date) FROM medical_records mr WHERE mr.patient_id = p.id) AS last_visit_date
      FROM patients p
      ${whereClause}
      ORDER BY p.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    return sendJson(res, 200, {
      patients: rows,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    });
  }

  if (pathname === '/api/patients' && method === 'POST') {
    const body = await readJsonBody(req);
    const fullName = String(body.full_name || '').trim();
    const dob = String(body.dob || '').trim();
    const gender = String(body.gender || '').trim();
    const phone = String(body.phone || '').trim();

    if (!fullName || !dob || !gender || !phone) {
      return sendError(res, 400, 'Vui lòng điền đầy đủ Họ tên, Ngày sinh, Giới tính và Số điện thoại');
    }
    if (!['Nam', 'Nữ', 'Khác'].includes(gender)) {
      return sendError(res, 400, 'Giới tính không hợp lệ');
    }

    const now = new Date().toISOString();
    const patientCode = body.patient_code ? String(body.patient_code).trim() : generateNextCode(db, 'patients', 'patient_code', 'BN-');

    try {
      const result = db.prepare(`
        INSERT INTO patients (
          patient_code, full_name, dob, gender, phone, cccd, bhyt_number,
          blood_type, address, allergies, chronic_conditions, emergency_contact,
          notes, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
      `).run(
        patientCode,
        fullName,
        dob,
        gender,
        phone,
        String(body.cccd || '').trim(),
        String(body.bhyt_number || '').trim(),
        String(body.blood_type || 'Chưa rõ').trim(),
        String(body.address || '').trim(),
        String(body.allergies || '').trim(),
        String(body.chronic_conditions || '').trim(),
        String(body.emergency_contact || '').trim(),
        String(body.notes || '').trim(),
        now,
        now
      );

      const created = db.prepare('SELECT * FROM patients WHERE id = ?').get(result.lastInsertRowid);
      logAudit(db, currentUser, 'CREATE_PATIENT', 'patient', created.id, `Tiếp nhận bệnh nhân ${created.patient_code} - ${created.full_name}`);
      return sendJson(res, 201, { patient: created });
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        return sendError(res, 409, 'Mã bệnh nhân đã tồn tại');
      }
      throw err;
    }
  }

  const patientMatch = pathname.match(/^\/api\/patients\/(\d+)$/);
  if (patientMatch) {
    const patientId = Number(patientMatch[1]);
    const existing = db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId);
    if (!existing) {
      return sendError(res, 404, 'Không tìm thấy bệnh nhân');
    }

    if (method === 'GET') {
      const recordsRaw = db.prepare(`
        SELECT mr.*, p.patient_code, p.full_name AS patient_name, p.dob AS patient_dob,
               p.gender AS patient_gender, p.phone AS patient_phone, p.allergies AS patient_allergies,
               p.blood_type AS patient_blood_type, u.full_name AS doctor_name
        FROM medical_records mr
        JOIN patients p ON p.id = mr.patient_id
        LEFT JOIN users u ON u.id = mr.doctor_id
        WHERE mr.patient_id = ?
        ORDER BY mr.visit_date DESC, mr.id DESC
      `).all(patientId);

      return sendJson(res, 200, {
        patient: existing,
        records: recordsRaw.map(formatRecordRow)
      });
    }

    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const fullName = String(body.full_name ?? existing.full_name).trim();
      const dob = String(body.dob ?? existing.dob).trim();
      const gender = String(body.gender ?? existing.gender).trim();
      const phone = String(body.phone ?? existing.phone).trim();
      const status = String(body.status ?? existing.status).trim();

      if (!fullName || !dob || !phone) {
        return sendError(res, 400, 'Họ tên, ngày sinh và số điện thoại không được để trống');
      }
      if (!['Nam', 'Nữ', 'Khác'].includes(gender)) {
        return sendError(res, 400, 'Giới tính không hợp lệ');
      }
      if (!['active', 'archived'].includes(status)) {
        return sendError(res, 400, 'Trạng thái hồ sơ bệnh nhân không hợp lệ');
      }

      const now = new Date().toISOString();
      db.prepare(`
        UPDATE patients
        SET full_name = ?, dob = ?, gender = ?, phone = ?, cccd = ?, bhyt_number = ?,
            blood_type = ?, address = ?, allergies = ?, chronic_conditions = ?,
            emergency_contact = ?, notes = ?, status = ?, updated_at = ?
        WHERE id = ?
      `).run(
        fullName,
        dob,
        gender,
        phone,
        String(body.cccd ?? existing.cccd).trim(),
        String(body.bhyt_number ?? existing.bhyt_number).trim(),
        String(body.blood_type ?? existing.blood_type).trim(),
        String(body.address ?? existing.address).trim(),
        String(body.allergies ?? existing.allergies).trim(),
        String(body.chronic_conditions ?? existing.chronic_conditions).trim(),
        String(body.emergency_contact ?? existing.emergency_contact).trim(),
        String(body.notes ?? existing.notes).trim(),
        status,
        now,
        patientId
      );

      const updated = db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId);
      logAudit(db, currentUser, 'UPDATE_PATIENT', 'patient', patientId, `Cập nhật thông tin bệnh nhân ${updated.patient_code} - ${updated.full_name}`);
      return sendJson(res, 200, { patient: updated });
    }

    if (method === 'DELETE') {
      if (currentUser.role !== 'admin') {
        return sendError(res, 403, 'Chỉ quản trị viên mới có quyền xóa bệnh nhân');
      }
      db.prepare('DELETE FROM patients WHERE id = ?').run(patientId);
      logAudit(db, currentUser, 'DELETE_PATIENT', 'patient', patientId, `Xóa bệnh nhân ${existing.patient_code} - ${existing.full_name}`);
      return sendJson(res, 200, { ok: true });
    }
  }

  // ==========================
  // MEDICAL RECORDS API
  // ==========================
  if (pathname === '/api/records' && method === 'GET') {
    const q = (urlObj.searchParams.get('q') || '').trim();
    const status = (urlObj.searchParams.get('status') || '').trim();
    const doctorId = (urlObj.searchParams.get('doctor_id') || '').trim();
    const dateFrom = (urlObj.searchParams.get('date_from') || '').trim();
    const dateTo = (urlObj.searchParams.get('date_to') || '').trim();
    const page = Math.max(1, Number(urlObj.searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(urlObj.searchParams.get('limit') || 20)));
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (status && status !== 'all') {
      conditions.push('mr.status = ?');
      params.push(status);
    }
    if (doctorId && doctorId !== 'all') {
      conditions.push('mr.doctor_id = ?');
      params.push(Number(doctorId));
    }
    if (dateFrom) {
      conditions.push('substr(mr.visit_date, 1, 10) >= ?');
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push('substr(mr.visit_date, 1, 10) <= ?');
      params.push(dateTo);
    }
    if (q) {
      conditions.push('(mr.record_code LIKE ? OR p.full_name LIKE ? OR p.patient_code LIKE ? OR mr.diagnosis LIKE ? OR mr.chief_complaint LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like, like);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = db.prepare(`
      SELECT COUNT(*) AS c
      FROM medical_records mr
      JOIN patients p ON p.id = mr.patient_id
      ${whereClause}
    `).get(...params).c;

    const rows = db.prepare(`
      SELECT mr.*, p.patient_code, p.full_name AS patient_name, p.dob AS patient_dob,
             p.gender AS patient_gender, p.phone AS patient_phone, p.allergies AS patient_allergies,
             p.blood_type AS patient_blood_type, u.full_name AS doctor_name
      FROM medical_records mr
      JOIN patients p ON p.id = mr.patient_id
      LEFT JOIN users u ON u.id = mr.doctor_id
      ${whereClause}
      ORDER BY mr.visit_date DESC, mr.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    return sendJson(res, 200, {
      records: rows.map(formatRecordRow),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) }
    });
  }

  if (pathname === '/api/records' && method === 'POST') {
    const body = await readJsonBody(req);
    const patientId = Number(body.patient_id);
    const chiefComplaint = String(body.chief_complaint || '').trim();
    if (!patientId || !chiefComplaint) {
      return sendError(res, 400, 'Vui lòng chọn bệnh nhân và nhập lý do khám / triệu chứng');
    }

    const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId);
    if (!patient) {
      return sendError(res, 404, 'Bệnh nhân không tồn tại');
    }

    const status = body.status || 'cho_kham';
    if (!['cho_kham', 'dang_kham', 'hoan_thanh', 'tai_kham'].includes(status)) {
      return sendError(res, 400, 'Trạng thái hồ sơ khám không hợp lệ');
    }

    const paymentStatus = body.payment_status || 'chua_thanh_toan';
    if (!['chua_thanh_toan', 'da_thanh_toan'].includes(paymentStatus)) {
      return sendError(res, 400, 'Trạng thái thanh toán không hợp lệ');
    }

    const doctorId = body.doctor_id ? Number(body.doctor_id) : (currentUser.role === 'doctor' ? currentUser.id : null);
    const now = new Date().toISOString();
    const year = new Date().getFullYear();
    const recordCode = body.record_code
      ? String(body.record_code).trim()
      : generateNextCode(db, 'medical_records', 'record_code', `HS-${year}-`);

    const visitDate = String(body.visit_date || '').trim() || `${getTodayDateString()} ${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
    const vitals = normalizeVitals(body.vitals);
    const prescriptions = normalizePrescriptions(body.prescriptions);

    const result = db.prepare(`
      INSERT INTO medical_records (
        record_code, patient_id, doctor_id, visit_date, department, status,
        chief_complaint, clinical_exam, vitals_json, diagnosis, icd_code,
        treatment_plan, prescriptions_json, lab_notes, follow_up_date,
        exam_fee, payment_status, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      recordCode,
      patientId,
      doctorId,
      visitDate,
      String(body.department || 'Nội tổng quát').trim(),
      status,
      chiefComplaint,
      String(body.clinical_exam || '').trim(),
      JSON.stringify(vitals),
      String(body.diagnosis || '').trim(),
      String(body.icd_code || '').trim(),
      String(body.treatment_plan || '').trim(),
      JSON.stringify(prescriptions),
      String(body.lab_notes || '').trim(),
      String(body.follow_up_date || '').trim(),
      Math.max(0, Number(body.exam_fee || 0)),
      paymentStatus,
      currentUser.id,
      now,
      now
    );

    const row = db.prepare(`
      SELECT mr.*, p.patient_code, p.full_name AS patient_name, p.dob AS patient_dob,
             p.gender AS patient_gender, p.phone AS patient_phone, p.allergies AS patient_allergies,
             p.blood_type AS patient_blood_type, u.full_name AS doctor_name
      FROM medical_records mr
      JOIN patients p ON p.id = mr.patient_id
      LEFT JOIN users u ON u.id = mr.doctor_id
      WHERE mr.id = ?
    `).get(result.lastInsertRowid);

    logAudit(db, currentUser, 'CREATE_RECORD', 'medical_record', row.id, `Tạo hồ sơ khám ${row.record_code} cho ${patient.full_name}`);
    return sendJson(res, 201, { record: formatRecordRow(row) });
  }

  const recordMatch = pathname.match(/^\/api\/records\/(\d+)$/);
  if (recordMatch) {
    const recordId = Number(recordMatch[1]);
    const existing = db.prepare(`
      SELECT mr.*, p.patient_code, p.full_name AS patient_name, p.dob AS patient_dob,
             p.gender AS patient_gender, p.phone AS patient_phone, p.allergies AS patient_allergies,
             p.blood_type AS patient_blood_type, u.full_name AS doctor_name
      FROM medical_records mr
      JOIN patients p ON p.id = mr.patient_id
      LEFT JOIN users u ON u.id = mr.doctor_id
      WHERE mr.id = ?
    `).get(recordId);

    if (!existing) {
      return sendError(res, 404, 'Không tìm thấy hồ sơ khám bệnh');
    }

    if (method === 'GET') {
      return sendJson(res, 200, { record: formatRecordRow(existing) });
    }

    if (method === 'PUT') {
      const body = await readJsonBody(req);
      const status = body.status ?? existing.status;
      if (!['cho_kham', 'dang_kham', 'hoan_thanh', 'tai_kham'].includes(status)) {
        return sendError(res, 400, 'Trạng thái hồ sơ không hợp lệ');
      }
      const paymentStatus = body.payment_status ?? existing.payment_status;
      if (!['chua_thanh_toan', 'da_thanh_toan'].includes(paymentStatus)) {
        return sendError(res, 400, 'Trạng thái thanh toán không hợp lệ');
      }

      const chiefComplaint = String(body.chief_complaint ?? existing.chief_complaint).trim();
      if (!chiefComplaint) {
        return sendError(res, 400, 'Lý do khám không được để trống');
      }

      const vitals = body.vitals !== undefined
        ? normalizeVitals(body.vitals)
        : parseJsonSafe(existing.vitals_json, {});
      const prescriptions = body.prescriptions !== undefined
        ? normalizePrescriptions(body.prescriptions)
        : parseJsonSafe(existing.prescriptions_json, []);

      const doctorId = body.doctor_id !== undefined
        ? (body.doctor_id ? Number(body.doctor_id) : null)
        : existing.doctor_id;

      const now = new Date().toISOString();
      db.prepare(`
        UPDATE medical_records
        SET doctor_id = ?, visit_date = ?, department = ?, status = ?,
            chief_complaint = ?, clinical_exam = ?, vitals_json = ?, diagnosis = ?,
            icd_code = ?, treatment_plan = ?, prescriptions_json = ?, lab_notes = ?,
            follow_up_date = ?, exam_fee = ?, payment_status = ?, updated_at = ?
        WHERE id = ?
      `).run(
        doctorId,
        String(body.visit_date ?? existing.visit_date).trim(),
        String(body.department ?? existing.department).trim(),
        status,
        chiefComplaint,
        String(body.clinical_exam ?? existing.clinical_exam).trim(),
        JSON.stringify(vitals),
        String(body.diagnosis ?? existing.diagnosis).trim(),
        String(body.icd_code ?? existing.icd_code).trim(),
        String(body.treatment_plan ?? existing.treatment_plan).trim(),
        JSON.stringify(prescriptions),
        String(body.lab_notes ?? existing.lab_notes).trim(),
        String(body.follow_up_date ?? existing.follow_up_date).trim(),
        Math.max(0, Number(body.exam_fee ?? existing.exam_fee)),
        paymentStatus,
        now,
        recordId
      );

      const updated = db.prepare(`
        SELECT mr.*, p.patient_code, p.full_name AS patient_name, p.dob AS patient_dob,
               p.gender AS patient_gender, p.phone AS patient_phone, p.allergies AS patient_allergies,
               p.blood_type AS patient_blood_type, u.full_name AS doctor_name
        FROM medical_records mr
        JOIN patients p ON p.id = mr.patient_id
        LEFT JOIN users u ON u.id = mr.doctor_id
        WHERE mr.id = ?
      `).get(recordId);

      logAudit(db, currentUser, 'UPDATE_RECORD', 'medical_record', recordId, `Cập nhật hồ sơ ${updated.record_code} (${updated.status})`);
      return sendJson(res, 200, { record: formatRecordRow(updated) });
    }

    if (method === 'DELETE') {
      if (currentUser.role !== 'admin') {
        return sendError(res, 403, 'Chỉ quản trị viên mới có quyền xóa hồ sơ khám bệnh');
      }
      db.prepare('DELETE FROM medical_records WHERE id = ?').run(recordId);
      logAudit(db, currentUser, 'DELETE_RECORD', 'medical_record', recordId, `Xóa hồ sơ khám ${existing.record_code}`);
      return sendJson(res, 200, { ok: true });
    }
  }

  // ==========================
  // ADMIN API
  // ==========================
  if (pathname.startsWith('/api/admin')) {
    if (currentUser.role !== 'admin') {
      return sendError(res, 403, 'Bạn không có quyền truy cập khu vực Quản trị (Admin)');
    }

    if (pathname === '/api/admin/users' && method === 'GET') {
      const users = db.prepare(`
        SELECT id, username, full_name, role, department, phone, email, is_active, created_at
        FROM users
        ORDER BY id ASC
      `).all();
      return sendJson(res, 200, { users });
    }

    if (pathname === '/api/admin/users' && method === 'POST') {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      const fullName = String(body.full_name || '').trim();
      const role = String(body.role || '').trim();

      if (!username || !password || !fullName || !role) {
        return sendError(res, 400, 'Vui lòng nhập đầy đủ Tên đăng nhập, Mật khẩu, Họ tên và Vai trò');
      }
      if (password.length < 6) {
        return sendError(res, 400, 'Mật khẩu phải có ít nhất 6 ký tự');
      }
      if (!['admin', 'doctor', 'receptionist'].includes(role)) {
        return sendError(res, 400, 'Vai trò không hợp lệ');
      }

      const now = new Date().toISOString();
      try {
        const result = db.prepare(`
          INSERT INTO users (username, password_hash, full_name, role, department, phone, email, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
        `).run(
          username,
          hashPassword(password),
          fullName,
          role,
          String(body.department || '').trim(),
          String(body.phone || '').trim(),
          String(body.email || '').trim(),
          now
        );

        const created = db.prepare(`
          SELECT id, username, full_name, role, department, phone, email, is_active, created_at
          FROM users WHERE id = ?
        `).get(result.lastInsertRowid);

        logAudit(db, currentUser, 'CREATE_USER', 'user', created.id, `Tạo tài khoản ${created.username} (${created.role})`);
        return sendJson(res, 201, { user: created });
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) {
          return sendError(res, 409, 'Tên đăng nhập đã tồn tại');
        }
        throw err;
      }
    }

    const adminUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (adminUserMatch) {
      const targetId = Number(adminUserMatch[1]);
      const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
      if (!target) {
        return sendError(res, 404, 'Không tìm thấy tài khoản');
      }

      if (method === 'PUT') {
        const body = await readJsonBody(req);
        const fullName = String(body.full_name ?? target.full_name).trim();
        const role = String(body.role ?? target.role).trim();
        const isActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : target.is_active;

        if (!fullName) {
          return sendError(res, 400, 'Họ tên không được để trống');
        }
        if (!['admin', 'doctor', 'receptionist'].includes(role)) {
          return sendError(res, 400, 'Vai trò không hợp lệ');
        }
        if (targetId === currentUser.id && !isActive) {
          return sendError(res, 400, 'Không thể tự khóa tài khoản đang đăng nhập');
        }
        if (target.role === 'admin' && (role !== 'admin' || !isActive)) {
          const activeAdmins = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND is_active = 1").get().c;
          if (activeAdmins <= 1) {
            return sendError(res, 400, 'Hệ thống phải có ít nhất một tài khoản Quản trị viên hoạt động');
          }
        }

        const nextPasswordHash = body.new_password && String(body.new_password).length >= 6
          ? hashPassword(String(body.new_password))
          : target.password_hash;

        if (body.new_password && String(body.new_password).length > 0 && String(body.new_password).length < 6) {
          return sendError(res, 400, 'Mật khẩu mới phải có ít nhất 6 ký tự');
        }

        db.prepare(`
          UPDATE users
          SET full_name = ?, role = ?, department = ?, phone = ?, email = ?, is_active = ?, password_hash = ?
          WHERE id = ?
        `).run(
          fullName,
          role,
          String(body.department ?? target.department).trim(),
          String(body.phone ?? target.phone).trim(),
          String(body.email ?? target.email).trim(),
          isActive,
          nextPasswordHash,
          targetId
        );

        const updated = db.prepare(`
          SELECT id, username, full_name, role, department, phone, email, is_active, created_at
          FROM users WHERE id = ?
        `).get(targetId);

        logAudit(db, currentUser, 'UPDATE_USER', 'user', targetId, `Cập nhật tài khoản ${updated.username} (role=${updated.role}, active=${updated.is_active})`);
        return sendJson(res, 200, { user: updated });
      }

      if (method === 'DELETE') {
        if (targetId === currentUser.id) {
          return sendError(res, 400, 'Không thể tự xóa tài khoản đang đăng nhập');
        }
        if (target.role === 'admin') {
          const adminCount = db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'").get().c;
          if (adminCount <= 1) {
            return sendError(res, 400, 'Không thể xóa quản trị viên duy nhất của hệ thống');
          }
        }
        db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
        logAudit(db, currentUser, 'DELETE_USER', 'user', targetId, `Xóa tài khoản ${target.username}`);
        return sendJson(res, 200, { ok: true });
      }
    }

    if (pathname === '/api/admin/audit-logs' && method === 'GET') {
      const limit = Math.min(200, Math.max(1, Number(urlObj.searchParams.get('limit') || 50)));
      const logs = db.prepare(`
        SELECT * FROM audit_logs
        ORDER BY id DESC
        LIMIT ?
      `).all(limit);
      return sendJson(res, 200, { logs });
    }
  }

  return sendError(res, 404, 'API endpoint không tồn tại');
}

module.exports = {
  handleApiRequest
};

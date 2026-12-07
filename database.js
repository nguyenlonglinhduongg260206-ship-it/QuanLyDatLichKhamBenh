const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('../utils/auth');

function formatDateLocal(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysAgoIso(days, hour = 9, minute = 30) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  const datePart = formatDateLocal(d);
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${datePart} ${h}:${min}`;
}

function initDatabase(dbPath) {
  const dir = path.dirname(dbPath);
  if (dbPath !== ':memory:') {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'doctor', 'receptionist')),
      department TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      dob TEXT NOT NULL,
      gender TEXT NOT NULL CHECK(gender IN ('Nam', 'Nữ', 'Khác')),
      phone TEXT NOT NULL,
      cccd TEXT DEFAULT '',
      bhyt_number TEXT DEFAULT '',
      blood_type TEXT DEFAULT 'Chưa rõ',
      address TEXT DEFAULT '',
      allergies TEXT DEFAULT '',
      chronic_conditions TEXT DEFAULT '',
      emergency_contact TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'archived')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medical_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_code TEXT UNIQUE NOT NULL,
      patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      doctor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      visit_date TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'Nội tổng quát',
      status TEXT NOT NULL DEFAULT 'cho_kham' CHECK(status IN ('cho_kham', 'dang_kham', 'hoan_thanh', 'tai_kham')),
      chief_complaint TEXT NOT NULL,
      clinical_exam TEXT DEFAULT '',
      vitals_json TEXT DEFAULT '{}',
      diagnosis TEXT DEFAULT '',
      icd_code TEXT DEFAULT '',
      treatment_plan TEXT DEFAULT '',
      prescriptions_json TEXT DEFAULT '[]',
      lab_notes TEXT DEFAULT '',
      follow_up_date TEXT DEFAULT '',
      exam_fee INTEGER NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'chua_thanh_toan' CHECK(payment_status IN ('chua_thanh_toan', 'da_thanh_toan')),
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      username TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT DEFAULT '',
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_patients_code ON patients(patient_code);
    CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(full_name);
    CREATE INDEX IF NOT EXISTS idx_records_patient ON medical_records(patient_id);
    CREATE INDEX IF NOT EXISTS idx_records_visit_date ON medical_records(visit_date);
    CREATE INDEX IF NOT EXISTS idx_records_status ON medical_records(status);
  `);

  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0) {
    seedDatabase(db);
  }

  return db;
}

function seedDatabase(db) {
  const now = new Date().toISOString();

  const insertUser = db.prepare(`
    INSERT INTO users (username, password_hash, full_name, role, department, phone, email, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const adminId = insertUser.run(
    'admin',
    hashPassword('admin123'),
    'Nguyễn Văn Minh',
    'admin',
    'Ban Giám đốc',
    '0901234567',
    'admin@medicarevn.vn',
    now
  ).lastInsertRowid;

  const doc1Id = insertUser.run(
    'bs.hung',
    hashPassword('doctor123'),
    'BS. Trần Quốc Hùng',
    'doctor',
    'Nội tổng quát',
    '0912345678',
    'hung.tran@medicarevn.vn',
    now
  ).lastInsertRowid;

  const doc2Id = insertUser.run(
    'bs.linh',
    hashPassword('doctor123'),
    'BS. Lê Thị Mỹ Linh',
    'doctor',
    'Tim mạch - Nội tiết',
    '0923456789',
    'linh.le@medicarevn.vn',
    now
  ).lastInsertRowid;

  const receptId = insertUser.run(
    'letan',
    hashPassword('staff123'),
    'Phạm Ngọc Anh',
    'receptionist',
    'Tiếp đón & Thu ngân',
    '0934567890',
    'letan@medicarevn.vn',
    now
  ).lastInsertRowid;

  const patientsSeed = [
    ['BN-0001', 'Nguyễn Thị Hoa', '1985-04-12', 'Nữ', '0981112233', '079185001234', 'HS4791234567890', 'A+', '124 Nguyễn Trãi, Q.1, TP.HCM', 'Penicillin', 'Tăng huyết áp nhẹ', 'Nguyễn Văn An (Chồng) - 0981112234', 'Khám định kỳ hàng tháng'],
    ['BN-0002', 'Trần Minh Tuấn', '1978-09-23', 'Nam', '0972223344', '079078004567', 'DN4792345678901', 'O+', '45 Lê Lợi, Q. Hải Châu, Đà Nẵng', 'Không', 'Đái tháo đường type 2', 'Trần Thị Mai (Vợ) - 0972223345', 'Theo dõi đường huyết lúc đói'],
    ['BN-0003', 'Lê Hoàng Nam', '1994-11-05', 'Nam', '0963334455', '001094008899', 'GD4013456789012', 'B+', '88 Cầu Giấy, Hà Nội', 'Hải sản, Bụi mịn', 'Viêm mũi dị ứng', 'Lê Văn Bình (Bố) - 0963334456', ''],
    ['BN-0004', 'Phạm Thu Hà', '1991-02-18', 'Nữ', '0914445566', '079191009911', 'HS4794567890123', 'AB+', '210 Hai Bà Trưng, Q.3, TP.HCM', 'Không', 'Không', 'Phạm Minh Đức - 0914445567', ''],
    ['BN-0005', 'Võ Đức Thịnh', '1964-07-30', 'Nam', '0905556677', '079064003322', 'HT3795678901234', 'O-', '19 Phan Đình Phùng, Huế', 'Aspirin', 'Bệnh mạch vành ổn định', 'Võ Thị Lan (Con gái) - 0905556678', 'Cần đo ECG mỗi lần tái khám'],
    ['BN-0006', 'Đặng Ngọc Bích', '2001-12-10', 'Nữ', '0936667788', '079301007766', 'SV4796789012345', 'A-', 'KTX Khu B, Thủ Đức, TP.HCM', 'Không', 'Viêm dạ dày HP (+)', 'Đặng Văn Cường - 0936667789', ''],
    ['BN-0007', 'Hoàng Gia Bảo', '2016-06-14', 'Nam', '0947778899', '', 'TE1797890123456', 'B+', '72 Cách Mạng Tháng 8, Q.10, TP.HCM', 'Không', 'Hen phế quản nhẹ', 'Hoàng Thị Yến (Mẹ) - 0947778899', 'Bệnh nhi đi cùng phụ huynh'],
    ['BN-0008', 'Bùi Thị Thanh Xuân', '1972-03-25', 'Nữ', '0958889900', '079172005544', 'DN4798901234567', 'O+', '305 Điện Biên Phủ, Bình Thạnh, TP.HCM', 'Sulfonamide', 'Rối loạn lipid máu', 'Bùi Văn Hải - 0958889901', '']
  ];

  const insertPatient = db.prepare(`
    INSERT INTO patients (
      patient_code, full_name, dob, gender, phone, cccd, bhyt_number,
      blood_type, address, allergies, chronic_conditions, emergency_contact,
      notes, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `);

  const patientIds = patientsSeed.map((p) => insertPatient.run(...p, now, now).lastInsertRowid);

  const insertRecord = db.prepare(`
    INSERT INTO medical_records (
      record_code, patient_id, doctor_id, visit_date, department, status,
      chief_complaint, clinical_exam, vitals_json, diagnosis, icd_code,
      treatment_plan, prescriptions_json, lab_notes, follow_up_date,
      exam_fee, payment_status, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const recordsSeed = [
    {
      code: 'HS-2026-0001',
      patientId: patientIds[0],
      doctorId: doc2Id,
      visitDate: daysAgoIso(6, 8, 30),
      department: 'Tim mạch - Nội tiết',
      status: 'hoan_thanh',
      chiefComplaint: 'Đau đầu âm ỉ vùng chẩm, chóng mặt nhẹ buổi sáng',
      clinicalExam: 'Tỉnh táo, tiếp xúc tốt. Tim đều, phổi trong không rales.',
      vitals: { blood_pressure: '145/90', heart_rate: 82, temperature: 36.6, spo2: 98, weight: 58, height: 158 },
      diagnosis: 'Tăng huyết áp nguyên phát độ 1',
      icd: 'I10',
      treatmentPlan: 'Giảm muối dưới 5g/ngày, tập thể dục nhẹ 30 phút/ngày, uống thuốc đều.',
      prescriptions: [
        { medicine_name: 'Amlodipine 5mg', dosage: '1 viên', frequency: 'Sáng sau ăn', duration: '30 ngày', quantity: 30, note: 'Uống cố định giờ' },
        { medicine_name: 'Magne B6', dosage: '1 viên', frequency: 'Sáng - Chiều', duration: '15 ngày', quantity: 30, note: '' }
      ],
      labNotes: 'Điện tâm đồ nhịp xoang đều 80 l/p. Sinh hóa máu bình thường.',
      followUpDate: daysAgoIso(-24).slice(0, 10),
      fee: 250000,
      paymentStatus: 'da_thanh_toan'
    },
    {
      code: 'HS-2026-0002',
      patientId: patientIds[1],
      doctorId: doc2Id,
      visitDate: daysAgoIso(5, 9, 15),
      department: 'Tim mạch - Nội tiết',
      status: 'hoan_thanh',
      chiefComplaint: 'Tái khám kiểm tra đường huyết định kỳ',
      clinicalExam: 'Tổng trạng trung bình, không phù, bàn chân không loét.',
      vitals: { blood_pressure: '130/80', heart_rate: 76, temperature: 36.7, spo2: 99, weight: 72, height: 170 },
      diagnosis: 'Đái tháo đường type 2 kiểm soát ổn',
      icd: 'E11',
      treatmentPlan: 'Duy trì chế độ ăn giảm tinh bột nhanh, tiếp tục đơn thuốc cũ.',
      prescriptions: [
        { medicine_name: 'Metformin 850mg', dosage: '1 viên', frequency: 'Sáng - Tối ngay sau ăn', duration: '30 ngày', quantity: 60, note: '' },
        { medicine_name: 'Gliclazide MR 30mg', dosage: '1 viên', frequency: 'Trước ăn sáng 15 phút', duration: '30 ngày', quantity: 30, note: '' }
      ],
      labNotes: 'Glucose đói: 6.4 mmol/L; HbA1c: 6.7%.',
      followUpDate: daysAgoIso(-25).slice(0, 10),
      fee: 320000,
      paymentStatus: 'da_thanh_toan'
    },
    {
      code: 'HS-2026-0003',
      patientId: patientIds[2],
      doctorId: doc1Id,
      visitDate: daysAgoIso(4, 10, 45),
      department: 'Nội tổng quát',
      status: 'hoan_thanh',
      chiefComplaint: 'Hắt hơi liên tục, nghẹt mũi, chảy nước mũi trong 3 ngày',
      clinicalExam: 'Niêm mạc mũi phù nề nhợt màu, họng hơi đỏ, không sốt.',
      vitals: { blood_pressure: '118/75', heart_rate: 74, temperature: 36.8, spo2: 99, weight: 68, height: 174 },
      diagnosis: 'Viêm mũi dị ứng theo mùa',
      icd: 'J30.2',
      treatmentPlan: 'Rửa mũi nước muối sinh lý 2 lần/ngày, đeo khẩu trang khi ra đường.',
      prescriptions: [
        { medicine_name: 'Cetirizine 10mg', dosage: '1 viên', frequency: 'Tối trước ngủ', duration: '10 ngày', quantity: 10, note: 'Có thể gây buồn ngủ nhẹ' },
        { medicine_name: 'Xịt mũi Fluticasone', dosage: '1 nhát/bên mũi', frequency: 'Sáng', duration: '14 ngày', quantity: 1, note: 'Lắc đều trước khi xịt' }
      ],
      labNotes: 'Không cần xét nghiệm bổ sung.',
      followUpDate: '',
      fee: 180000,
      paymentStatus: 'da_thanh_toan'
    },
    {
      code: 'HS-2026-0004',
      patientId: patientIds[5],
      doctorId: doc1Id,
      visitDate: daysAgoIso(3, 14, 20),
      department: 'Nội tổng quát',
      status: 'tai_kham',
      chiefComplaint: 'Đau âm ỉ thượng vị khi đói, ợ hơi, buồn nôn nhẹ',
      clinicalExam: 'Bụng mềm, ấn đau nhẹ vùng thượng vị, không có phản ứng thành bụng.',
      vitals: { blood_pressure: '110/70', heart_rate: 78, temperature: 36.5, spo2: 99, weight: 50, height: 160 },
      diagnosis: 'Viêm dạ dày tá tràng cấp',
      icd: 'K29.7',
      treatmentPlan: 'Kiêng đồ chua cay, cà phê, ăn đúng bữa, tái khám sau 2 tuần kiểm tra HP.',
      prescriptions: [
        { medicine_name: 'Esomeprazole 40mg', dosage: '1 viên', frequency: 'Trước ăn sáng 30 phút', duration: '14 ngày', quantity: 14, note: '' },
        { medicine_name: 'Gaviscon hỗn dịch', dosage: '1 gói', frequency: 'Sau ăn trưa & tối', duration: '14 ngày', quantity: 28, note: '' }
      ],
      labNotes: 'Hẹn nội soi hoặc test hơi thở C13 nếu không giảm sau 14 ngày.',
      followUpDate: daysAgoIso(-11).slice(0, 10),
      fee: 220000,
      paymentStatus: 'da_thanh_toan'
    },
    {
      code: 'HS-2026-0005',
      patientId: patientIds[4],
      doctorId: doc2Id,
      visitDate: daysAgoIso(2, 9, 0),
      department: 'Tim mạch - Nội tiết',
      status: 'hoan_thanh',
      chiefComplaint: 'Tái khám bệnh mạch vành, lấy thuốc tháng mới',
      clinicalExam: 'Không đau ngực, không khó thở khi gắng sức nhẹ. Tim đều rõ.',
      vitals: { blood_pressure: '128/78', heart_rate: 68, temperature: 36.6, spo2: 98, weight: 65, height: 166 },
      diagnosis: 'Bệnh tim thiếu máu cục bộ mạn tính',
      icd: 'I25',
      treatmentPlan: 'Tiếp tục điều trị nội khoa ổn định mảng xơ vữa, tránh gắng sức đột ngột.',
      prescriptions: [
        { medicine_name: 'Clopidogrel 75mg', dosage: '1 viên', frequency: 'Sáng sau ăn', duration: '30 ngày', quantity: 30, note: 'Lưu ý BN dị ứng Aspirin' },
        { medicine_name: 'Atorvastatin 20mg', dosage: '1 viên', frequency: 'Tối trước ngủ', duration: '30 ngày', quantity: 30, note: '' }
      ],
      labNotes: 'ECG ổn định, không biến đổi ST-T mới.',
      followUpDate: daysAgoIso(-28).slice(0, 10),
      fee: 350000,
      paymentStatus: 'da_thanh_toan'
    },
    {
      code: 'HS-2026-0006',
      patientId: patientIds[7],
      doctorId: doc2Id,
      visitDate: daysAgoIso(1, 15, 10),
      department: 'Tim mạch - Nội tiết',
      status: 'hoan_thanh',
      chiefComplaint: 'Mệt mỏi, tê nhẹ đầu ngón tay, kiểm tra mỡ máu',
      clinicalExam: 'Da niêm hồng, tim phổi bình thường.',
      vitals: { blood_pressure: '132/84', heart_rate: 80, temperature: 36.7, spo2: 98, weight: 61, height: 157 },
      diagnosis: 'Rối loạn chuyển hóa lipoprotein',
      icd: 'E78.5',
      treatmentPlan: 'Hạn chế chất béo bão hòa, tăng rau xanh, vận động 150 phút/tuần.',
      prescriptions: [
        { medicine_name: 'Rosuvastatin 10mg', dosage: '1 viên', frequency: 'Tối', duration: '30 ngày', quantity: 30, note: '' }
      ],
      labNotes: 'LDL-C: 4.1 mmol/L, Triglyceride: 2.6 mmol/L.',
      followUpDate: daysAgoIso(-30).slice(0, 10),
      fee: 290000,
      paymentStatus: 'da_thanh_toan'
    },
    {
      code: 'HS-2026-0007',
      patientId: patientIds[6],
      doctorId: doc1Id,
      visitDate: daysAgoIso(0, 8, 45),
      department: 'Nội tổng quát',
      status: 'hoan_thanh',
      chiefComplaint: 'Ho khan về đêm, sốt nhẹ 37.9°C từ hôm qua',
      clinicalExam: 'Họng đỏ nhẹ, phổi thông khí đều hai bên, chưa nghe rales rít.',
      vitals: { blood_pressure: '100/65', heart_rate: 96, temperature: 37.8, spo2: 98, weight: 28, height: 132 },
      diagnosis: 'Viêm đường hô hấp trên cấp',
      icd: 'J06.9',
      treatmentPlan: 'Uống nhiều nước ấm, theo dõi nhiệt độ và nhịp thở, tái khám ngay nếu khó thở.',
      prescriptions: [
        { medicine_name: 'Paracetamol 250mg gói', dosage: '1.5 gói', frequency: 'Khi sốt ≥ 38.5°C, cách 4-6h', duration: '5 ngày', quantity: 10, note: '' },
        { medicine_name: 'Siro ho thảo dược Prospan', dosage: '5ml', frequency: '3 lần/ngày', duration: '7 ngày', quantity: 1, note: '' }
      ],
      labNotes: 'Test cúm A/B âm tính.',
      followUpDate: daysAgoIso(-3).slice(0, 10),
      fee: 200000,
      paymentStatus: 'da_thanh_toan'
    },
    {
      code: 'HS-2026-0008',
      patientId: patientIds[3],
      doctorId: doc1Id,
      visitDate: daysAgoIso(0, 10, 15),
      department: 'Nội tổng quát',
      status: 'dang_kham',
      chiefComplaint: 'Đau mỏi cổ vai gáy kéo dài 1 tuần do làm việc máy tính',
      clinicalExam: 'Co cứng nhẹ cơ thang hai bên, tầm vận động cột sống cổ hạn chế nhẹ khi xoay.',
      vitals: { blood_pressure: '115/72', heart_rate: 76, temperature: 36.6, spo2: 99, weight: 52, height: 162 },
      diagnosis: 'Hội chứng cổ vai gáy',
      icd: 'M54.2',
      treatmentPlan: 'Chườm ấm, giãn cơ vùng cổ mỗi 1 giờ làm việc.',
      prescriptions: [],
      labNotes: 'Chờ kết quả X-quang cột sống cổ thẳng nghiêng.',
      followUpDate: '',
      fee: 250000,
      paymentStatus: 'chua_thanh_toan'
    },
    {
      code: 'HS-2026-0009',
      patientId: patientIds[0],
      doctorId: doc2Id,
      visitDate: daysAgoIso(0, 14, 0),
      department: 'Tim mạch - Nội tiết',
      status: 'cho_kham',
      chiefComplaint: 'Kiểm tra lại chỉ số huyết áp sau 1 tuần dùng thuốc',
      clinicalExam: '',
      vitals: { blood_pressure: '134/84', heart_rate: 78, temperature: 36.5, spo2: 98, weight: 58, height: 158 },
      diagnosis: '',
      icd: '',
      treatmentPlan: '',
      prescriptions: [],
      labNotes: '',
      followUpDate: '',
      fee: 150000,
      paymentStatus: 'chua_thanh_toan'
    }
  ];

  for (const r of recordsSeed) {
    insertRecord.run(
      r.code,
      r.patientId,
      r.doctorId,
      r.visitDate,
      r.department,
      r.status,
      r.chiefComplaint,
      r.clinicalExam,
      JSON.stringify(r.vitals),
      r.diagnosis,
      r.icd,
      r.treatmentPlan,
      JSON.stringify(r.prescriptions),
      r.labNotes,
      r.followUpDate,
      r.fee,
      r.paymentStatus,
      receptId,
      now,
      now
    );
  }

  db.prepare(`
    INSERT INTO audit_logs (user_id, username, action, entity_type, entity_id, summary, created_at)
    VALUES (?, 'admin', 'SEED', 'system', '0', 'Khởi tạo dữ liệu mẫu hệ thống quản lý bệnh nhân & hồ sơ khám bệnh', ?)
  `).run(adminId, now);
}

module.exports = {
  initDatabase
};

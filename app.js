(() => {
  const state = {
    user: null,
    route: 'dashboard',
    doctors: [],
    allPatientsCache: [],
    patientsPage: 1,
    recordsPage: 1,
    adminTab: 'users'
  };

  const ROLE_LABELS = {
    admin: 'Quản trị viên',
    doctor: 'Bác sĩ',
    receptionist: 'Lễ tân / Tiếp đón'
  };

  const STATUS_LABELS = {
    cho_kham: { text: 'Chờ khám', cls: 'badge-warning' },
    dang_kham: { text: 'Đang khám', cls: 'badge-info' },
    hoan_thanh: { text: 'Hoàn thành', cls: 'badge-success' },
    tai_kham: { text: 'Hẹn tái khám', cls: 'badge-primary' }
  };

  const PAYMENT_LABELS = {
    chua_thanh_toan: { text: 'Chưa thanh toán', cls: 'badge-danger' },
    da_thanh_toan: { text: 'Đã thanh toán', cls: 'badge-success' }
  };

  const ROUTE_META = {
    dashboard: {
      title: 'Tổng quan',
      subtitle: 'Theo dõi hoạt động khám chữa bệnh và thống kê phòng khám'
    },
    patients: {
      title: 'Quản lý Bệnh nhân',
      subtitle: 'Hồ sơ hành chính, tiền sử dị ứng và lịch sử khám bệnh'
    },
    records: {
      title: 'Hồ sơ Khám bệnh',
      subtitle: 'Tiếp nhận khám, chỉ số sinh hiệu, chẩn đoán và kê đơn thuốc'
    },
    admin: {
      title: 'Quản trị Hệ thống (Admin)',
      subtitle: 'Quản lý tài khoản nhân sự, phân quyền và nhật ký hoạt động'
    }
  };

  // Utilities
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatVnd(amount) {
    return new Intl.NumberFormat('vi-VN').format(Number(amount || 0)) + ' đ';
  }

  function calculateAge(dob) {
    if (!dob) return '—';
    const birth = new Date(dob);
    if (Number.isNaN(birth.getTime())) return '—';
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return `${age} tuổi`;
  }

  function formatDateTimeDisplay(str) {
    if (!str) return '—';
    return str.replace('T', ' ').slice(0, 16);
  }

  function toDatetimeLocalValue(str) {
    if (!str) {
      const now = new Date();
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      return now.toISOString().slice(0, 16);
    }
    return str.replace(' ', 'T').slice(0, 16);
  }

  function toast(message, type = 'info') {
    const container = $('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3500);
  }

  async function apiFetch(url, options = {}) {
    const opts = {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      credentials: 'same-origin',
      ...options
    };
    if (opts.body && typeof opts.body !== 'string') {
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && state.user) {
        state.user = null;
        renderAuthState();
      }
      throw new Error(data.error || `Lỗi HTTP ${res.status}`);
    }
    return data;
  }

  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  // Auth & Initialization
  async function init() {
    bindGlobalEvents();
    try {
      const data = await apiFetch('/api/auth/me');
      state.user = data.user;
    } catch {
      state.user = null;
    }
    renderAuthState();
    if (state.user) {
      await afterLoginLoad();
    }
  }

  function renderAuthState() {
    if (!state.user) {
      $('login-view').classList.remove('hidden');
      $('app-view').classList.add('hidden');
      return;
    }
    $('login-view').classList.add('hidden');
    $('app-view').classList.remove('hidden');

    $('user-fullname').textContent = state.user.full_name;
    $('user-role-badge').textContent = ROLE_LABELS[state.user.role] || state.user.role;
    $('user-avatar').textContent = (state.user.full_name || 'U').trim().slice(0, 1).toUpperCase();

    if (state.user.role === 'admin') {
      $('nav-admin').classList.remove('hidden');
    } else {
      $('nav-admin').classList.add('hidden');
      if (state.route === 'admin') {
        state.route = 'dashboard';
      }
    }
    switchRoute(state.route);
  }

  async function afterLoginLoad() {
    await loadDoctors();
    await loadRouteData(state.route);
  }

  async function loadDoctors() {
    try {
      const data = await apiFetch('/api/doctors');
      state.doctors = data.doctors || [];
      const filterSelect = $('record-doctor-filter');
      filterSelect.innerHTML = '<option value="all">Tất cả bác sĩ</option>' +
        state.doctors.map((d) => `<option value="${d.id}">${escapeHtml(d.full_name)}</option>`).join('');
    } catch (err) {
      console.error(err);
    }
  }

  function switchRoute(route) {
    if (route === 'admin' && state.user?.role !== 'admin') {
      route = 'dashboard';
    }
    state.route = route;
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.route === route);
    });
    document.querySelectorAll('.route-view').forEach((sec) => {
      sec.classList.toggle('hidden', sec.id !== `view-${route}`);
    });
    const meta = ROUTE_META[route] || ROUTE_META.dashboard;
    $('page-title').textContent = meta.title;
    $('page-subtitle').textContent = meta.subtitle;
    $('sidebar').classList.remove('open');
    loadRouteData(route);
  }

  async function loadRouteData(route) {
    if (!state.user) return;
    if (route === 'dashboard') await loadDashboard();
    else if (route === 'patients') await loadPatients();
    else if (route === 'records') await loadRecords();
    else if (route === 'admin') await loadAdminData();
  }

  // ==========================
  // DASHBOARD
  // ==========================
  async function loadDashboard() {
    try {
      const data = await apiFetch('/api/dashboard');
      const k = data.kpis;
      $('dashboard-kpis').innerHTML = `
        <div class="kpi-card">
          <div class="kpi-label">Tổng bệnh nhân</div>
          <div class="kpi-value">${k.totalPatients}</div>
          <div class="kpi-sub">Đang quản lý theo dõi</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Lượt khám hôm nay</div>
          <div class="kpi-value">${k.todayRecords}</div>
          <div class="kpi-sub">Tổng cộng ${k.totalRecords} hồ sơ</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Đang chờ / Đang khám</div>
          <div class="kpi-value">${k.waitingRecords}</div>
          <div class="kpi-sub">Cần xử lý tại phòng khám</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Doanh thu đã thu</div>
          <div class="kpi-value">${formatVnd(k.totalRevenue)}</div>
          <div class="kpi-sub">${k.activeStaff} nhân sự đang hoạt động</div>
        </div>
      `;

      const maxCount = Math.max(1, ...data.visitTrend.map((x) => x.count));
      $('visit-trend-chart').innerHTML = data.visitTrend.map((day) => {
        const pct = Math.round((day.count / maxCount) * 100);
        return `
          <div class="bar-col">
            <div class="bar-count">${day.count}</div>
            <div class="bar-track">
              <div class="bar-fill" style="height: ${Math.max(4, pct)}%"></div>
            </div>
            <div class="bar-label">${escapeHtml(day.label)}</div>
          </div>
        `;
      }).join('');

      const totalRec = Math.max(1, k.totalRecords);
      const statusMap = {};
      for (const s of data.statusBreakdown) statusMap[s.status] = s.count;

      const statusRowsHtml = Object.entries(STATUS_LABELS).map(([key, meta]) => {
        const count = statusMap[key] || 0;
        const pct = Math.round((count / totalRec) * 100);
        return `
          <div class="breakdown-row">
            <div class="breakdown-top">
              <span>${meta.text}</span>
              <span><strong>${count}</strong> (${pct}%)</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');

      const deptHtml = (data.departmentBreakdown || []).slice(0, 4).map((d) => `
        <span class="badge badge-neutral" style="margin: 4px 6px 0 0;">${escapeHtml(d.department)}: ${d.count}</span>
      `).join('');

      $('status-breakdown-box').innerHTML = `
        <div class="breakdown-list">${statusRowsHtml}</div>
        <div style="margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--border);">
          <div class="kpi-label" style="margin-bottom: 6px;">Theo chuyên khoa</div>
          <div>${deptHtml || '<span class="text-muted">Chưa có dữ liệu</span>'}</div>
        </div>
      `;

      const tbody = $('dashboard-recent-tbody');
      if (!data.recentRecords.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-muted">Chưa có hồ sơ khám bệnh nào</td></tr>';
        return;
      }

      tbody.innerHTML = data.recentRecords.map((r) => {
        const st = STATUS_LABELS[r.status] || { text: r.status, cls: 'badge-neutral' };
        return `
          <tr>
            <td><span class="code-pill">${escapeHtml(r.record_code)}</span></td>
            <td>
              <div class="cell-main">${escapeHtml(r.patient_name)}</div>
              <div class="cell-sub">${escapeHtml(r.patient_code)} · ${escapeHtml(r.patient_phone)}</div>
            </td>
            <td>${escapeHtml(formatDateTimeDisplay(r.visit_date))}</td>
            <td>${escapeHtml(r.doctor_name)}</td>
            <td>
              <div class="cell-main">${escapeHtml(r.diagnosis || 'Chưa có chẩn đoán')}</div>
              <div class="cell-sub">${escapeHtml(r.chief_complaint)}</div>
            </td>
            <td><span class="badge ${st.cls}">${st.text}</span></td>
            <td>
              <button type="button" class="btn btn-outline btn-sm" data-action="view-record" data-id="${r.id}">Xem</button>
            </td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ==========================
  // PATIENTS
  // ==========================
  async function loadPatients(page = state.patientsPage) {
    state.patientsPage = page;
    const q = encodeURIComponent($('patient-search').value.trim());
    const gender = encodeURIComponent($('patient-gender-filter').value);
    const status = encodeURIComponent($('patient-status-filter').value);

    try {
      const data = await apiFetch(`/api/patients?q=${q}&gender=${gender}&status=${status}&page=${page}&limit=10`);
      const tbody = $('patients-tbody');
      const isAdmin = state.user?.role === 'admin';

      if (!data.patients.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-muted">Không tìm thấy bệnh nhân phù hợp</td></tr>';
      } else {
        tbody.innerHTML = data.patients.map((p) => {
          const hasAllergy = p.allergies && p.allergies.toLowerCase() !== 'không';
          return `
            <tr>
              <td><span class="code-pill">${escapeHtml(p.patient_code)}</span></td>
              <td>
                <div class="cell-main">${escapeHtml(p.full_name)}</div>
                <div class="cell-sub">${escapeHtml(p.address || 'Chưa cập nhật địa chỉ')}</div>
              </td>
              <td>
                <div>${escapeHtml(p.dob)}</div>
                <div class="cell-sub">${calculateAge(p.dob)}</div>
              </td>
              <td>${escapeHtml(p.gender)}</td>
              <td>
                <div>${escapeHtml(p.phone)}</div>
                <div class="cell-sub">${p.bhyt_number ? 'BHYT: ' + escapeHtml(p.bhyt_number) : 'Không BHYT'}</div>
              </td>
              <td>
                <span class="badge badge-neutral">${escapeHtml(p.blood_type || 'Chưa rõ')}</span>
                ${hasAllergy ? `<span class="badge badge-danger" style="margin-left:4px;">Dị ứng: ${escapeHtml(p.allergies)}</span>` : ''}
              </td>
              <td>
                <div class="cell-main">${p.visit_count || 0} lần</div>
                <div class="cell-sub">${p.last_visit_date ? 'Gần nhất: ' + escapeHtml(p.last_visit_date.slice(0, 10)) : 'Chưa khám'}</div>
              </td>
              <td>
                <div class="row-actions">
                  <button type="button" class="btn btn-outline btn-sm" data-action="view-patient" data-id="${p.id}">Hồ sơ</button>
                  <button type="button" class="btn btn-outline btn-sm" data-action="new-record-for" data-id="${p.id}">+ Khám</button>
                  <button type="button" class="btn btn-outline btn-sm" data-action="edit-patient" data-id="${p.id}">Sửa</button>
                  ${isAdmin ? `<button type="button" class="btn btn-danger-outline btn-sm" data-action="delete-patient" data-id="${p.id}">Xóa</button>` : ''}
                </div>
              </td>
            </tr>
          `;
        }).join('');
      }

      renderPagination('patients-pagination', data.pagination, (p) => loadPatients(p));
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function openPatientModal(patient = null) {
    $('form-patient').reset();
    $('pt-id').value = patient ? patient.id : '';
    $('modal-patient-title').textContent = patient ? `Cập nhật bệnh nhân ${patient.patient_code}` : 'Tiếp nhận bệnh nhân mới';
    $('pt-status-wrap').classList.toggle('hidden', !patient);

    if (patient) {
      $('pt-full-name').value = patient.full_name || '';
      $('pt-dob').value = patient.dob || '';
      $('pt-gender').value = patient.gender || 'Nam';
      $('pt-phone').value = patient.phone || '';
      $('pt-cccd').value = patient.cccd || '';
      $('pt-bhyt').value = patient.bhyt_number || '';
      $('pt-blood-type').value = patient.blood_type || 'Chưa rõ';
      $('pt-address').value = patient.address || '';
      $('pt-allergies').value = patient.allergies || '';
      $('pt-chronic').value = patient.chronic_conditions || '';
      $('pt-emergency').value = patient.emergency_contact || '';
      $('pt-notes').value = patient.notes || '';
      $('pt-status').value = patient.status || 'active';
    }
    openModal('modal-patient');
  }

  async function openPatientDetail(patientId) {
    try {
      const data = await apiFetch(`/api/patients/${patientId}`);
      const p = data.patient;
      const records = data.records || [];
      const hasAllergy = p.allergies && p.allergies.toLowerCase() !== 'không';

      $('pt-detail-title').textContent = `Bệnh nhân ${p.patient_code} — ${p.full_name}`;
      $('pt-detail-body').innerHTML = `
        ${hasAllergy ? `<div class="allergy-banner"><strong>Cảnh báo dị ứng:</strong> ${escapeHtml(p.allergies)}</div>` : ''}
        <div class="info-grid">
          <div><div class="info-item-label">Họ tên</div><div class="info-item-val">${escapeHtml(p.full_name)} (${escapeHtml(p.gender)})</div></div>
          <div><div class="info-item-label">Ngày sinh</div><div class="info-item-val">${escapeHtml(p.dob)} (${calculateAge(p.dob)})</div></div>
          <div><div class="info-item-label">Điện thoại</div><div class="info-item-val">${escapeHtml(p.phone)}</div></div>
          <div><div class="info-item-label">CCCD</div><div class="info-item-val">${escapeHtml(p.cccd || '—')}</div></div>
          <div><div class="info-item-label">Số BHYT</div><div class="info-item-val">${escapeHtml(p.bhyt_number || '—')}</div></div>
          <div><div class="info-item-label">Nhóm máu</div><div class="info-item-val">${escapeHtml(p.blood_type || 'Chưa rõ')}</div></div>
          <div><div class="info-item-label">Bệnh lý nền</div><div class="info-item-val">${escapeHtml(p.chronic_conditions || 'Không')}</div></div>
          <div><div class="info-item-label">Liên hệ khẩn cấp</div><div class="info-item-val">${escapeHtml(p.emergency_contact || '—')}</div></div>
          <div><div class="info-item-label">Địa chỉ</div><div class="info-item-val">${escapeHtml(p.address || '—')}</div></div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <h4 style="margin:0;">Lịch sử khám bệnh (${records.length} lượt)</h4>
          <button type="button" class="btn btn-primary btn-sm" id="btn-detail-new-record">+ Tạo hồ sơ khám mới</button>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã hồ sơ</th>
                <th>Ngày khám</th>
                <th>Chuyên khoa &amp; Bác sĩ</th>
                <th>Chẩn đoán</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${records.length ? records.map((r) => {
                const st = STATUS_LABELS[r.status] || { text: r.status, cls: 'badge-neutral' };
                return `
                  <tr>
                    <td><span class="code-pill">${escapeHtml(r.record_code)}</span></td>
                    <td>${escapeHtml(formatDateTimeDisplay(r.visit_date))}</td>
                    <td><div>${escapeHtml(r.department)}</div><div class="cell-sub">${escapeHtml(r.doctor_name)}</div></td>
                    <td><div>${escapeHtml(r.diagnosis || '—')}</div><div class="cell-sub">${escapeHtml(r.chief_complaint)}</div></td>
                    <td><span class="badge ${st.cls}">${st.text}</span></td>
                    <td>
                      <button type="button" class="btn btn-outline btn-sm" data-action="view-record" data-id="${r.id}">Xem / In</button>
                    </td>
                  </tr>
                `;
              }).join('') : '<tr><td colspan="6" class="text-muted">Bệnh nhân chưa có lịch sử khám bệnh</td></tr>'}
            </tbody>
          </table>
        </div>
      `;

      $('btn-detail-new-record').onclick = () => {
        closeModal('modal-patient-detail');
        openRecordModal(null, p.id);
      };

      openModal('modal-patient-detail');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ==========================
  // MEDICAL RECORDS
  // ==========================
  async function loadRecords(page = state.recordsPage) {
    state.recordsPage = page;
    const q = encodeURIComponent($('record-search').value.trim());
    const status = encodeURIComponent($('record-status-filter').value);
    const doctorId = encodeURIComponent($('record-doctor-filter').value);
    const dateFrom = encodeURIComponent($('record-date-from').value);
    const dateTo = encodeURIComponent($('record-date-to').value);

    try {
      const data = await apiFetch(
        `/api/records?q=${q}&status=${status}&doctor_id=${doctorId}&date_from=${dateFrom}&date_to=${dateTo}&page=${page}&limit=10`
      );
      const tbody = $('records-tbody');
      const isAdmin = state.user?.role === 'admin';

      if (!data.records.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-muted">Không có hồ sơ khám bệnh nào khớp bộ lọc</td></tr>';
      } else {
        tbody.innerHTML = data.records.map((r) => {
          const st = STATUS_LABELS[r.status] || { text: r.status, cls: 'badge-neutral' };
          const pay = PAYMENT_LABELS[r.payment_status] || { text: r.payment_status, cls: 'badge-neutral' };
          return `
            <tr>
              <td><span class="code-pill">${escapeHtml(r.record_code)}</span></td>
              <td>
                <div class="cell-main">${escapeHtml(r.patient_name)}</div>
                <div class="cell-sub">${escapeHtml(r.patient_code)} · ${escapeHtml(r.patient_phone)}</div>
              </td>
              <td>
                <div>${escapeHtml(formatDateTimeDisplay(r.visit_date))}</div>
                <div class="cell-sub">${escapeHtml(r.department)}</div>
              </td>
              <td>${escapeHtml(r.doctor_name)}</td>
              <td>
                <div class="cell-main">${escapeHtml(r.diagnosis || 'Chưa chẩn đoán')} ${r.icd_code ? `(${escapeHtml(r.icd_code)})` : ''}</div>
                <div class="cell-sub">${escapeHtml(r.chief_complaint)}</div>
              </td>
              <td>
                <div>${formatVnd(r.exam_fee)}</div>
                <span class="badge ${pay.cls}" style="margin-top:3px;">${pay.text}</span>
              </td>
              <td><span class="badge ${st.cls}">${st.text}</span></td>
              <td>
                <div class="row-actions">
                  <button type="button" class="btn btn-outline btn-sm" data-action="view-record" data-id="${r.id}">Xem / In</button>
                  <button type="button" class="btn btn-outline btn-sm" data-action="edit-record" data-id="${r.id}">Khám / Sửa</button>
                  ${isAdmin ? `<button type="button" class="btn btn-danger-outline btn-sm" data-action="delete-record" data-id="${r.id}">Xóa</button>` : ''}
                </div>
              </td>
            </tr>
          `;
        }).join('');
      }

      renderPagination('records-pagination', data.pagination, (p) => loadRecords(p));
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function ensurePatientsSelectPopulated(selectedId = null) {
    const data = await apiFetch('/api/patients?status=active&limit=100');
    state.allPatientsCache = data.patients || [];
    const sel = $('rc-patient-id');
    sel.innerHTML = '<option value="">-- Chọn bệnh nhân --</option>' +
      state.allPatientsCache.map((p) =>
        `<option value="${p.id}">${escapeHtml(p.patient_code)} - ${escapeHtml(p.full_name)} (${escapeHtml(p.phone)})</option>`
      ).join('');
    if (selectedId) sel.value = String(selectedId);
  }

  function populateDoctorSelect(selectedId = null) {
    const sel = $('rc-doctor-id');
    sel.innerHTML = '<option value="">-- Chưa phân công --</option>' +
      state.doctors.map((d) =>
        `<option value="${d.id}">${escapeHtml(d.full_name)} (${escapeHtml(d.department || 'Đa khoa')})</option>`
      ).join('');
    if (selectedId) sel.value = String(selectedId);
  }

  function addRxRow(item = {}) {
    const tbody = $('rx-rows-tbody');
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="text" class="rx-name" placeholder="Tên thuốc + hàm lượng" value="${escapeHtml(item.medicine_name || '')}" /></td>
      <td><input type="text" class="rx-dosage" placeholder="1 viên" value="${escapeHtml(item.dosage || '')}" /></td>
      <td><input type="text" class="rx-freq" placeholder="Sáng - Tối" value="${escapeHtml(item.frequency || '')}" /></td>
      <td><input type="text" class="rx-dur" placeholder="7 ngày" value="${escapeHtml(item.duration || '')}" /></td>
      <td><input type="number" class="rx-qty" min="0" placeholder="14" value="${item.quantity != null ? escapeHtml(item.quantity) : ''}" style="width:72px;" /></td>
      <td><input type="text" class="rx-note" placeholder="Sau ăn" value="${escapeHtml(item.note || '')}" /></td>
      <td><button type="button" class="btn-icon rx-remove" title="Xóa dòng">&times;</button></td>
    `;
    tr.querySelector('.rx-remove').onclick = () => tr.remove();
    tbody.appendChild(tr);
  }

  function updateBmiPreview() {
    const w = Number($('vt-weight').value);
    const h = Number($('vt-height').value);
    if (w > 0 && h > 0) {
      const m = h / 100;
      const bmi = (w / (m * m)).toFixed(1);
      $('vt-bmi-preview').textContent = bmi;
    } else {
      $('vt-bmi-preview').textContent = '—';
    }
  }

  async function openRecordModal(record = null, preselectedPatientId = null) {
    $('form-record').reset();
    $('rx-rows-tbody').innerHTML = '';
    $('rc-id').value = record ? record.id : '';
    $('modal-record-title').textContent = record
      ? `Cập nhật hồ sơ ${record.record_code}`
      : 'Tạo Hồ sơ Khám bệnh mới';

    await ensurePatientsSelectPopulated(record ? record.patient_id : preselectedPatientId);
    populateDoctorSelect(record ? record.doctor_id : (state.user.role === 'doctor' ? state.user.id : null));
    $('rc-patient-id').disabled = Boolean(record);

    if (record) {
      $('rc-visit-date').value = toDatetimeLocalValue(record.visit_date);
      $('rc-department').value = record.department || 'Nội tổng quát';
      $('rc-status').value = record.status || 'cho_kham';
      $('rc-follow-up').value = record.follow_up_date || '';

      const v = record.vitals || {};
      $('vt-bp').value = v.blood_pressure || '';
      $('vt-hr').value = v.heart_rate ?? '';
      $('vt-temp').value = v.temperature ?? '';
      $('vt-spo2').value = v.spo2 ?? '';
      $('vt-weight').value = v.weight ?? '';
      $('vt-height').value = v.height ?? '';

      $('rc-complaint').value = record.chief_complaint || '';
      $('rc-clinical').value = record.clinical_exam || '';
      $('rc-diagnosis').value = record.diagnosis || '';
      $('rc-icd').value = record.icd_code || '';
      $('rc-lab').value = record.lab_notes || '';
      $('rc-treatment').value = record.treatment_plan || '';
      $('rc-fee').value = record.exam_fee ?? 200000;
      $('rc-payment-status').value = record.payment_status || 'chua_thanh_toan';

      if (record.prescriptions && record.prescriptions.length) {
        record.prescriptions.forEach((rx) => addRxRow(rx));
      } else {
        addRxRow();
      }
    } else {
      $('rc-visit-date').value = toDatetimeLocalValue(null);
      $('rc-status').value = state.user.role === 'doctor' ? 'dang_kham' : 'cho_kham';
      $('rc-fee').value = 200000;
      addRxRow();
    }

    updateBmiPreview();
    openModal('modal-record');
  }

  async function openRecordViewModal(recordId) {
    try {
      const data = await apiFetch(`/api/records/${recordId}`);
      const r = data.record;
      const v = r.vitals || {};
      const st = STATUS_LABELS[r.status] || { text: r.status, cls: 'badge-neutral' };
      const pay = PAYMENT_LABELS[r.payment_status] || { text: r.payment_status, cls: 'badge-neutral' };
      const hasAllergy = r.patient_allergies && r.patient_allergies.toLowerCase() !== 'không';

      let bmiStr = '—';
      if (v.weight > 0 && v.height > 0) {
        bmiStr = (v.weight / ((v.height / 100) ** 2)).toFixed(1);
      }

      $('record-view-body').innerHTML = `
        <div class="record-sheet">
          <div class="sheet-header">
            <div>
              <div style="font-size:18px; font-weight:700; color:var(--primary);">PHÒNG KHÁM ĐA KHOA MEDICARE VN</div>
              <div class="text-muted">Phiếu Khám Bệnh &amp; Đơn Thuốc Điện Tử</div>
            </div>
            <div style="text-align:right;">
              <div><strong>Mã hồ sơ:</strong> <span class="code-pill">${escapeHtml(r.record_code)}</span></div>
              <div class="text-muted" style="margin-top:4px;">Ngày khám: ${escapeHtml(formatDateTimeDisplay(r.visit_date))}</div>
            </div>
          </div>

          ${hasAllergy ? `<div class="allergy-banner"><strong>Cảnh báo dị ứng:</strong> ${escapeHtml(r.patient_allergies)}</div>` : ''}

          <div class="info-grid">
            <div><div class="info-item-label">Bệnh nhân</div><div class="info-item-val">${escapeHtml(r.patient_name)} (${escapeHtml(r.patient_code)})</div></div>
            <div><div class="info-item-label">Ngày sinh / Giới tính</div><div class="info-item-val">${escapeHtml(r.patient_dob)} (${calculateAge(r.patient_dob)}) · ${escapeHtml(r.patient_gender)}</div></div>
            <div><div class="info-item-label">Điện thoại / Nhóm máu</div><div class="info-item-val">${escapeHtml(r.patient_phone)} · ${escapeHtml(r.patient_blood_type || 'Chưa rõ')}</div></div>
            <div><div class="info-item-label">Chuyên khoa</div><div class="info-item-val">${escapeHtml(r.department)}</div></div>
            <div><div class="info-item-label">Bác sĩ khám</div><div class="info-item-val">${escapeHtml(r.doctor_name)}</div></div>
            <div><div class="info-item-label">Trạng thái</div><div class="info-item-val"><span class="badge ${st.cls}">${st.text}</span></div></div>
          </div>

          <div class="sheet-section">
            <h4>Chỉ số sinh hiệu</h4>
            <div class="text-muted" style="color:var(--text);">
              Huyết áp: <strong>${escapeHtml(v.blood_pressure || '—')}</strong> mmHg &nbsp;|&nbsp;
              Mạch: <strong>${v.heart_rate ?? '—'}</strong> l/p &nbsp;|&nbsp;
              Nhiệt độ: <strong>${v.temperature ?? '—'}</strong> °C &nbsp;|&nbsp;
              SpO2: <strong>${v.spo2 ?? '—'}</strong>% &nbsp;|&nbsp;
              Cân nặng: <strong>${v.weight ?? '—'}</strong> kg &nbsp;|&nbsp;
              Chiều cao: <strong>${v.height ?? '—'}</strong> cm &nbsp;|&nbsp;
              BMI: <strong>${bmiStr}</strong>
            </div>
          </div>

          <div class="sheet-section">
            <h4>Lý do khám &amp; Khám lâm sàng</h4>
            <div><strong>Lý do khám:</strong> ${escapeHtml(r.chief_complaint)}</div>
            <div><strong>Khám lâm sàng:</strong> ${escapeHtml(r.clinical_exam || 'Chưa ghi nhận')}</div>
            <div><strong>Cận lâm sàng:</strong> ${escapeHtml(r.lab_notes || 'Không')}</div>
          </div>

          <div class="sheet-section">
            <h4>Chẩn đoán &amp; Hướng điều trị</h4>
            <div><strong>Chẩn đoán:</strong> ${escapeHtml(r.diagnosis || 'Chưa có')} ${r.icd_code ? `<span class="code-pill">${escapeHtml(r.icd_code)}</span>` : ''}</div>
            <div><strong>Hướng điều trị / Lời dặn:</strong> ${escapeHtml(r.treatment_plan || '—')}</div>
            ${r.follow_up_date ? `<div><strong>Ngày hẹn tái khám:</strong> ${escapeHtml(r.follow_up_date)}</div>` : ''}
          </div>

          <div class="sheet-section">
            <h4>Đơn thuốc (${r.prescriptions.length} khoản)</h4>
            ${r.prescriptions.length ? `
              <table class="data-table">
                <thead>
                  <tr>
                    <th>STT</th>
                    <th>Tên thuốc &amp; Hàm lượng</th>
                    <th>Liều dùng</th>
                    <th>Cách dùng</th>
                    <th>Thời gian</th>
                    <th>Số lượng</th>
                    <th>Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  ${r.prescriptions.map((rx, idx) => `
                    <tr>
                      <td>${idx + 1}</td>
                      <td><strong>${escapeHtml(rx.medicine_name)}</strong></td>
                      <td>${escapeHtml(rx.dosage)}</td>
                      <td>${escapeHtml(rx.frequency)}</td>
                      <td>${escapeHtml(rx.duration)}</td>
                      <td>${escapeHtml(rx.quantity)}</td>
                      <td>${escapeHtml(rx.note || '—')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : '<div class="text-muted">Không kê đơn thuốc trong lượt khám này.</div>'}
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:18px; padding-top:12px; border-top:1px solid var(--border);">
            <div>
              <strong>Chi phí khám:</strong> ${formatVnd(r.exam_fee)}
              <span class="badge ${pay.cls}" style="margin-left:6px;">${pay.text}</span>
            </div>
            <div class="text-muted">Bác sĩ ký tên: ______________________</div>
          </div>
        </div>
      `;
      openModal('modal-record-view');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ==========================
  // ADMIN PANEL
  // ==========================
  async function loadAdminData() {
    if (state.adminTab === 'users') await loadAdminUsers();
    else await loadAdminAuditLogs();
  }

  async function loadAdminUsers() {
    try {
      const data = await apiFetch('/api/admin/users');
      const tbody = $('admin-users-tbody');
      tbody.innerHTML = data.users.map((u) => {
        const isSelf = u.id === state.user.id;
        return `
          <tr>
            <td><span class="code-pill">${escapeHtml(u.username)}</span></td>
            <td><strong>${escapeHtml(u.full_name)}</strong></td>
            <td><span class="badge badge-info">${ROLE_LABELS[u.role] || u.role}</span></td>
            <td>${escapeHtml(u.department || '—')}</td>
            <td>
              <div>${escapeHtml(u.phone || '—')}</div>
              <div class="cell-sub">${escapeHtml(u.email || '')}</div>
            </td>
            <td>
              <span class="badge ${u.is_active ? 'badge-success' : 'badge-danger'}">
                ${u.is_active ? 'Hoạt động' : 'Đã khóa'}
              </span>
            </td>
            <td>
              <div class="row-actions">
                <button type="button" class="btn btn-outline btn-sm" data-action="edit-user" data-id="${u.id}">Sửa</button>
                ${!isSelf ? `<button type="button" class="btn btn-danger-outline btn-sm" data-action="delete-user" data-id="${u.id}">Xóa</button>` : '<span class="text-muted">Bạn</span>'}
              </div>
            </td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function loadAdminAuditLogs() {
    try {
      const data = await apiFetch('/api/admin/audit-logs?limit=80');
      const tbody = $('admin-audit-tbody');
      tbody.innerHTML = data.logs.map((l) => `
        <tr>
          <td>${escapeHtml(formatDateTimeDisplay(l.created_at))}</td>
          <td><strong>${escapeHtml(l.username)}</strong></td>
          <td><span class="code-pill">${escapeHtml(l.action)}</span></td>
          <td>${escapeHtml(l.entity_type)} #${escapeHtml(l.entity_id)}</td>
          <td>${escapeHtml(l.summary)}</td>
        </tr>
      `).join('');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function openUserModal(user = null) {
    $('form-user').reset();
    $('usr-id').value = user ? user.id : '';
    $('modal-user-title').textContent = user ? `Cập nhật tài khoản: ${user.username}` : 'Tạo tài khoản nhân sự mới';
    $('usr-username').disabled = Boolean(user);
    $('usr-active-wrap').classList.toggle('hidden', !user);
    $('usr-password-label').innerHTML = user
      ? 'Đặt lại mật khẩu (để trống nếu giữ nguyên)'
      : 'Mật khẩu <span class="req">*</span>';
    $('usr-password').required = !user;

    if (user) {
      $('usr-username').value = user.username;
      $('usr-role').value = user.role;
      $('usr-full-name').value = user.full_name;
      $('usr-department').value = user.department || '';
      $('usr-phone').value = user.phone || '';
      $('usr-email').value = user.email || '';
      $('usr-active').value = user.is_active ? '1' : '0';
    }
    openModal('modal-user');
  }

  // ==========================
  // PAGINATION & CSV EXPORT
  // ==========================
  function renderPagination(containerId, pagination, onPageChange) {
    const el = $(containerId);
    if (!pagination) {
      el.innerHTML = '';
      return;
    }
    const { page, totalPages, total } = pagination;
    el.innerHTML = `
      <span>Tổng cộng <strong>${total}</strong> mục · Trang ${page}/${totalPages}</span>
      <div class="pagination-btns">
        <button type="button" class="btn btn-outline btn-sm" ${page <= 1 ? 'disabled' : ''} data-pg="${page - 1}">← Trước</button>
        <button type="button" class="btn btn-outline btn-sm" ${page >= totalPages ? 'disabled' : ''} data-pg="${page + 1}">Sau →</button>
      </div>
    `;
    el.querySelectorAll('button[data-pg]').forEach((btn) => {
      btn.onclick = () => onPageChange(Number(btn.dataset.pg));
    });
  }

  function downloadCsv(filename, headers, rows) {
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.map(escapeCsv).join(',')];
    for (const row of rows) {
      lines.push(row.map(escapeCsv).join(','));
    }
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ==========================
  // EVENTS BINDING
  // ==========================
  function bindGlobalEvents() {
    // Demo quick login
    document.querySelectorAll('.demo-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        $('login-username').value = chip.dataset.user;
        $('login-password').value = chip.dataset.pass;
      });
    });

    // Login submit
    $('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('login-error').classList.add('hidden');
      const username = $('login-username').value.trim();
      const password = $('login-password').value;
      try {
        const data = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: { username, password }
        });
        state.user = data.user;
        renderAuthState();
        await afterLoginLoad();
        toast(`Chào mừng ${data.user.full_name}`, 'success');
      } catch (err) {
        $('login-error').textContent = err.message;
        $('login-error').classList.remove('hidden');
      }
    });

    // Logout
    $('btn-logout').addEventListener('click', async () => {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch { /* ignore */ }
      state.user = null;
      renderAuthState();
      toast('Đã đăng xuất');
    });

    // Mobile menu
    $('btn-mobile-menu').addEventListener('click', () => {
      $('sidebar').classList.toggle('open');
    });

    // Navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchRoute(btn.dataset.route));
    });
    $('btn-goto-records').addEventListener('click', () => switchRoute('records'));

    // Quick buttons
    $('btn-quick-patient').addEventListener('click', () => openPatientModal(null));
    $('btn-add-patient').addEventListener('click', () => openPatientModal(null));
    $('btn-quick-record').addEventListener('click', () => openRecordModal(null));
    $('btn-add-record').addEventListener('click', () => openRecordModal(null));
    $('btn-add-user').addEventListener('click', () => openUserModal(null));
    $('btn-change-password').addEventListener('click', () => {
      $('form-password').reset();
      openModal('modal-password');
    });

    // Modal close buttons
    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });

    // Patient filters
    let ptTimer;
    $('patient-search').addEventListener('input', () => {
      clearTimeout(ptTimer);
      ptTimer = setTimeout(() => loadPatients(1), 220);
    });
    $('patient-gender-filter').addEventListener('change', () => loadPatients(1));
    $('patient-status-filter').addEventListener('change', () => loadPatients(1));

    // Record filters
    let rcTimer;
    $('record-search').addEventListener('input', () => {
      clearTimeout(rcTimer);
      rcTimer = setTimeout(() => loadRecords(1), 220);
    });
    ['record-status-filter', 'record-doctor-filter', 'record-date-from', 'record-date-to'].forEach((id) => {
      $(id).addEventListener('change', () => loadRecords(1));
    });

    // Admin subtabs
    document.querySelectorAll('.subtab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.adminTab = tab.dataset.admintab;
        document.querySelectorAll('.subtab').forEach((t) => t.classList.toggle('active', t === tab));
        $('admin-tab-users').classList.toggle('hidden', state.adminTab !== 'users');
        $('admin-tab-audit').classList.toggle('hidden', state.adminTab !== 'audit');
        loadAdminData();
      });
    });
    $('btn-refresh-audit').addEventListener('click', () => loadAdminAuditLogs());

    // Vitals BMI live update & Rx add button
    $('vt-weight').addEventListener('input', updateBmiPreview);
    $('vt-height').addEventListener('input', updateBmiPreview);
    $('btn-add-rx-row').addEventListener('click', () => addRxRow());
    $('btn-print-record').addEventListener('click', () => window.print());

    // Export CSV
    $('btn-export-patients').addEventListener('click', async () => {
      const data = await apiFetch('/api/patients?status=all&limit=100');
      downloadCsv(
        'danh-sach-benh-nhan.csv',
        ['Mã BN', 'Họ tên', 'Ngày sinh', 'Giới tính', 'SĐT', 'CCCD', 'BHYT', 'Nhóm máu', 'Dị ứng', 'Bệnh nền', 'Địa chỉ'],
        data.patients.map((p) => [p.patient_code, p.full_name, p.dob, p.gender, p.phone, p.cccd, p.bhyt_number, p.blood_type, p.allergies, p.chronic_conditions, p.address])
      );
      toast('Đã xuất danh sách bệnh nhân CSV', 'success');
    });

    $('btn-export-records').addEventListener('click', async () => {
      const data = await apiFetch('/api/records?limit=100');
      downloadCsv(
        'ho-so-kham-benh.csv',
        ['Mã hồ sơ', 'Mã BN', 'Bệnh nhân', 'Ngày khám', 'Khoa', 'Bác sĩ', 'Lý do khám', 'Chẩn đoán', 'ICD-10', 'Phí khám', 'Thanh toán', 'Trạng thái'],
        data.records.map((r) => [r.record_code, r.patient_code, r.patient_name, r.visit_date, r.department, r.doctor_name, r.chief_complaint, r.diagnosis, r.icd_code, r.exam_fee, r.payment_status, r.status])
      );
      toast('Đã xuất danh sách hồ sơ khám bệnh CSV', 'success');
    });

    // Save Patient
    $('form-patient').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('pt-id').value;
      const payload = {
        full_name: $('pt-full-name').value.trim(),
        dob: $('pt-dob').value,
        gender: $('pt-gender').value,
        phone: $('pt-phone').value.trim(),
        cccd: $('pt-cccd').value.trim(),
        bhyt_number: $('pt-bhyt').value.trim(),
        blood_type: $('pt-blood-type').value,
        address: $('pt-address').value.trim(),
        allergies: $('pt-allergies').value.trim(),
        chronic_conditions: $('pt-chronic').value.trim(),
        emergency_contact: $('pt-emergency').value.trim(),
        notes: $('pt-notes').value.trim(),
        status: $('pt-status').value
      };

      try {
        if (id) {
          await apiFetch(`/api/patients/${id}`, { method: 'PUT', body: payload });
          toast('Đã cập nhật thông tin bệnh nhân', 'success');
        } else {
          await apiFetch('/api/patients', { method: 'POST', body: payload });
          toast('Đã thêm bệnh nhân mới', 'success');
        }
        closeModal('modal-patient');
        await loadRouteData(state.route);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Save Medical Record
    $('form-record').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('rc-id').value;
      const rxRows = Array.from($('rx-rows-tbody').querySelectorAll('tr')).map((tr) => ({
        medicine_name: tr.querySelector('.rx-name').value.trim(),
        dosage: tr.querySelector('.rx-dosage').value.trim(),
        frequency: tr.querySelector('.rx-freq').value.trim(),
        duration: tr.querySelector('.rx-dur').value.trim(),
        quantity: tr.querySelector('.rx-qty').value,
        note: tr.querySelector('.rx-note').value.trim()
      })).filter((item) => item.medicine_name);

      const payload = {
        patient_id: Number($('rc-patient-id').value),
        doctor_id: $('rc-doctor-id').value ? Number($('rc-doctor-id').value) : null,
        visit_date: $('rc-visit-date').value.replace('T', ' '),
        department: $('rc-department').value,
        status: $('rc-status').value,
        follow_up_date: $('rc-follow-up').value,
        vitals: {
          blood_pressure: $('vt-bp').value.trim(),
          heart_rate: $('vt-hr').value,
          temperature: $('vt-temp').value,
          spo2: $('vt-spo2').value,
          weight: $('vt-weight').value,
          height: $('vt-height').value
        },
        chief_complaint: $('rc-complaint').value.trim(),
        clinical_exam: $('rc-clinical').value.trim(),
        diagnosis: $('rc-diagnosis').value.trim(),
        icd_code: $('rc-icd').value.trim(),
        lab_notes: $('rc-lab').value.trim(),
        treatment_plan: $('rc-treatment').value.trim(),
        prescriptions: rxRows,
        exam_fee: Number($('rc-fee').value || 0),
        payment_status: $('rc-payment-status').value
      };

      try {
        if (id) {
          await apiFetch(`/api/records/${id}`, { method: 'PUT', body: payload });
          toast('Đã cập nhật hồ sơ khám bệnh', 'success');
        } else {
          await apiFetch('/api/records', { method: 'POST', body: payload });
          toast('Đã tạo hồ sơ khám bệnh mới', 'success');
        }
        closeModal('modal-record');
        await loadRouteData(state.route);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Save Admin User
    $('form-user').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('usr-id').value;
      const payload = {
        username: $('usr-username').value.trim(),
        role: $('usr-role').value,
        full_name: $('usr-full-name').value.trim(),
        department: $('usr-department').value.trim(),
        phone: $('usr-phone').value.trim(),
        email: $('usr-email').value.trim()
      };
      const pw = $('usr-password').value;

      try {
        if (id) {
          payload.is_active = $('usr-active').value === '1';
          if (pw) payload.new_password = pw;
          await apiFetch(`/api/admin/users/${id}`, { method: 'PUT', body: payload });
          toast('Đã cập nhật tài khoản nhân sự', 'success');
        } else {
          payload.password = pw;
          await apiFetch('/api/admin/users', { method: 'POST', body: payload });
          toast('Đã tạo tài khoản mới', 'success');
        }
        closeModal('modal-user');
        await loadDoctors();
        await loadAdminUsers();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Change Password
    $('form-password').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/auth/change-password', {
          method: 'POST',
          body: {
            current_password: $('pw-current').value,
            new_password: $('pw-new').value
          }
        });
        closeModal('modal-password');
        toast('Đã đổi mật khẩu thành công', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Delegated table action buttons
    document.body.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = Number(btn.dataset.id);

      if (action === 'view-patient') {
        await openPatientDetail(id);
      } else if (action === 'new-record-for') {
        await openRecordModal(null, id);
      } else if (action === 'edit-patient') {
        const data = await apiFetch(`/api/patients/${id}`);
        openPatientModal(data.patient);
      } else if (action === 'delete-patient') {
        if (!confirm('Xác nhận xóa bệnh nhân này và toàn bộ hồ sơ khám liên quan?')) return;
        try {
          await apiFetch(`/api/patients/${id}`, { method: 'DELETE' });
          toast('Đã xóa bệnh nhân', 'success');
          await loadPatients();
        } catch (err) {
          toast(err.message, 'error');
        }
      } else if (action === 'view-record') {
        await openRecordViewModal(id);
      } else if (action === 'edit-record') {
        const data = await apiFetch(`/api/records/${id}`);
        await openRecordModal(data.record);
      } else if (action === 'delete-record') {
        if (!confirm('Xác nhận xóa hồ sơ khám bệnh này?')) return;
        try {
          await apiFetch(`/api/records/${id}`, { method: 'DELETE' });
          toast('Đã xóa hồ sơ khám bệnh', 'success');
          await loadRecords();
        } catch (err) {
          toast(err.message, 'error');
        }
      } else if (action === 'edit-user') {
        const data = await apiFetch('/api/admin/users');
        const user = data.users.find((u) => u.id === id);
        if (user) openUserModal(user);
      } else if (action === 'delete-user') {
        if (!confirm('Xác nhận xóa tài khoản nhân sự này?')) return;
        try {
          await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
          toast('Đã xóa tài khoản', 'success');
          await loadDoctors();
          await loadAdminUsers();
        } catch (err) {
          toast(err.message, 'error');
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();

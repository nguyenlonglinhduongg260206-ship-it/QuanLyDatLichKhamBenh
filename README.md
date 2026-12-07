# MediCare VN — Hệ thống Web Quản lý Bệnh nhân, Admin & Hồ sơ Khám bệnh

Ứng dụng web full-stack quản lý phòng khám với Node.js (không phụ thuộc thư viện ngoài, sử dụng `node:sqlite` tích hợp sẵn trên Node 24) và giao diện SPA hiện đại tiếng Việt.

## Tính năng chính

1. **Xác thực & Phân quyền (RBAC)**
   - Đăng nhập bằng Cookie HttpOnly ký HMAC-SHA256, mật khẩu băm `scrypt` kèm salt ngẫu nhiên.
   - 3 vai trò: **Quản trị viên (`admin`)**, **Bác sĩ (`doctor`)**, **Lễ tân (`receptionist`)**.
   - Đổi mật khẩu cá nhân.

2. **Tổng quan (Dashboard)**
   - Thống kê nhanh: Tổng bệnh nhân, Lượt khám hôm nay, Hồ sơ chờ/đang khám, Doanh thu đã thu.
   - Biểu đồ lượt khám 7 ngày gần nhất, phân bổ theo trạng thái và chuyên khoa, danh sách hồ sơ gần đây.

3. **Quản lý Bệnh nhân**
   - Tìm kiếm nhanh theo tên, mã bệnh nhân (`BN-xxxx`), SĐT, CCCD, BHYT; lọc giới tính và trạng thái.
   - Thông tin hành chính đầy đủ, cảnh báo dị ứng, bệnh lý nền, nhóm máu, liên hệ khẩn cấp.
   - Xem hồ sơ tổng hợp kèm lịch sử toàn bộ các lần khám bệnh và nút xuất CSV.

4. **Quản lý Hồ sơ Khám bệnh & Đơn thuốc**
   - Tiếp nhận khám mới, phân công bác sĩ và chuyên khoa, theo dõi trạng thái (`Chờ khám`, `Đang khám`, `Hoàn thành`, `Hẹn tái khám`).
   - Ghi nhận chỉ số sinh hiệu (Huyết áp, Mạch, Nhiệt độ, SpO2, Cân nặng, Chiều cao, tự động tính BMI).
   - Khám lâm sàng, chẩn đoán xác định + mã ICD-10, kết quả cận lâm sàng, hướng điều trị & hẹn tái khám.
   - Kê đơn thuốc nhiều dòng động, quản lý viện phí & trạng thái thanh toán.
   - **Xem & In phiếu khám bệnh / đơn thuốc** chuẩn định dạng in (`@media print`) và xuất CSV.

5. **Quản trị Hệ thống (Admin)**
   - Quản lý tài khoản nhân sự: tạo mới, sửa vai trò/chuyên khoa, khóa/mở khóa, đặt lại mật khẩu, xóa tài khoản.
   - Nhật ký hoạt động hệ thống (`Audit Logs`) ghi nhận toàn bộ thao tác quan trọng.

## Cách chạy ứng dụng

Yêu cầu: **Node.js >= 22.5 / 24** (đã tích hợp `node:sqlite`).

```bash
cd /Users/vantuan/.gemini/antigravity/scratch/he-thong-quan-ly-benh-nhan
npm start
```

Mở trình duyệt tại: `http://127.0.0.1:3000` (có thể đổi cổng qua biến môi trường `PORT=8080 npm start`).

## Tài khoản mẫu có sẵn

- **Admin**: `admin` / `admin123`
- **Bác sĩ**: `bs.hung` / `doctor123` (hoặc `bs.linh` / `doctor123`)
- **Lễ tân**: `letan` / `staff123`

## Chạy kiểm thử

```bash
npm test
```

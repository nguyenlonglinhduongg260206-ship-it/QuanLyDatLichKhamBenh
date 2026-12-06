
using Microsoft.AspNetCore.Mvc;
using QuanLyDatLichKhamBenh.Models;

namespace QuanLyDatLichKhamBenh.Controllers
{
    public class DoctorsController : Controller
    {
        private static List<Doctor> doctors = new List<Doctor>
        {
            // KHÁM TỔNG QUÁT - NỘI KHOA
            new Doctor { Id = 1, FullName = "Nguyễn Văn An", Specialty = "Nội khoa", Description = "Bác sĩ chuyên khám và điều trị các bệnh nội khoa.", Phone = "0901234567", IsActive = true },
            new Doctor { Id = 2, FullName = "Đỗ Minh Đức", Specialty = "Nội khoa", Description = "Bác sĩ tư vấn và chăm sóc sức khỏe tổng quát.", Phone = "0901234568", IsActive = true },
            new Doctor { Id = 3, FullName = "Trần Quốc Bảo", Specialty = "Nội khoa", Description = "Bác sĩ có kinh nghiệm khám sức khỏe định kỳ.", Phone = "0901234569", IsActive = true },
            new Doctor { Id = 4, FullName = "Phạm Thu Hà", Specialty = "Nội khoa", Description = "Bác sĩ chuyên kiểm tra và tư vấn sức khỏe.", Phone = "0901234570", IsActive = true },
            new Doctor { Id = 5, FullName = "Lê Minh Tuấn", Specialty = "Nội khoa", Description = "Bác sĩ chuyên khám và điều trị bệnh nội khoa.", Phone = "0901234571", IsActive = true },

            // TIM MẠCH
            new Doctor { Id = 6, FullName = "Lê Văn Minh", Specialty = "Tim mạch", Description = "Bác sĩ chuyên khám và điều trị bệnh tim mạch.", Phone = "0911234567", IsActive = true },
            new Doctor { Id = 7, FullName = "Nguyễn Quốc Huy", Specialty = "Tim mạch", Description = "Bác sĩ tư vấn và theo dõi sức khỏe tim mạch.", Phone = "0911234568", IsActive = true },
            new Doctor { Id = 8, FullName = "Phạm Minh Khang", Specialty = "Tim mạch", Description = "Bác sĩ chuyên kiểm tra các vấn đề về tim.", Phone = "0911234569", IsActive = true },
            new Doctor { Id = 9, FullName = "Trần Thu Trang", Specialty = "Tim mạch", Description = "Bác sĩ tư vấn phòng ngừa bệnh tim mạch.", Phone = "0911234570", IsActive = true },
            new Doctor { Id = 10, FullName = "Hoàng Đức Anh", Specialty = "Tim mạch", Description = "Bác sĩ chuyên khám và theo dõi bệnh tim mạch.", Phone = "0911234571", IsActive = true },

            // NHA KHOA
            new Doctor { Id = 11, FullName = "Phạm Minh Tuấn", Specialty = "Nha khoa", Description = "Bác sĩ chuyên khám và điều trị các bệnh răng miệng.", Phone = "0921234567", IsActive = true },
            new Doctor { Id = 12, FullName = "Hoàng Ngọc Lan", Specialty = "Nha khoa", Description = "Bác sĩ chuyên chăm sóc và điều trị răng miệng.", Phone = "0921234568", IsActive = true },
            new Doctor { Id = 13, FullName = "Nguyễn Thùy Linh", Specialty = "Nha khoa", Description = "Bác sĩ tư vấn và chăm sóc sức khỏe răng miệng.", Phone = "0921234569", IsActive = true },
            new Doctor { Id = 14, FullName = "Trần Minh Quân", Specialty = "Nha khoa", Description = "Bác sĩ chuyên khám và điều trị các vấn đề nha khoa.", Phone = "0921234570", IsActive = true },
            new Doctor { Id = 15, FullName = "Đỗ Thanh Hương", Specialty = "Nha khoa", Description = "Bác sĩ chuyên chăm sóc và phục hồi răng.", Phone = "0921234571", IsActive = true },

            // XÉT NGHIỆM
            new Doctor { Id = 16, FullName = "Nguyễn Thu Hà", Specialty = "Xét nghiệm", Description = "Bác sĩ chuyên thực hiện và tư vấn xét nghiệm y khoa.", Phone = "0931234567", IsActive = true },
            new Doctor { Id = 17, FullName = "Trần Minh Phương", Specialty = "Xét nghiệm", Description = "Bác sĩ tư vấn và hỗ trợ xét nghiệm y tế.", Phone = "0931234568", IsActive = true },
            new Doctor { Id = 18, FullName = "Lê Hoàng Nam", Specialty = "Xét nghiệm", Description = "Bác sĩ chuyên thực hiện các xét nghiệm y khoa.", Phone = "0931234569", IsActive = true },
            new Doctor { Id = 19, FullName = "Phạm Ngọc Mai", Specialty = "Xét nghiệm", Description = "Bác sĩ hỗ trợ kiểm tra và phân tích kết quả xét nghiệm.", Phone = "0931234570", IsActive = true },
            new Doctor { Id = 20, FullName = "Vũ Đức Long", Specialty = "Xét nghiệm", Description = "Bác sĩ tư vấn các xét nghiệm phục vụ khám sức khỏe.", Phone = "0931234571", IsActive = true }
        };

        // Hiển thị toàn bộ bác sĩ
        public IActionResult Index()
        {
            return View(doctors);
        }

        // Hiển thị bác sĩ theo từng chuyên khoa
        public IActionResult BySpecialty(string specialty)
        {
            var filteredDoctors = doctors
                .Where(d => d.Specialty == specialty && d.IsActive)
                .ToList();

            ViewBag.Specialty = specialty;

            return View(filteredDoctors);
        }
    }
}

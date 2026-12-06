
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using QuanLyDatLichKhamBenh.Data;
using QuanLyDatLichKhamBenh.Models;

namespace QuanLyDatLichKhamBenh.Controllers
{
    public class AppointmentsController : Controller
    {
        private readonly ApplicationDbContext _context;

        private static List<Doctor> doctors = new List<Doctor>
        {
            // KHÁM TỔNG QUÁT - NỘI KHOA
            new Doctor { Id = 1, FullName = "Nguyễn Văn An", Specialty = "Nội khoa" },
            new Doctor { Id = 2, FullName = "Đỗ Minh Đức", Specialty = "Nội khoa" },
            new Doctor { Id = 3, FullName = "Trần Quốc Bảo", Specialty = "Nội khoa" },
            new Doctor { Id = 4, FullName = "Phạm Thu Hà", Specialty = "Nội khoa" },
            new Doctor { Id = 5, FullName = "Lê Minh Tuấn", Specialty = "Nội khoa" },

            // TIM MẠCH
            new Doctor { Id = 6, FullName = "Lê Văn Minh", Specialty = "Tim mạch" },
            new Doctor { Id = 7, FullName = "Nguyễn Quốc Huy", Specialty = "Tim mạch" },
            new Doctor { Id = 8, FullName = "Phạm Minh Khang", Specialty = "Tim mạch" },
            new Doctor { Id = 9, FullName = "Trần Thu Trang", Specialty = "Tim mạch" },
            new Doctor { Id = 10, FullName = "Hoàng Đức Anh", Specialty = "Tim mạch" },

            // NHA KHOA
            new Doctor { Id = 11, FullName = "Phạm Minh Tuấn", Specialty = "Nha khoa" },
            new Doctor { Id = 12, FullName = "Hoàng Ngọc Lan", Specialty = "Nha khoa" },
            new Doctor { Id = 13, FullName = "Nguyễn Thùy Linh", Specialty = "Nha khoa" },
            new Doctor { Id = 14, FullName = "Trần Minh Quân", Specialty = "Nha khoa" },
            new Doctor { Id = 15, FullName = "Đỗ Thanh Hương", Specialty = "Nha khoa" },

            // XÉT NGHIỆM
            new Doctor { Id = 16, FullName = "Nguyễn Thu Hà", Specialty = "Xét nghiệm" },
            new Doctor { Id = 17, FullName = "Trần Minh Phương", Specialty = "Xét nghiệm" },
            new Doctor { Id = 18, FullName = "Lê Hoàng Nam", Specialty = "Xét nghiệm" },
            new Doctor { Id = 19, FullName = "Phạm Ngọc Mai", Specialty = "Xét nghiệm" },
            new Doctor { Id = 20, FullName = "Vũ Đức Long", Specialty = "Xét nghiệm" }
        };

        public AppointmentsController(ApplicationDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public IActionResult Create(int doctorId = 0, string specialty = "")
        {
            ViewBag.Doctors = doctors;

            if (doctorId == 0 && !string.IsNullOrEmpty(specialty))
            {
                var doctor = doctors.FirstOrDefault(
                    d => d.Specialty == specialty
                );

                doctorId = doctor?.Id ?? 0;
            }

            ViewBag.DoctorId = doctorId;

            return View();
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Create(Appointment appointment)
        {
            if (ModelState.IsValid)
            {
                appointment.Status = "Chờ xác nhận";
                appointment.CreatedAt = DateTime.Now;

                _context.Appointments.Add(appointment);
                await _context.SaveChangesAsync();

                return RedirectToAction("History");
            }

            ViewBag.Doctors = doctors;
            ViewBag.DoctorId = appointment.DoctorId;

            return View(appointment);
        }

        public async Task<IActionResult> History()
        {
            var appointments = await _context.Appointments
                .OrderByDescending(a => a.CreatedAt)
                .ToListAsync();

            return View(appointments);
        }
    }
}

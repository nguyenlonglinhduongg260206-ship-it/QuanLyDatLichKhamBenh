using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using QuanLyDatLichKhamBenh.Data;
using QuanLyDatLichKhamBenh.Models;
using Microsoft.AspNetCore.Identity;

namespace QuanLyDatLichKhamBenh.Controllers
{
    public class ProfileController : Controller
    {
        private readonly ApplicationDbContext _context;

        public ProfileController(ApplicationDbContext context)
        {
            _context = context;
        }

        // XEM HO SO
        [HttpGet]
        public async Task<IActionResult> Index()
        {
            int? userId = HttpContext.Session.GetInt32("UserId");

            // Chua dang nhap -> ve trang Login
            if (userId == null)
            {
                return RedirectToAction("Login", "Account");
            }

            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.UserId == userId.Value);

            if (user == null)
            {
                HttpContext.Session.Clear();
                return RedirectToAction("Login", "Account");
            }

            var model = new ProfileViewModel
            {
                FullName = user.FullName,
                PhoneNumber = user.PhoneNumber,
                Email = user.Email
            };

            return View(model);
        }

        // CAP NHAT HO SO
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Index(ProfileViewModel model)
        {
            int? userId = HttpContext.Session.GetInt32("UserId");

            if (userId == null)
            {
                return RedirectToAction("Login", "Account");
            }

            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.UserId == userId.Value);

            if (user == null)
            {
                HttpContext.Session.Clear();
                return RedirectToAction("Login", "Account");
            }

            // Email khong cho sua nen luon lay tu database
            model.Email = user.Email;

            // Bo qua kiem tra Email vi khong nhan tu form
            ModelState.Remove(nameof(model.Email));

            if (!ModelState.IsValid)
            {
                return View(model);
            }

            user.FullName = model.FullName.Trim();
            user.PhoneNumber = model.PhoneNumber.Trim();

            await _context.SaveChangesAsync();

            // Cap nhat ten hien tren thanh menu
            HttpContext.Session.SetString("FullName", user.FullName);

            TempData["Success"] = "Cập nhật thông tin thành công!";

            return RedirectToAction("Index");
        }

        // HIEN THI TRANG DOI MAT KHAU
        [HttpGet]
        public IActionResult ChangePassword()
        {
            if (HttpContext.Session.GetInt32("UserId") == null)
            {
                return RedirectToAction("Login", "Account");
            }

            return View();
        }

        // XU LY DOI MAT KHAU
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> ChangePassword(ChangePasswordViewModel model)
        {
            int? userId = HttpContext.Session.GetInt32("UserId");

            if (userId == null)
            {
                return RedirectToAction("Login", "Account");
            }

            if (!ModelState.IsValid)
            {
                return View(model);
            }

            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.UserId == userId.Value);

            if (user == null)
            {
                HttpContext.Session.Clear();
                return RedirectToAction("Login", "Account");
            }

            var hasher = new PasswordHasher<User>();

            var result = hasher.VerifyHashedPassword(
                user, user.PasswordHash, model.CurrentPassword);

            if (result == PasswordVerificationResult.Failed)
            {
                ModelState.AddModelError("CurrentPassword",
                    "Mật khẩu hiện tại không đúng");
                return View(model);
            }

            user.PasswordHash = hasher.HashPassword(user, model.NewPassword);

            await _context.SaveChangesAsync();

            TempData["Success"] = "Đổi mật khẩu thành công!";

            return RedirectToAction("ChangePassword");
        }
    }
}
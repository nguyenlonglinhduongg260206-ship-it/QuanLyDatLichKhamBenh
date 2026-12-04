
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using QuanLyDatLichKhamBenh.Data;
using QuanLyDatLichKhamBenh.Models;

namespace QuanLyDatLichKhamBenh.Controllers
{
    public class AccountController : Controller
    {
        private readonly ApplicationDbContext _context;
        private readonly PasswordHasher<User> _passwordHasher;

        public AccountController(ApplicationDbContext context)
        {
            _context = context;
            _passwordHasher = new PasswordHasher<User>();
        }

        // HIEN THI TRANG DANG KY
        [HttpGet]
        public IActionResult Register()
        {
            return View();
        }

        // XU LY DANG KY
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Register(RegisterViewModel model)
        {
            if (!ModelState.IsValid)
            {
                return View(model);
            }

            string email = model.Email.Trim().ToLower();

            bool emailExists = await _context.Users
                .AnyAsync(u => u.Email == email);

            if (emailExists)
            {
                ModelState.AddModelError("Email",
                    "Email này đã được đăng ký!");

                return View(model);
            }

            User user = new User
            {
                FullName = model.FullName.Trim(),
                PhoneNumber = model.PhoneNumber.Trim(),
                Email = email,
                Role = "Patient",
                CreatedAt = DateTime.Now
            };

            // MA HOA MAT KHAU
            user.PasswordHash = _passwordHasher.HashPassword(
                user, model.Password
            );

            _context.Users.Add(user);

            await _context.SaveChangesAsync();

            TempData["Success"] =
                "Đăng ký tài khoản thành công! Hãy đăng nhập.";

            return RedirectToAction("Login");
        }

        // HIEN THI TRANG DANG NHAP
        [HttpGet]
        public IActionResult Login()
        {
            return View();
        }

        // XU LY DANG NHAP
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Login(
            string email, string password)
        {
            if (string.IsNullOrWhiteSpace(email) ||
                string.IsNullOrWhiteSpace(password))
            {
                ViewBag.Error = "Vui lòng nhập đầy đủ thông tin.";
                return View();
            }

            email = email.Trim().ToLower();

            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.Email == email);

            if (user == null)
            {
                ViewBag.Error = "Email hoặc mật khẩu không chính xác.";
                return View();
            }

            var result = _passwordHasher.VerifyHashedPassword(
                user, user.PasswordHash, password
            );

            if (result == PasswordVerificationResult.Failed)
            {
                ViewBag.Error = "Email hoặc mật khẩu không chính xác.";
                return View();
            }

            // LUU THONG TIN DANG NHAP
            HttpContext.Session.SetInt32("UserId", user.UserId);
            HttpContext.Session.SetString("FullName", user.FullName);
            HttpContext.Session.SetString("Email", user.Email);
            HttpContext.Session.SetString("Role", user.Role);

            return RedirectToAction("Index", "Home");
        }

        // DANG XUAT
        [HttpPost]
        [ValidateAntiForgeryToken]
        public IActionResult Logout()
        {
            HttpContext.Session.Clear();

            return RedirectToAction("Index", "Home");
        }
    }
}

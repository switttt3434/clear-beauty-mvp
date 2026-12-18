using System;
using System.Threading.Tasks;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using ClearBeautyAPI.Data;
using ClearBeautyAPI.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClearBeautyAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly PasswordHasher<User> _hasher = new();

        public AuthController(AppDbContext context)
        {
            _context = context;
        }

        public record RegisterRequest(string Name, string Email, string Password, string? Phone, string? Role);
        public record LoginRequest(string Email, string Password);
        public record ChangePasswordRequest(string CurrentPassword, string NewPassword);

        [HttpPost("register")]
        public async Task<ActionResult<object>> Register(RegisterRequest req)
        {
            var email = (req.Email ?? "").Trim().ToLowerInvariant();
            if (string.IsNullOrWhiteSpace(req.Name) || string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(req.Password))
                return BadRequest("Заполните имя, email и пароль.");

            if (await _context.Users.AnyAsync(u => u.Email.ToLower() == email))
                return Conflict("Пользователь с таким email уже существует.");

            var role = req.Role == "master" ? "master" : "client";
            var user = new User
            {
                Name = req.Name.Trim(),
                Email = email,
                Phone = (req.Phone ?? "").Trim(),
                Role = role,
                CreatedAt = DateTime.UtcNow
            };
            user.PasswordHash = _hasher.HashPassword(user, req.Password);

            _context.Users.Add(user);
            await _context.SaveChangesAsync();

            await SignInUser(user);
            return Ok(new { user.Id, user.Name, user.Email, user.Phone, user.Role });
        }

        [HttpPost("login")]
        public async Task<ActionResult<object>> Login(LoginRequest req)
        {
            var email = (req.Email ?? "").Trim().ToLowerInvariant();
            var user = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == email);
            if (user == null)
                return Unauthorized("Неверный email или пароль.");

            var verify = _hasher.VerifyHashedPassword(user, user.PasswordHash, req.Password ?? "");
            if (verify == PasswordVerificationResult.Failed)
                return Unauthorized("Неверный email или пароль.");

            await SignInUser(user);
            return Ok(new { user.Id, user.Name, user.Email, user.Phone, user.Role });
        }
        [Authorize]
        [HttpGet("me")]
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        public async Task<ActionResult<object>> Me()
        {
            if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
                return Unauthorized();

            var user = await _context.Users.AsNoTracking()
                .Where(u => u.Id == id)
                .Select(u => new { u.Id, u.Name, u.Role })
                .FirstOrDefaultAsync();
            if (user == null) return Unauthorized();
            return Ok(user);
        }

        [HttpPost("logout")]
        public async Task<IActionResult> Logout()
        {
            await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return NoContent();
        }

        [Authorize]
        [HttpPost("change-password")]
        [Consumes("application/json")]
        public async Task<IActionResult> ChangePassword(ChangePasswordRequest req)
        {
            if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
                return Unauthorized();

            var currentPassword = req.CurrentPassword ?? "";
            var newPassword = (req.NewPassword ?? "").Trim();
            if (string.IsNullOrWhiteSpace(currentPassword) || string.IsNullOrWhiteSpace(newPassword))
                return BadRequest(new { message = "Заполните текущий и новый пароль." });
            if (newPassword.Length < 4)
                return BadRequest(new { message = "Новый пароль должен быть не короче 4 символов." });

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == id);
            if (user == null) return Unauthorized();

            var verify = _hasher.VerifyHashedPassword(user, user.PasswordHash, currentPassword);
            if (verify == PasswordVerificationResult.Failed)
                return BadRequest(new { message = "Неверный текущий пароль." });

            user.PasswordHash = _hasher.HashPassword(user, newPassword);
            await _context.SaveChangesAsync();
            return Ok(new { message = "Пароль обновлён." });
        }

        private async Task SignInUser(User user)
        {
            var identity = new ClaimsIdentity(new[]
            {
                new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new Claim(ClaimTypes.Name, user.Name),
                new Claim(ClaimTypes.Role, user.Role)
            }, CookieAuthenticationDefaults.AuthenticationScheme);

            await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme,
                new ClaimsPrincipal(identity));
        }
    }
}

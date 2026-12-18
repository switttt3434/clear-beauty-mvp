using System;
using System.Threading.Tasks;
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

            return Ok(new { user.Id, user.Name, user.Email, user.Phone, user.Role });
        }
    }
}

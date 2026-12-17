using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using ClearBeautyAPI.Data;
using ClearBeautyAPI.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClearBeautyAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class MastersController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IWebHostEnvironment _environment;

        private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
        {
            ".jpg", ".jpeg", ".png", ".webp"
        };

        public MastersController(AppDbContext context, IWebHostEnvironment environment)
        {
            _context = context;
            _environment = environment;
        }

        // GET: api/Masters
        [HttpGet]
        public async Task<ActionResult<IEnumerable<Master>>> GetMasters([FromQuery] string? search)
        {
            var query = _context.Masters
                .Include(m => m.Services)
                .AsNoTracking()
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                query = query.Where(m =>
                    (m.Name != null && m.Name.Contains(search)) ||
                    (m.Specialization != null && m.Specialization.Contains(search)) ||
                    (m.District != null && m.District.Contains(search)) ||
                    (m.Address != null && m.Address.Contains(search)));
            }

            return await query.ToListAsync();
        }

        // GET: api/Masters/5
        [HttpGet("{id}")]
        public async Task<ActionResult<Master>> GetMaster(int id)
        {
            var master = await _context.Masters
                .Include(m => m.Services)
                .AsNoTracking()
                .FirstOrDefaultAsync(m => m.Id == id);

            if (master == null)
                return NotFound();

            return master;
        }

        // POST: api/Masters/upload-photo
        [HttpPost("upload-photo")]
        public async Task<ActionResult<object>> UploadPhoto([FromForm] IFormFile? file)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new { message = "Файл изображения не выбран." });

            const long maxBytes = 5 * 1024 * 1024; // 5 МБ
            if (file.Length > maxBytes)
                return BadRequest(new { message = "Размер фото не должен превышать 5 МБ." });

            var ext = Path.GetExtension(file.FileName);
            if (string.IsNullOrWhiteSpace(ext) || !AllowedExtensions.Contains(ext))
                return BadRequest(new { message = "Допустимы только форматы JPG, JPEG, PNG или WEBP." });

            var webRoot = _environment.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
            var uploadFolder = Path.Combine(webRoot, "uploads", "masters");
            Directory.CreateDirectory(uploadFolder);

            var fileName = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
            var fullPath = Path.Combine(uploadFolder, fileName);

            await using (var stream = new FileStream(fullPath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            return Ok(new { photoUrl = $"/uploads/masters/{fileName}" });
        }

        // POST: api/Masters
        [HttpPost]
        public async Task<ActionResult<Master>> CreateMaster([FromBody] MasterUpsertDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.Name) || string.IsNullOrWhiteSpace(dto.Specialization))
                return BadRequest(new { message = "Укажите имя и специализацию мастера." });

            var formattedAddress = FormatStandardAddress(dto.Street, dto.House, dto.Address);

            var master = new Master
            {
                Name = dto.Name.Trim(),
                Specialization = dto.Specialization.Trim(),
                Phone = (dto.Phone ?? string.Empty).Trim(),
                District = (dto.District ?? string.Empty).Trim(),
                Address = formattedAddress,
                Description = (dto.Description ?? string.Empty).Trim(),
                PhotoUrl = (dto.PhotoUrl ?? string.Empty).Trim()
            };

            if (dto.InitialServicePrice.HasValue && dto.InitialServicePrice.Value > 0)
            {
                master.Services.Add(new Service
                {
                    Name = string.IsNullOrWhiteSpace(dto.InitialServiceName)
                        ? dto.Specialization.Trim()
                        : dto.InitialServiceName.Trim(),
                    Description = (dto.Description ?? string.Empty).Trim(),
                    Price = dto.InitialServicePrice.Value,
                    DurationMinutes = dto.InitialServiceDuration > 0 ? dto.InitialServiceDuration : 60
                });
            }

            _context.Masters.Add(master);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetMaster), new { id = master.Id }, master);
        }

        // PUT: api/Masters/5
        [HttpPut("{id}")]
        public async Task<ActionResult<Master>> UpdateMaster(int id, [FromBody] MasterUpsertDto dto)
        {
            var master = await _context.Masters
                .Include(m => m.Services)
                .FirstOrDefaultAsync(m => m.Id == id);

            if (master == null)
                return NotFound(new { message = "Мастер не найден." });

            if (!string.IsNullOrWhiteSpace(dto.Name))
                master.Name = dto.Name.Trim();

            if (!string.IsNullOrWhiteSpace(dto.Specialization))
                master.Specialization = dto.Specialization.Trim();

            if (dto.Phone != null)
                master.Phone = dto.Phone.Trim();

            if (dto.District != null)
                master.District = dto.District.Trim();

            // Обновляем адрес, если пришли улица/дом или готовый адрес
            if (dto.Street != null || dto.House != null || dto.Address != null)
            {
                master.Address = FormatStandardAddress(dto.Street, dto.House, dto.Address);
            }

            if (dto.Description != null)
                master.Description = dto.Description.Trim();

            if (dto.PhotoUrl != null)
                master.PhotoUrl = dto.PhotoUrl.Trim();

            await _context.SaveChangesAsync();

            return Ok(master);
        }

        private static string FormatStandardAddress(string? street, string? house, string? fallbackAddress)
        {
            var cleanStreet = CleanStreetName(street);
            var cleanHouse = CleanHouseNumber(house);

            if (!string.IsNullOrWhiteSpace(cleanStreet))
            {
                return string.IsNullOrWhiteSpace(cleanHouse)
                    ? $"Ул. {cleanStreet}"
                    : $"Ул. {cleanStreet}, д. {cleanHouse}";
            }

            if (string.IsNullOrWhiteSpace(fallbackAddress))
                return string.Empty;

            var normalized = Regex.Replace(
                fallbackAddress.Trim(),
                @"^(ул\.?|улица)\s+",
                string.Empty,
                RegexOptions.IgnoreCase);

            return string.IsNullOrWhiteSpace(normalized) ? string.Empty : $"Ул. {normalized}";
        }

        private static string CleanStreetName(string? street)
        {
            if (string.IsNullOrWhiteSpace(street))
                return string.Empty;

            return Regex.Replace(
                street.Trim(),
                @"^(ул\.?|улица)\s+",
                string.Empty,
                RegexOptions.IgnoreCase).Trim();
        }

        private static string CleanHouseNumber(string? house)
        {
            if (string.IsNullOrWhiteSpace(house))
                return string.Empty;

            return Regex.Replace(
                house.Trim(),
                @"^(д\.?|дом)\s*",
                string.Empty,
                RegexOptions.IgnoreCase).Trim();
        }

        public class MasterUpsertDto
        {
            public string Name { get; set; } = string.Empty;
            public string Specialization { get; set; } = string.Empty;
            public string? Phone { get; set; }
            public string? District { get; set; }
            public string? Street { get; set; }
            public string? House { get; set; }
            public string? Address { get; set; }
            public string? Description { get; set; }
            public string? PhotoUrl { get; set; }
            public string? InitialServiceName { get; set; }
            public int? InitialServicePrice { get; set; }
            public int InitialServiceDuration { get; set; } = 60;
        }
    }
}
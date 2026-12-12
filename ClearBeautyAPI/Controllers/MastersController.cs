using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ClearBeautyAPI.Data;
using ClearBeautyAPI.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClearBeautyAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class MastersController : ControllerBase
    {
        private readonly AppDbContext _context;

        public MastersController(AppDbContext context)
        {
            _context = context;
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
                    (m.District != null && m.District.Contains(search)));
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

        // POST: api/Masters
        [HttpPost]
        public async Task<ActionResult<Master>> CreateMaster([FromBody] MasterCreateDto dto)
        {
            var master = new Master
            {
                Name = dto.Name,
                Specialization = dto.Specialization,
                Phone = dto.Phone ?? string.Empty,
                District = dto.District ?? string.Empty,
                Address = dto.Address ?? string.Empty,
                Description = dto.Description ?? string.Empty
            };

            if (dto.InitialServicePrice.HasValue && dto.InitialServicePrice.Value > 0)
            {
                master.Services.Add(new Service
                {
                    Name = string.IsNullOrWhiteSpace(dto.InitialServiceName)
                        ? dto.Specialization
                        : dto.InitialServiceName,
                    Description = dto.Description ?? string.Empty,
                    Price = dto.InitialServicePrice.Value,
                    DurationMinutes = dto.InitialServiceDuration > 0 ? dto.InitialServiceDuration : 60
                });
            }

            _context.Masters.Add(master);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetMaster), new { id = master.Id }, master);
        }

        public class MasterCreateDto
        {
            public string Name { get; set; } = string.Empty;
            public string Specialization { get; set; } = string.Empty;
            public string? Phone { get; set; }
            public string? District { get; set; }
            public string? Address { get; set; }
            public string? Description { get; set; }
            public string? InitialServiceName { get; set; }
            public int? InitialServicePrice { get; set; }
            public int InitialServiceDuration { get; set; } = 60;
        }
    }
}
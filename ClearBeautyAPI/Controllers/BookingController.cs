using ClearBeautyAPI.Data;
using ClearBeautyAPI.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace ClearBeautyAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class BookingsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public BookingsController(AppDbContext context)
        {
            _context = context;
        }

        // POST: api/Bookings
        [HttpPost]
        public async Task<ActionResult<Booking>> CreateBooking(Booking booking)
        {
            if (booking == null)
                return BadRequest("Данные не получены");

            booking.Status = "new";
            // НЕ перезаписываем BookingDate — берём ту, что прислал клиент

if (booking.BookingDate.Kind == DateTimeKind.Unspecified)
    {
        booking.BookingDate = DateTime.SpecifyKind(booking.BookingDate, DateTimeKind.Utc);
    }
    
    var serviceExists = await _context.Services.AnyAsync(s => s.Id == booking.ServiceId);
if (!serviceExists)
    return BadRequest($"Услуга с ID {booking.ServiceId} не найдена.");

if (!booking.UserId.HasValue)
    return BadRequest("Не передан userId.");

var userIdInt = (int)booking.UserId.Value;
var userExists = await _context.Users.AnyAsync(u => u.Id == booking.UserId.Value);

if (!userExists)
    return BadRequest($"Пользователь с ID {userIdInt} не найден в таблице users.");

            _context.Bookings.Add(booking);
            await _context.SaveChangesAsync();

            // Возвращаем запись вместе с услугой и мастером
            var result = await _context.Bookings
                .Include(b => b.Service)
                    .ThenInclude(s => s.Master)
                .FirstAsync(b => b.Id == booking.Id);

            return CreatedAtAction(nameof(GetBooking), new { id = result.Id }, result);
        }

        // GET: api/Bookings/5
        [HttpGet("{id}")]
        public async Task<ActionResult<Booking>> GetBooking(int id)
        {
            var booking = await _context.Bookings
                .Include(b => b.Service)
                    .ThenInclude(s => s.Master)
                .FirstOrDefaultAsync(b => b.Id == id);

            if (booking == null)
                return NotFound();

            return booking;
        }

        [HttpPatch("{id:int}/cancel")]
public async Task<IActionResult> CancelBooking(int id)
{
    var booking = await _context.Bookings.FindAsync(id);
    if (booking == null)
        return NotFound(new { message = "Запись не найдена" });

    if (booking.Status == "cancelled")
        return Ok(booking);

    booking.Status = "cancelled";
    await _context.SaveChangesAsync();

    return Ok(booking);
}

        // GET: api/Bookings/user/1234567890
        [HttpGet("user/{userId}")]
        public async Task<ActionResult<IEnumerable<Booking>>> GetUserBookings(int userId)
        {
            var bookings = await _context.Bookings
                .Include(b => b.Service)
                    .ThenInclude(s => s.Master)
                .Where(b => b.UserId == userId && b.Status != "cancelled")
                .OrderBy(b => b.BookingDate)
                .ToListAsync();

            return bookings;
        }
    }
}
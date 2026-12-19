using ClearBeautyAPI.Data;
using ClearBeautyAPI.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Linq.Expressions;

namespace ClearBeautyAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class BookingsController : ControllerBase
    {
        private readonly AppDbContext _context;
        public BookingsController(AppDbContext context) => _context = context;

        private int CurrentUserId =>
            int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

        public record CreateBookingRequest(int ServiceId, int? UserId, string ClientName,
            string ClientPhone, DateTime BookingDate);
        public record CompleteBookingRequest(string? Comment);

        // Только необходимые сведения о визите, без вложенных аккаунтов и чужих данных.
        public record BookingView(int Id, int ServiceId, int? UserId, string ClientName,
            string ClientPhone, DateTime BookingDate, string Status, string? MasterComment,
            DateTime? CompletedAt, bool MasterRead, int? MasterId, string? MasterName,
            string? ServiceName, int? ServicePrice, string? SalonName);

        private static readonly Expression<Func<Booking, BookingView>> View = b =>
            new BookingView(b.Id, b.ServiceId, b.UserId, b.ClientName, b.ClientPhone,
                b.BookingDate, b.Status, b.MasterComment, b.CompletedAt, b.MasterRead,
                b.Service == null ? null : b.Service.MasterId,
                b.Service == null || b.Service.Master == null ? null : b.Service.Master.Name,
                b.Service == null ? null : b.Service.Name,
                b.Service == null ? null : b.Service.Price,
                b.Service == null || b.Service.Master == null ? null : b.Service.Master.District);

        // Владелец записи получает только свои визиты.
        private IQueryable<Booking> ClientBookings(int userId) =>
            _context.Bookings.Where(b => b.UserId == userId);

        // Мастер получает только записи на услуги своей карточки (masters.user_id).
        private IQueryable<Booking> MasterBookings(int userId) =>
            _context.Bookings.Where(b => _context.Services.Any(s => s.Id == b.ServiceId
                && _context.Masters.Any(m => m.Id == s.MasterId && m.UserId == userId)));

        private static IQueryable<Booking> Active(IQueryable<Booking> query) =>
            query.Where(b => b.Status != "cancelled" && b.Status != "completed");

                [HttpPost]
        public async Task<ActionResult<BookingView>> CreateBooking(CreateBookingRequest req)
        {
            var userId = CurrentUserId;
            if (userId <= 0) return Unauthorized();
            if (req.UserId.HasValue && req.UserId.Value != userId) return Forbid();
            if (!await _context.Users.AnyAsync(u => u.Id == userId)) return Unauthorized();

            var service = await _context.Services
                .AsNoTracking()
                .Where(s => s.Id == req.ServiceId)
                .Select(s => new { s.Id, s.MasterId })
                .FirstOrDefaultAsync();
            if (service == null)
                return BadRequest("Услуга не найдена.");

            if (string.IsNullOrWhiteSpace(req.ClientName) || string.IsNullOrWhiteSpace(req.ClientPhone)
                || req.BookingDate == default)
                return BadRequest("Укажите имя, телефон, дату и время.");

            var rawStart = req.BookingDate.Kind == DateTimeKind.Unspecified
                ? DateTime.SpecifyKind(req.BookingDate, DateTimeKind.Utc)
                : req.BookingDate.ToUniversalTime();

            // Приводим к минутам (без секунд/мс) и проверяем окно ±59 минут (услуга = 1 час).
            var slotStart = new DateTime(rawStart.Year, rawStart.Month, rawStart.Day,
                rawStart.Hour, rawStart.Minute, 0, DateTimeKind.Utc);
            var windowFrom = slotStart.AddMinutes(-59);
            var windowTo = slotStart.AddMinutes(59);

            var isBusy = await _context.Bookings
                .AnyAsync(b => b.Service != null
                    && b.Service.MasterId == service.MasterId
                    && b.Status != "cancelled"
                    && b.Status != "completed"
                    && b.BookingDate >= windowFrom
                    && b.BookingDate <= windowTo);

            if (isBusy)
                return Conflict(new { message = "На это время мастер уже занят. Выберите другое время." });

            var booking = new Booking
            {
                ServiceId = req.ServiceId,
                UserId = userId,
                ClientName = req.ClientName.Trim(),
                ClientPhone = req.ClientPhone.Trim(),
                BookingDate = slotStart,
                Status = "new",
                MasterRead = false
            };

            _context.Bookings.Add(booking);
            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                return Conflict(new { message = "Этот слот только что заняли. Выберите другое время." });
            }

            var result = await ClientBookings(userId).AsNoTracking()
                .Where(b => b.Id == booking.Id).Select(View).SingleAsync();
            return CreatedAtAction(nameof(GetBooking), new { id = result.Id }, result);
        }

                [HttpGet("busy-slots")]
        public async Task<ActionResult<List<DateTime>>> GetBusySlots(
            [FromQuery] int masterId, [FromQuery] string date)
        {
            if (masterId <= 0 || !DateTime.TryParse(date, out var parsedDate))
                return BadRequest(new { message = "Некорректные параметры masterId или date." });

            var dayStart = new DateTime(parsedDate.Year, parsedDate.Month, parsedDate.Day,
                0, 0, 0, DateTimeKind.Utc).AddDays(-1);
            var dayEnd = dayStart.AddDays(3);

            var busySlots = await _context.Bookings
                .AsNoTracking()
                .Where(b => b.Service != null
                    && b.Service.MasterId == masterId
                    && b.Status != "cancelled"
                    && b.Status != "completed"
                    && b.BookingDate >= dayStart
                    && b.BookingDate < dayEnd)
                .Select(b => b.BookingDate)
                .OrderBy(d => d)
                .ToListAsync();

            return Ok(busySlots);
        }


        [HttpGet("{id:int}")]
        public async Task<ActionResult<BookingView>> GetBooking(int id)
        {
            var userId = CurrentUserId;
            if (userId <= 0) return Unauthorized();
            var isMaster = User.IsInRole("master");
            var booking = await _context.Bookings.AsNoTracking()
                .Where(b => b.Id == id && (b.UserId == userId ||
                    (isMaster && b.Service != null && b.Service.Master != null
                        && b.Service.Master.UserId == userId)))
                .Select(View).FirstOrDefaultAsync();
            if (booking == null) return NotFound();
            return Ok(booking);
        }

        [HttpGet("user/{userId:int}")]
        public async Task<ActionResult<List<BookingView>>> GetUserBookings(int userId)
        {
            if (CurrentUserId <= 0) return Unauthorized();
            if (CurrentUserId != userId) return Forbid();
            // Отменённые остаются в истории, но не считаются активными.
            return await ClientBookings(userId).AsNoTracking()
                .OrderBy(b => b.BookingDate).Select(View).ToListAsync();
        }

        [Authorize(Roles = "master")]
        [HttpGet("master/{userId:int}")]
        public async Task<ActionResult<List<BookingView>>> GetMasterBookings(int userId)
        {
            if (CurrentUserId <= 0) return Unauthorized();
            if (CurrentUserId != userId) return Forbid();
            return await MasterBookings(userId).AsNoTracking()
                .OrderByDescending(b => b.BookingDate).Select(View).ToListAsync();
        }

        [Authorize(Roles = "master")]
        [HttpGet("master/{userId:int}/unread-count")]
        public async Task<IActionResult> GetUnreadCount(int userId)
        {
            if (CurrentUserId <= 0) return Unauthorized();
            if (CurrentUserId != userId) return Forbid();
            var count = await Active(MasterBookings(userId)).CountAsync(b => !b.MasterRead);
            return Ok(new { count });
        }

        [Authorize(Roles = "master")]
        [HttpPatch("{id:int}/read")]
        public async Task<IActionResult> MarkRead(int id)
        {
            if (CurrentUserId <= 0) return Unauthorized();
            var changed = await MasterBookings(CurrentUserId).Where(b => b.Id == id)
                .ExecuteUpdateAsync(s => s.SetProperty(b => b.MasterRead, true));
            return changed == 0 ? NotFound() : NoContent();
        }

        [Authorize(Roles = "master")]
        [HttpPatch("master/read-all")]
        public async Task<IActionResult> MarkAllRead()
        {
            if (CurrentUserId <= 0) return Unauthorized();
            await Active(MasterBookings(CurrentUserId)).Where(b => !b.MasterRead)
                .ExecuteUpdateAsync(s => s.SetProperty(b => b.MasterRead, true));
            return NoContent();
        }

        [Authorize(Roles = "master")]
        [HttpPatch("{id:int}/complete")]
        [Consumes("application/json")]
        public async Task<IActionResult> CompleteBooking(int id, CompleteBookingRequest req)
        {
            if (CurrentUserId <= 0) return Unauthorized();
            var comment = (req.Comment ?? "").Trim();
            if (comment.Length > 2000)
                return BadRequest(new { message = "Комментарий должен быть не длиннее 2000 символов." });

            var owned = MasterBookings(CurrentUserId).Where(b => b.Id == id);
            var now = DateTime.UtcNow;
            // Одним запросом сохраняем статус, время и комментарий. Отменённый
            // или уже завершённый визит нельзя завершить повторно.
            var changed = await Active(owned).ExecuteUpdateAsync(s => s
                .SetProperty(b => b.Status, "completed")
                .SetProperty(b => b.MasterComment, comment.Length == 0 ? null : comment)
                .SetProperty(b => b.CompletedAt, (DateTime?)now)
                .SetProperty(b => b.MasterRead, true));
            if (changed == 0)
            {
                if (!await owned.AnyAsync()) return NotFound();
                return Conflict(new { message = "Запись уже завершена или отменена. Обновите список." });
            }

            return Ok(await owned.AsNoTracking().Select(View).SingleAsync());
        }

        [HttpPatch("{id:int}/cancel")]
        public async Task<IActionResult> CancelBooking(int id)
        {
            if (CurrentUserId <= 0) return Unauthorized();
            var owned = ClientBookings(CurrentUserId).Where(b => b.Id == id);
            // Проверка статуса в UPDATE не позволит отменить завершённый визит,
            // даже если мастер и клиент нажмут кнопки одновременно.
            var changed = await Active(owned).ExecuteUpdateAsync(s =>
                s.SetProperty(b => b.Status, "cancelled"));
            var booking = await owned.AsNoTracking().Select(View).FirstOrDefaultAsync();
            if (booking == null) return NotFound();
            if (changed == 0 && booking.Status != "cancelled")
                return Conflict(new { message = "Завершённый визит нельзя отменить." });
            return Ok(booking);
        }
    }
}

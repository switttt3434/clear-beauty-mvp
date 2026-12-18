using System.Security.Claims;
using ClearBeautyAPI.Data;
using ClearBeautyAPI.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClearBeautyAPI.Controllers
{
    [Route("api/reviews")]
    [ApiController]
    public class ReviewsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ReviewsController(AppDbContext context)
        {
            _context = context;
        }

        public record ReviewRequest(int Rating, string? Text, int? ExpectedUserId);

        // Публичная сводка для карточек мастеров и фильтра по рейтингу.
        [HttpGet("summary")]
        public async Task<IActionResult> GetSummary()
        {
            var data = await _context.MasterReviews.AsNoTracking()
                .GroupBy(r => new { r.MasterId, r.MasterUserId })
                .Select(g => new
                {
                    g.Key.MasterId,
                    g.Key.MasterUserId,
                    Rating = g.Average(r => (double)r.Rating),
                    ReviewsCount = g.Count()
                }).ToListAsync();

            return Ok(data.Select(x => new
            {
                MasterId = x.MasterId.HasValue
                    ? x.MasterId.Value.ToString()
                    : $"local-{x.MasterUserId}",
                x.Rating,
                x.ReviewsCount
            }));
        }

        // Читать отзывы могут и гости.
        [HttpGet("{masterKey}")]
        public async Task<IActionResult> GetReviews(string masterKey)
        {
            var target = await FindMaster(masterKey);
            if (target == null) return NotFound("Мастер не найден.");
            var (masterId, masterUserId) = target.Value;

            var reviews = await (from review in _context.MasterReviews.AsNoTracking()
                                 join author in _context.Users.AsNoTracking()
                                     on review.AuthorId equals author.Id
                                 where review.MasterId == masterId &&
                                       review.MasterUserId == masterUserId
                                 orderby review.CreatedAt descending, review.Id descending
                                 select new
                                 {
                                     review.Id,
                                     ClientName = author.Name,
                                     review.Rating,
                                     review.Text,
                                     review.CreatedAt
                                 }).ToListAsync();
            return Ok(reviews);
        }

        // Автор определяется по защищённой сессии, а не по данным из браузера.
        [Authorize]
        [HttpPost("{masterKey}")]
        [Consumes("application/json")]
        public async Task<IActionResult> AddReview(string masterKey, ReviewRequest request)
        {
            if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var authorId))
                return Unauthorized();

            // Если аккаунт сменился в другой вкладке, не публикуем от имени другого человека.
            if (request.ExpectedUserId.HasValue && request.ExpectedUserId.Value != authorId)
                return Conflict(new { message = "Аккаунт изменился. Обновите страницу и войдите снова." });

            var author = await _context.Users.AsNoTracking()
                .Where(u => u.Id == authorId)
                .Select(u => new { u.Id, u.Name })
                .FirstOrDefaultAsync();
            if (author == null) return Unauthorized();

            var text = (request.Text ?? "").Trim();
            if (request.Rating < 1 || request.Rating > 5)
                return BadRequest(new { message = "Выберите оценку от 1 до 5." });
            if (text.Length == 0 || text.Length > 1000)
                return BadRequest(new { message = "Напишите отзыв длиной от 1 до 1000 символов." });

            var target = await FindMaster(masterKey);
            if (target == null) return NotFound(new { message = "Мастер не найден." });
            var (masterId, masterUserId) = target.Value;

            if (masterUserId.HasValue && authorId == masterUserId.Value)
                return BadRequest(new { message = "Нельзя оставить отзыв самому себе." });

            if (masterId.HasValue)
            {
                var hasBooking = await _context.Bookings.AsNoTracking()
                    .Where(b => b.UserId == authorId && b.Status != "cancelled")
                    .Join(_context.Services, b => b.ServiceId, s => s.Id, (b, s) => s.MasterId)
                    .AnyAsync(mid => mid == masterId.Value);
                if (!hasBooking)
                    return StatusCode(StatusCodes.Status403Forbidden,
                        new { message = "Отзыв можно оставить после записи к этому мастеру." });
            }
            else
            {
                return StatusCode(StatusCodes.Status403Forbidden,
                    new { message = "Отзыв можно оставить после записи к этому мастеру." });
            }

            var review = new MasterReview
            {
                MasterId = masterId,
                MasterUserId = masterUserId,
                AuthorId = author.Id,
                Rating = request.Rating,
                Text = text,
                CreatedAt = DateTime.UtcNow
            };

            _context.MasterReviews.Add(review);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                review.Id,
                ClientName = author.Name,
                review.Rating,
                review.Text,
                review.CreatedAt
            });
        }

        private async Task<(int? MasterId, int? MasterUserId)?> FindMaster(string key)
        {
            if (key.StartsWith("local-", StringComparison.Ordinal))
            {
                if (int.TryParse(key[6..], out var userId) && userId > 0 &&
                    await _context.Users.AnyAsync(u => u.Id == userId && u.Role == "master"))
                    return (null, userId);
            }
            else if (int.TryParse(key, out var masterId) && masterId > 0 &&
                     await _context.Masters.AnyAsync(m => m.Id == masterId))
            {
                return (masterId, null);
            }
            return null;
        }
    }
}

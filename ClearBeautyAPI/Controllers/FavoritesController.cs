using System.Globalization;
using System.Security.Claims;
using ClearBeautyAPI.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ClearBeautyAPI.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/favorites")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public class FavoritesController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly FavoriteDbContext _favorites;

        public FavoritesController(AppDbContext context, FavoriteDbContext favorites)
        {
            _context = context;
            _favorites = favorites;
        }

        // Идентификатор берётся только из проверенной серверной сессии.
        // Заголовок браузера лишь защищает от случайной смены аккаунта в другой вкладке.
        private async Task<int?> GetAccountId()
        {
            if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var accountId) ||
                accountId <= 0)
                return null;

            if (Request.Headers.TryGetValue("X-Expected-User-Id", out var expected) &&
                (!int.TryParse(expected.ToString(), out var expectedId) || expectedId != accountId))
                return null;

            return await _context.Users.AnyAsync(u => u.Id == accountId) ? accountId : null;
        }

        [HttpGet]
        public async Task<IActionResult> GetFavorites()
        {
            var userId = await GetAccountId();
            if (userId == null) return Unauthorized();

            var ids = await _favorites.MasterFavorites.AsNoTracking()
                .Where(f => f.UserId == userId.Value)
                .OrderBy(f => f.MasterKey)
                .Select(f => f.MasterKey)
                .ToListAsync();
            return Ok(ids);
        }

        [HttpPut("{masterKey}")]
        public async Task<IActionResult> AddFavorite(string masterKey)
        {
            var userId = await GetAccountId();
            if (userId == null) return Unauthorized();

            if (!TryNormalize(masterKey, out var key, out var id, out var local))
                return BadRequest(new { message = "Некорректный мастер." });

            var exists = local
                ? await _context.Users.AnyAsync(u => u.Id == id && u.Role == "master")
                : await _context.Masters.AnyAsync(m => m.Id == id);
            if (!exists)
                return NotFound(new { message = "Мастер не найден." });

            // Без дублирования даже при повторном запросе; SQL параметризован.
            await _favorites.Database.ExecuteSqlInterpolatedAsync(
                $"INSERT INTO master_favorites (user_id, master_key) VALUES ({userId.Value}, {key}) ON CONFLICT (user_id, master_key) DO NOTHING");
            return NoContent();
        }

        [HttpDelete("{masterKey}")]
        public async Task<IActionResult> RemoveFavorite(string masterKey)
        {
            var userId = await GetAccountId();
            if (userId == null) return Unauthorized();

            if (!TryNormalize(masterKey, out var key, out _, out _))
                return BadRequest(new { message = "Некорректный мастер." });

            // Удаляется только запись текущего пользователя.
            await _favorites.MasterFavorites
                .Where(f => f.UserId == userId.Value && f.MasterKey == key)
                .ExecuteDeleteAsync();
            return NoContent();
        }

        private static bool TryNormalize(string value, out string key, out int id, out bool local)
        {
            local = value.StartsWith("local-", StringComparison.Ordinal);
            var rawId = local ? value[6..] : value;
            if (!int.TryParse(rawId, NumberStyles.None, CultureInfo.InvariantCulture, out id) || id <= 0)
            {
                key = "";
                return false;
            }
            key = (local ? "local-" : "") + id.ToString(CultureInfo.InvariantCulture);
            return true;
        }
    }
}

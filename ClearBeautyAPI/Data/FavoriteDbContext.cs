using ClearBeautyAPI.Models;
using Microsoft.EntityFrameworkCore;

namespace ClearBeautyAPI.Data
{
    public class FavoriteDbContext : DbContext
    {
        public FavoriteDbContext(DbContextOptions<FavoriteDbContext> options) : base(options) { }

        public DbSet<MasterFavorite> MasterFavorites { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<MasterFavorite>().HasKey(f => new { f.UserId, f.MasterKey });
            modelBuilder.Entity<MasterFavorite>().ToTable("master_favorites", table =>
            {
                table.HasCheckConstraint("ck_favorite_user", "user_id > 0");
                table.HasCheckConstraint("ck_favorite_key", "length(master_key) BETWEEN 1 AND 64");
            });
        }
    }
}

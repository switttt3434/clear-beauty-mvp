using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ClearBeautyAPI.Models
{
    [Table("master_reviews")]
    public class MasterReview
    {
        [Column("id")]
        public int Id { get; set; }

        [Column("master_id")]
        public int? MasterId { get; set; }

        // Для мастеров из личных кабинетов (local-ID).
        [Column("master_user_id")]
        public int? MasterUserId { get; set; }

        [Column("author_id")]
        public int AuthorId { get; set; }

        [Column("rating")]
        public int Rating { get; set; }

        [Column("text")]
        [MaxLength(1000)]
        public string Text { get; set; } = string.Empty;

        [Column("created_at")]
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}

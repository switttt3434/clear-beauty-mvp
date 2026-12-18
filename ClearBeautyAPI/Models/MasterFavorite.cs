using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ClearBeautyAPI.Models
{
    [Table("master_favorites")]
    public class MasterFavorite
    {
        [Column("user_id")]
        public int UserId { get; set; }

        // Обычные мастера: "123"; локальный профиль: "local-123".
        [Column("master_key")]
        [MaxLength(64)]
        public string MasterKey { get; set; } = string.Empty;
    }
}

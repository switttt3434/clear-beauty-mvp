using System.Collections.Generic;
using System.ComponentModel.DataAnnotations.Schema;

namespace ClearBeautyAPI.Models
{
    [Table("masters")]
    public class Master
    {
        [Column("id")]
        public int Id { get; set; }

        [Column("name")]
        public string Name { get; set; } = string.Empty;

        [Column("specialization")]
        public string Specialization { get; set; } = string.Empty;

        [Column("phone")]
        public string? Phone { get; set; } = string.Empty;

        [Column("district")]
        public string? District { get; set; } = string.Empty;

        [Column("address")]
        public string? Address { get; set; } = string.Empty;

        [Column("description")]
        public string? Description { get; set; } = string.Empty;

        [Column("photo_url")]
        public string? PhotoUrl { get; set; } = string.Empty;

        [Column("user_id")]
        public int? UserId { get; set; }

        public User? User { get; set; }
        public List<Service> Services { get; set; } = new List<Service>();
    }
}
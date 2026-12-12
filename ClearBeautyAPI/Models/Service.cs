using System.Collections.Generic;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace ClearBeautyAPI.Models
{
    [Table("services")]
    public class Service
    {
        [Column("id")]
        public int Id { get; set; }

        [Column("master_id")]
        public int MasterId { get; set; }

        [Column("name")]
        public string Name { get; set; } = string.Empty;

        [Column("description")]
        public string? Description { get; set; } = string.Empty;

        [Column("price")]
        public int Price { get; set; }

        [Column("duration_minutes")]
        public int DurationMinutes { get; set; }

        [JsonIgnore]
        public Master? Master { get; set; }

        [JsonIgnore]
        public List<Booking> Bookings { get; set; } = new List<Booking>();
    }
}
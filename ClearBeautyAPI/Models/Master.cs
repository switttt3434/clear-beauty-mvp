using System.Collections.Generic;

namespace ClearBeautyAPI.Models
{
    public class Master
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public string Specialization { get; set; } = string.Empty;
        public string? Phone { get; set; } = string.Empty;
        public string? District { get; set; } = string.Empty;
        public string? Address { get; set; } = string.Empty;
        public string? Description { get; set; } = string.Empty;

        // Навигационное свойство: у мастера много услуг
        public List<Service> Services { get; set; } = new List<Service>();
    }
}
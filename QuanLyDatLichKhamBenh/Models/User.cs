
using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace QuanLyDatLichKhamBenh.Models
{
    public class User
    {
        [Key]
        public int UserId { get; set; }

        [Required]
        [StringLength(100)]
        public string FullName { get; set; } = "";

        [Required]
        [StringLength(15)]
        public string PhoneNumber { get; set; } = "";

        [Required]
        [StringLength(100)]
        public string Email { get; set; } = "";

        [Required]
        [StringLength(255)]
        public string PasswordHash { get; set; } = "";

        [StringLength(20)]
        public string Role { get; set; } = "Patient";

        public DateTime CreatedAt { get; set; }
    }
}

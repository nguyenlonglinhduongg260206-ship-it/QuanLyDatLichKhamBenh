
using System.ComponentModel.DataAnnotations;

namespace QuanLyDatLichKhamBenh.Models
{
    public class Appointment
    {
        public int Id { get; set; }

        [Required]
        public string PatientName { get; set; } = string.Empty;

        [Required]
        public string Phone { get; set; } = string.Empty;

        public int DoctorId { get; set; }

        public DateTime AppointmentDate { get; set; }

        public string AppointmentTime { get; set; } = string.Empty;

        public string Reason { get; set; } = string.Empty;

        public string Status { get; set; } = "Chờ xác nhận";

        public DateTime CreatedAt { get; set; } = DateTime.Now;
    }
}

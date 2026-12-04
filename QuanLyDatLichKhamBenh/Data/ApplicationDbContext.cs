
using Microsoft.EntityFrameworkCore;
using QuanLyDatLichKhamBenh.Models;

namespace QuanLyDatLichKhamBenh.Data
{
    public class ApplicationDbContext : DbContext
    {
        public ApplicationDbContext(
            DbContextOptions<ApplicationDbContext> options)
            : base(options)
        {
        }

        public DbSet<User> Users { get; set; }
    }
}

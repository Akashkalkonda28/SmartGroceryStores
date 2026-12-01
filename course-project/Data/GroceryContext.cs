using Microsoft.EntityFrameworkCore;
using SmartGrocery.Models;

namespace SmartGrocery.Data;

public sealed class GroceryContext(DbContextOptions<GroceryContext> options) : DbContext(options)
{
    public DbSet<Product> Products => Set<Product>();
    public DbSet<GroceryOrder> Orders => Set<GroceryOrder>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<OrderItem>().HasKey(item => item.Key);
        modelBuilder.Entity<OrderItem>().HasOne<Product>().WithMany()
            .HasForeignKey(item => item.ProductId).OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<GroceryOrder>().HasMany(order => order.Items).WithOne()
            .HasForeignKey(item => item.GroceryOrderId);
        modelBuilder.Entity<Product>().ToTable(table =>
            table.HasCheckConstraint("CK_Product_Stock", "Stock >= 0 AND Stock <= 999"));
    }
}

using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartGrocery.Data;
using SmartGrocery.Models;

namespace SmartGrocery.Controllers;

[ApiController]
[Route("api/store")]
public sealed class StoreApiController(GroceryContext db) : ControllerBase
{
    private const int MaxStock = 999;

    [HttpGet]
    public async Task<ActionResult<StoreSnapshot>> Get(CancellationToken cancellationToken) =>
        await SnapshotAsync(null, cancellationToken);

    [HttpPost("checkout")]
    public async Task<ActionResult<StoreSnapshot>> Checkout(CheckoutRequest request, CancellationToken cancellationToken)
    {
        var lines = request.Lines;
        if (lines is not { Count: > 0 and <= 100 }
            || lines.Any(line => line is null || line.Id <= 0 || line.Quantity is < 1 or > MaxStock)
            || lines.Select(line => line.Id).Distinct().Count() != lines.Count)
        {
            return BadRequest(new { message = "Provide one valid quantity for each item in your basket." });
        }

        // A SQLite write transaction keeps stock deductions and the order together.
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var productIds = lines.Select(line => line.Id).ToArray();
        var products = await db.Products.Where(product => productIds.Contains(product.Id))
            .ToDictionaryAsync(product => product.Id, cancellationToken);
        if (lines.Any(line => !products.TryGetValue(line.Id, out var product) || product.Stock < line.Quantity))
        {
            return Conflict(new { message = "Stock changed. Review your basket and try again." });
        }

        var order = new GroceryOrder
        {
            Id = Guid.NewGuid().ToString("N")[..12].ToUpperInvariant(),
            CreatedAt = DateTime.UtcNow
        };
        foreach (var line in lines)
        {
            var product = products[line.Id];
            product.Stock -= line.Quantity;
            order.Items.Add(new OrderItem
            {
                ProductId = product.Id,
                Name = product.Name,
                Price = product.Price,
                Quantity = line.Quantity
            });
            order.Total += product.Price * line.Quantity;
        }

        db.Orders.Add(order);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return await SnapshotAsync(order.Id, cancellationToken);
    }

    [HttpPost("stock")]
    public async Task<ActionResult<StoreSnapshot>> Stock(StockRequest request, CancellationToken cancellationToken)
    {
        if (request.Delta is not (-1 or 1))
        {
            return BadRequest(new { message = "Stock adjustments must be one unit at a time." });
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var product = await db.Products.FindAsync([request.Id], cancellationToken);
        if (product is null) return NotFound(new { message = "Product not found." });

        product.Stock = Math.Clamp(product.Stock + request.Delta, 0, MaxStock);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return await SnapshotAsync(null, cancellationToken);
    }

    private async Task<StoreSnapshot> SnapshotAsync(string? placedOrderId, CancellationToken cancellationToken)
    {
        var products = await db.Products.AsNoTracking().OrderBy(product => product.Id).ToListAsync(cancellationToken);
        var orders = await db.Orders.AsNoTracking().Include(order => order.Items)
            .OrderByDescending(order => order.CreatedAt).ToListAsync(cancellationToken);
        var snapshots = orders.Select(order => new OrderSnapshot(order.Id,
            DateTime.SpecifyKind(order.CreatedAt, DateTimeKind.Utc), order.Total,
            order.Items.OrderBy(item => item.Key)
                .Select(item => new OrderLineSnapshot(item.ProductId, item.Name, item.Price, item.Quantity)).ToList())).ToList();
        return new StoreSnapshot(products, snapshots, placedOrderId);
    }
}

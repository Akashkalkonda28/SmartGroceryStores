namespace SmartGrocery.Models;

public sealed class Product
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Category { get; set; } = "";
    public string Unit { get; set; } = "";
    public int Price { get; set; }
    public int OldPrice { get; set; }
    public int Stock { get; set; }
    public int Art { get; set; }
    public int Pair { get; set; }
}

public sealed class GroceryOrder
{
    public string Id { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public int Total { get; set; }
    public List<OrderItem> Items { get; set; } = [];
}

public sealed class OrderItem
{
    public int Key { get; set; }
    public string GroceryOrderId { get; set; } = "";
    public int ProductId { get; set; }
    public string Name { get; set; } = "";
    public int Price { get; set; }
    public int Quantity { get; set; }
}

public sealed record StorefrontTemplate(string Html);
public sealed record CartLine(int Id, int Quantity);
public sealed record CheckoutRequest(List<CartLine>? Lines);
public sealed record StockRequest(int Id, int Delta);
public sealed record OrderSnapshot(string Id, DateTime CreatedAt, int Total, List<OrderLineSnapshot> Items);
public sealed record OrderLineSnapshot(int Id, string Name, int Price, int Quantity);
public sealed record StoreSnapshot(List<Product> Products, List<OrderSnapshot> Orders, string? PlacedOrderId);

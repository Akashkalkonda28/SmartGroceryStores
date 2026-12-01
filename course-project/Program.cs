using System.Text.Json;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using SmartGrocery.Data;
using SmartGrocery.Models;

var builder = WebApplication.CreateBuilder(args);
var contentRoot = builder.Environment.ContentRootPath;
var storefrontPath = Path.Combine(contentRoot, "Storefront");
if (!Directory.Exists(storefrontPath))
{
    storefrontPath = Path.GetFullPath(Path.Combine(contentRoot, "..", "dist"));
}

var dataPath = Path.Combine(contentRoot, "App_Data");
Directory.CreateDirectory(dataPath);
var connectionString = new SqliteConnectionStringBuilder
{
    DataSource = Path.Combine(dataPath, "grocery.db")
}.ToString();

builder.Services.AddControllersWithViews();
builder.Services.AddDbContext<GroceryContext>(options => options.UseSqlite(connectionString));
var template = await File.ReadAllTextAsync(Path.Combine(storefrontPath, "index.html"));
builder.Services.AddSingleton(new StorefrontTemplate(template.Replace("data-store-api=\"\"", "data-store-api=\"/api/store\"")));

var app = builder.Build();
await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<GroceryContext>();
    await db.Database.EnsureCreatedAsync();
    if (!await db.Products.AnyAsync())
    {
        var json = await File.ReadAllTextAsync(Path.Combine(storefrontPath, "assets", "catalog.json"));
        var products = JsonSerializer.Deserialize<List<Product>>(json, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        db.Products.AddRange(products ?? throw new InvalidOperationException("The starter catalog is missing."));
        await db.SaveChangesAsync();
    }
}

app.UseStaticFiles(new StaticFileOptions
{
    RequestPath = "/assets",
    FileProvider = new PhysicalFileProvider(Path.Combine(storefrontPath, "assets"))
});
app.MapControllers();
await app.RunAsync();

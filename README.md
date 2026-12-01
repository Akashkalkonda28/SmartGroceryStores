# Smart Grocery Store

Smart Grocery Store is a B.Tech mini project for AITE04 Programming with Objects. It demonstrates product browsing, a shopping basket, rule-based product suggestions, pickup checkout, order history, and stock control.

## Run the C# course project

Install the .NET 8 SDK. For Visual Studio, select the **ASP.NET and web development** workload and open `course-project/SmartGrocery.csproj`. Keep the `dist` folder beside `course-project`, because the two versions share the same storefront files.

From the extracted `SmartGroceryStore` folder, run:

```bash
dotnet run --project course-project/SmartGrocery.csproj --no-launch-profile -- --urls http://localhost:5080
```

Open `http://localhost:5080`. The first build restores Entity Framework Core and its SQLite provider. The first run creates `course-project/App_Data/grocery.db` and loads 12 sample products. Prices are sample amounts in Indian rupees. The site is a local teaching demo with a shared inventory page and sample pickup orders.

## Demonstrate the project

1. Open **Shop**, search for `bananas`, and add one pack. Open **Basket** to see a suggestion for milk.
2. Place the order and open **Orders**. The receipt shows the items and the total calculated by the server.
3. Open **Inventory** and check that the banana stock dropped by one. Use the `+` button to restock.
4. Filter **Low stock only** to see products with five units or fewer, including products that have sold out.

## How it works

- `StoreController` serves the MVC storefront view. The HTML, styles, scripts, and imagery are shared with the browser demo in `dist/`.
- `StoreApiController` exposes the catalog, checkout, and stock actions. It validates basket quantities, checks current stock, and calculates prices from the database. The checkout transaction writes the order and deducts stock together.
- Entity Framework Core stores products, orders, and order lines in SQLite. Each order line records the purchased price and product name at checkout.
- `assets/catalog.json` holds the initial catalog. The `pair` field points to a product that complements the selected grocery. A suggestion appears only if the paired product is in stock and absent from the basket.
- The hosted demo stores its products, basket, and order history in the current browser. In the C# version, orders and inventory are stored in SQLite and the basket is kept in the browser until checkout.

using Microsoft.AspNetCore.Mvc;
using SmartGrocery.Models;

namespace SmartGrocery.Controllers;

public sealed class StoreController(StorefrontTemplate template) : Controller
{
    [HttpGet("/")]
    public IActionResult Index() => View(template);
}

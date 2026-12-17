using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using SpareShare3d.Api.Domain;

namespace SpareShare3d.Api.Data;

public static class DatabaseInitializer
{
    private static readonly (string Name, string Slug, string Description)[] Categories =
    [
        ("Cars & Vehicles", "cars-vehicles", "Vehicles, accessories, and scale models."),
        ("Home & Appliances", "home-appliances", "Household objects, vacuum cleaners, and fixtures."),
        ("Toys & Games", "toys-games", "Toys, puzzles, miniatures, and tabletop pieces."),
        ("Repair Parts", "repair-parts", "Replacement parts and practical repairs."),
        ("Tools & Workshop", "tools-workshop", "Jigs, organizers, and workshop tools."),
        ("Art & Decor", "art-decor", "Sculptures, ornaments, and decorative objects."),
        ("Electronics", "electronics", "Cases, mounts, and electronics accessories."),
        ("Other", "other", "Models that do not fit another category.")
    ];

    public static async Task InitializeAsync(IServiceProvider services, IConfiguration configuration)
    {
        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await db.Database.MigrateAsync();

        if (!await db.Categories.AnyAsync())
        {
            for (var index = 0; index < Categories.Length; index++)
            {
                var (name, slug, description) = Categories[index];
                db.Categories.Add(new Category { Name = name, Slug = slug, Description = description, SortOrder = index + 1 });
            }
            await db.SaveChangesAsync();
        }

        var adminEmail = configuration["Seed:AdminEmail"];
        var adminPassword = configuration["Seed:AdminPassword"];
        if (!string.IsNullOrWhiteSpace(adminEmail) && !string.IsNullOrWhiteSpace(adminPassword))
        {
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
            if (await userManager.FindByEmailAsync(adminEmail) is null)
            {
                var admin = new AppUser { UserName = adminEmail, Email = adminEmail, Name = "Administrator", IsAdmin = true, EmailConfirmed = true, LockoutEnabled = true };
                var result = await userManager.CreateAsync(admin, adminPassword);
                if (!result.Succeeded)
                {
                    throw new InvalidOperationException($"Could not create the configured initial administrator: {string.Join("; ", result.Errors.Select(error => error.Description))}");
                }
            }
        }
    }
}

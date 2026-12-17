using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Spareshare3d.Api.Domain;

namespace Spareshare3d.Api.Data;

public sealed class ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
    : IdentityDbContext<AppUser, IdentityRole<int>, int>(options)
{
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Model> Models => Set<Model>();
    public DbSet<ModelPart> ModelParts => Set<ModelPart>();
    public DbSet<Ranking> Rankings => Set<Ranking>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<AppUser>(entity =>
        {
            entity.Property(user => user.Name).HasMaxLength(80).IsRequired();
            entity.Property(user => user.IsAdmin).HasDefaultValue(false);
        });

        builder.Entity<Category>(entity =>
        {
            entity.Property(category => category.Name).HasMaxLength(120).IsRequired();
            entity.Property(category => category.Slug).HasMaxLength(140).IsRequired();
            entity.HasIndex(category => category.Slug).IsUnique();
            entity.Property(category => category.SortOrder).HasDefaultValue(0);
        });

        builder.Entity<Model>(entity =>
        {
            entity.Property(model => model.Title).HasMaxLength(160).IsRequired();
            entity.Property(model => model.Description).HasMaxLength(5000).IsRequired();
            entity.Property(model => model.Status).HasMaxLength(20).IsRequired();
            entity.Property(model => model.FileType).HasMaxLength(8);
            entity.HasIndex(model => new { model.Status, model.CreatedAt });
            entity.HasIndex(model => new { model.CategoryId, model.Status });
            entity.HasOne(model => model.User).WithMany(user => user.Models).HasForeignKey(model => model.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(model => model.Category).WithMany(category => category.Models).HasForeignKey(model => model.CategoryId).OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<ModelPart>(entity =>
        {
            entity.Property(part => part.Name).HasMaxLength(160).IsRequired();
            entity.Property(part => part.FilePath).HasMaxLength(500).IsRequired();
            entity.Property(part => part.FileType).HasMaxLength(8).IsRequired();
            entity.HasIndex(part => new { part.ModelId, part.SortOrder });
            entity.HasOne(part => part.Model).WithMany(model => model.Parts).HasForeignKey(part => part.ModelId).OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<Ranking>(entity =>
        {
            entity.HasIndex(ranking => new { ranking.ModelId, ranking.UserId }).IsUnique();
            entity.HasOne(ranking => ranking.Model).WithMany(model => model.Rankings).HasForeignKey(ranking => ranking.ModelId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(ranking => ranking.User).WithMany(user => user.Rankings).HasForeignKey(ranking => ranking.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}

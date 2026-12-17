using Microsoft.AspNetCore.Identity;

namespace SpareShare3d.Api.Domain;

public sealed class AppUser : IdentityUser<int>
{
    public string Name { get; set; } = string.Empty;
    public bool IsAdmin { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public ICollection<Model> Models { get; } = [];
    public ICollection<Ranking> Rankings { get; } = [];
}

public sealed class Category
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int SortOrder { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public ICollection<Model> Models { get; } = [];
}

public sealed class Model
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public int CategoryId { get; set; }
    public Category Category { get; set; } = null!;
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Status { get; set; } = "draft";
    public string? PreviewPath { get; set; }
    public string? FileType { get; set; }
    public long? FileSize { get; set; }
    public int DownloadCount { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
    public ICollection<ModelPart> Parts { get; } = [];
    public ICollection<Ranking> Rankings { get; } = [];
}

public sealed class ModelPart
{
    public int Id { get; set; }
    public int ModelId { get; set; }
    public Model Model { get; set; } = null!;
    public string Name { get; set; } = string.Empty;
    public string FilePath { get; set; } = string.Empty;
    public string FileType { get; set; } = "stl";
    public long FileSize { get; set; }
    public string? PreviewPath { get; set; }
    public int SortOrder { get; set; }
    public int DownloadCount { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class Ranking
{
    public int Id { get; set; }
    public int ModelId { get; set; }
    public Model Model { get; set; } = null!;
    public int UserId { get; set; }
    public AppUser User { get; set; } = null!;
    public int Rating { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

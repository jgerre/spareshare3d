using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.WebUtilities;
using SpareShare3d.Api.Data;
using SpareShare3d.Api.Contracts;
using SpareShare3d.Api.Domain;


namespace SpareShare3d.Api.Services;

public sealed class CatalogService(ApplicationDbContext db, SignedUrlService signedUrls)
{
    public IQueryable<Model> Models => db.Models
        .Include(model => model.Category)
        .Include(model => model.User)
        .Include(model => model.Parts.OrderBy(part => part.SortOrder).ThenBy(part => part.Id))
        .Include(model => model.Rankings);

    public async Task<ApiModel?> FindModelAsync(int id, CancellationToken cancellationToken) =>
        await Models.AsNoTracking().FirstOrDefaultAsync(model => model.Id == id, cancellationToken) is { } model
            ? Map(model)
            : null;

    public ApiModel Map(Model model)
    {
        var parts = model.Parts.OrderBy(part => part.SortOrder).ThenBy(part => part.Id).ToArray();
        var firstPart = parts.FirstOrDefault();
        var fileType = model.FileType ?? firstPart?.FileType;
        var fileSize = model.FileSize ?? (parts.Length == 0 ? null : parts.Sum(part => part.FileSize));
        var previewPath = model.PreviewPath ?? firstPart?.PreviewPath;

        return new ApiModel(
            model.Id,
            model.Title,
            model.Description,
            model.Status,
            fileType,
            fileSize,
            model.DownloadCount,
            model.Rankings.Count == 0 ? null : Math.Round(model.Rankings.Average(ranking => ranking.Rating), 2),
            model.Rankings.Count,
            previewPath is null ? null : signedUrls.FileUrl(previewPath),
            firstPart is null ? null : signedUrls.FileUrl(firstPart.FilePath),
            parts.Length == 0 ? null : signedUrls.DownloadModelUrl(model.Id),
            parts.Length,
            parts.Select(part => new ApiPart(
                part.Id,
                part.ModelId,
                part.Name,
                part.FileType,
                part.FileSize,
                part.PreviewPath is null ? null : signedUrls.FileUrl(part.PreviewPath),
                signedUrls.FileUrl(part.FilePath),
                signedUrls.DownloadPartUrl(model.Id, part.Id),
                part.DownloadCount,
                part.SortOrder,
                part.CreatedAt)).ToArray(),
            new ApiCategory(model.Category.Id, model.Category.Name, model.Category.Slug, model.Category.Description, model.Category.SortOrder, null),
            new ApiModelUser(model.User.Id, model.User.Name),
            model.CreatedAt);
    }

    public async Task<IReadOnlyList<ApiCategory>> CategoriesAsync(CancellationToken cancellationToken)
    {
        var categories = await db.Categories.AsNoTracking().OrderBy(category => category.SortOrder).ThenBy(category => category.Name).ToListAsync(cancellationToken);
        var counts = await db.Models.Where(model => model.Status == "ready").GroupBy(model => model.CategoryId)
            .Select(group => new { Id = group.Key, Count = group.Count() }).ToDictionaryAsync(item => item.Id, item => item.Count, cancellationToken);
        return categories.Select(category => new ApiCategory(category.Id, category.Name, category.Slug, category.Description, category.SortOrder,
            counts.GetValueOrDefault(category.Id))).ToArray();
    }

    public async Task<PaginatedResponse<ApiModel>> PageAsync(IQueryable<Model> query, ModelFilters filters, HttpRequest request, CancellationToken cancellationToken)
    {
        var total = await query.CountAsync(cancellationToken);
        var models = await query.Skip((filters.Page - 1) * filters.PerPage).Take(filters.PerPage).ToListAsync(cancellationToken);
        var lastPage = Math.Max(1, (int)Math.Ceiling(total / (double)filters.PerPage));
        var origin = GetOrigin(request);
        string? PageLink(int page)
        {
            if (page < 1 || page > lastPage) return null;
            var parameters = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);
            foreach (var item in request.Query) parameters[item.Key] = item.Value.ToString();
            parameters["page"] = page.ToString();
            parameters["per_page"] = filters.PerPage.ToString();
            return $"{origin}{QueryHelpers.AddQueryString(request.Path, parameters)}";
        }
        return new PaginatedResponse<ApiModel>(
            models.Select(Map).ToArray(),
            new PageLinks(PageLink(1), PageLink(lastPage), filters.Page > 1 ? PageLink(filters.Page - 1) : null, filters.Page < lastPage ? PageLink(filters.Page + 1) : null),
            new PageMeta(filters.Page, filters.PerPage, total, lastPage));
    }

    public IQueryable<Model> ApplyFilters(IQueryable<Model> query, ModelFilters filters, bool allowStatus)
    {
        if (filters.CategoryId is int categoryId) query = query.Where(model => model.CategoryId == categoryId);
        if (!string.IsNullOrWhiteSpace(filters.Search))
        {
            var term = filters.Search.Trim().ToLowerInvariant();
            query = query.Where(model => model.Title.ToLower().Contains(term) || model.Description.ToLower().Contains(term));
        }
        if (allowStatus && !string.IsNullOrWhiteSpace(filters.Status)) query = query.Where(model => model.Status == filters.Status);
        return filters.Sort switch
        {
            "popular" => query.OrderByDescending(model => model.DownloadCount).ThenByDescending(model => model.Id),
            "rating" => query.OrderByDescending(model => model.Rankings.Average(ranking => (double?)ranking.Rating))
                .ThenByDescending(model => model.Rankings.Count).ThenByDescending(model => model.Id),
            // SQLite cannot order DateTimeOffset columns; model IDs increase with creation.
            _ => db.Database.IsSqlite()
                ? query.OrderByDescending(model => model.Id)
                : query.OrderByDescending(model => model.CreatedAt).ThenByDescending(model => model.Id)
        };
    }

    private static string GetOrigin(HttpRequest request)
    {
        return $"{request.Scheme}://{request.Host}";
    }
}

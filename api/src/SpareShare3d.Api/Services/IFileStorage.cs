namespace SpareShare3d.Api.Services;

public interface IFileStorage
{
    Task<string> SaveAsync(Stream content, string extension, CancellationToken cancellationToken);
    Task DeleteAsync(string? path, CancellationToken cancellationToken);
    Task<Stream?> OpenReadAsync(string path, CancellationToken cancellationToken);
}

public sealed class LocalFileStorage(IWebHostEnvironment environment) : IFileStorage
{
    private readonly string _root = Path.Combine(environment.ContentRootPath, "data", "uploads");

    public async Task<string> SaveAsync(Stream content, string extension, CancellationToken cancellationToken)
    {
        Directory.CreateDirectory(_root);
        var relativePath = $"{Guid.NewGuid():N}{extension}";
        var fullPath = Path.Combine(_root, relativePath);
        await using var output = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, FileOptions.Asynchronous);
        await content.CopyToAsync(output, cancellationToken);
        return relativePath;
    }

    public Task DeleteAsync(string? path, CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(path))
        {
            var fullPath = Path.GetFullPath(Path.Combine(_root, path));
            if (fullPath.StartsWith(_root + Path.DirectorySeparatorChar, StringComparison.Ordinal) && File.Exists(fullPath))
            {
                File.Delete(fullPath);
            }
        }
        return Task.CompletedTask;
    }

    public Task<Stream?> OpenReadAsync(string path, CancellationToken cancellationToken)
    {
        var fullPath = Path.GetFullPath(Path.Combine(_root, path));
        if (!fullPath.StartsWith(_root + Path.DirectorySeparatorChar, StringComparison.Ordinal) || !File.Exists(fullPath))
        {
            return Task.FromResult<Stream?>(null);
        }
        Stream stream = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, FileOptions.Asynchronous | FileOptions.SequentialScan);
        return Task.FromResult<Stream?>(stream);
    }
}

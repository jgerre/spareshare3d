using System.IO.Compression;
using System.Buffers.Binary;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using SpareShare3d.Api.Data;
using SpareShare3d.Api.Domain;


namespace SpareShare3d.Api.Services;

public sealed class FileService(ApplicationDbContext db, IFileStorage storage, ILogger<FileService> logger)
{
    private static readonly HashSet<string> ModelExtensions = new(StringComparer.OrdinalIgnoreCase) { ".stl", ".obj", ".gltf", ".glb" };
    private static readonly HashSet<string> ImageExtensions = new(StringComparer.OrdinalIgnoreCase) { ".png", ".jpg", ".jpeg", ".webp" };
    private const long ModelMaxBytes = 100L * 1024 * 1024;
    private const long PreviewMaxBytes = 10L * 1024 * 1024;

    public async Task<ModelPart> UploadPartAsync(Model model, IFormFile file, string? name, IFormFile? preview, CancellationToken cancellationToken)
    {
        var extension = ValidateUpload(file, ModelExtensions, ModelMaxBytes);
        await ValidateModelContentAsync(file, extension, cancellationToken);
        var path = await SaveAsync(file, extension, cancellationToken);
        string? previewPath = null;
        try
        {
            if (preview is not null)
            {
                var previewExtension = ValidateUpload(preview, ImageExtensions, 5L * 1024 * 1024);
                await ValidateImageContentAsync(preview, previewExtension, cancellationToken);
                previewPath = await SaveAsync(preview, previewExtension, cancellationToken);
            }

            var part = new ModelPart
            {
                ModelId = model.Id,
                Name = string.IsNullOrWhiteSpace(name) ? Path.GetFileNameWithoutExtension(file.FileName) : name.Trim(),
                FilePath = path,
                FileType = extension.TrimStart('.').ToLowerInvariant(),
                FileSize = file.Length,
                PreviewPath = previewPath,
                SortOrder = await db.ModelParts.Where(item => item.ModelId == model.Id).Select(item => (int?)item.SortOrder).MaxAsync(cancellationToken) + 1 ?? 0
            };
            db.ModelParts.Add(part);
            model.Status = "ready";
            model.FileType ??= part.FileType;
            model.FileSize ??= part.FileSize;
            model.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(cancellationToken);
            return part;
        }
        catch
        {
            await storage.DeleteAsync(path, cancellationToken);
            await storage.DeleteAsync(previewPath, cancellationToken);
            throw;
        }
    }

    public async Task UploadMainFileAsync(Model model, IFormFile file, CancellationToken cancellationToken)
    {
        var extension = ValidateUpload(file, ModelExtensions, ModelMaxBytes);
        await ValidateModelContentAsync(file, extension, cancellationToken);
        var newPath = await SaveAsync(file, extension, cancellationToken);
        var firstPart = await db.ModelParts.Where(part => part.ModelId == model.Id).OrderBy(part => part.SortOrder).ThenBy(part => part.Id).FirstOrDefaultAsync(cancellationToken);
        var previousPath = firstPart?.FilePath;
        try
        {
            if (firstPart is null)
            {
                firstPart = new ModelPart { ModelId = model.Id, Name = model.Title, FilePath = newPath, FileType = extension.TrimStart('.').ToLowerInvariant(), FileSize = file.Length };
                db.ModelParts.Add(firstPart);
            }
            else
            {
                firstPart.FilePath = newPath;
                firstPart.FileType = extension.TrimStart('.').ToLowerInvariant();
                firstPart.FileSize = file.Length;
            }
            model.FileType = firstPart.FileType;
            model.FileSize = firstPart.FileSize;
            model.Status = "ready";
            model.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(cancellationToken);
            if (previousPath is not null && previousPath != newPath) await storage.DeleteAsync(previousPath, cancellationToken);
        }
        catch
        {
            await storage.DeleteAsync(newPath, cancellationToken);
            throw;
        }
    }

    public async Task UploadPreviewAsync(Model model, IFormFile file, CancellationToken cancellationToken)
    {
        var extension = ValidateUpload(file, ImageExtensions, PreviewMaxBytes);
        await ValidateImageContentAsync(file, extension, cancellationToken);
        var newPath = await SaveAsync(file, extension, cancellationToken);
        var previousPath = model.PreviewPath;
        try
        {
            model.PreviewPath = newPath;
            model.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(cancellationToken);
            await storage.DeleteAsync(previousPath, cancellationToken);
        }
        catch
        {
            await storage.DeleteAsync(newPath, cancellationToken);
            throw;
        }
    }

    public async Task DeletePartAsync(Model model, ModelPart part, CancellationToken cancellationToken)
    {
        if (part.ModelId != model.Id) return;
        db.ModelParts.Remove(part);
        await db.SaveChangesAsync(cancellationToken);
        await storage.DeleteAsync(part.FilePath, cancellationToken);
        await storage.DeleteAsync(part.PreviewPath, cancellationToken);
        var remaining = await db.ModelParts.Where(item => item.ModelId == model.Id).OrderBy(item => item.SortOrder).FirstOrDefaultAsync(cancellationToken);
        if (remaining is null)
        {
            model.Status = "draft";
            model.FileType = null;
            model.FileSize = null;
            model.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(cancellationToken);
        }
    }

    public async Task<(Stream? Content, string ContentType)> OpenAsync(string path, CancellationToken cancellationToken)
    {
        var content = await storage.OpenReadAsync(path, cancellationToken);
        return (content, ContentType(Path.GetExtension(path)));
    }

    public async Task<(Stream? Content, string? FileName)> DownloadModelAsync(Model model, CancellationToken cancellationToken)
    {
        var parts = await db.ModelParts.Where(part => part.ModelId == model.Id).OrderBy(part => part.SortOrder).ThenBy(part => part.Id).ToListAsync(cancellationToken);
        if (parts.Count == 0) return (null, null);
        if (parts.Count == 1)
        {
            var content = await storage.OpenReadAsync(parts[0].FilePath, cancellationToken);
            if (content is null) return (null, null);
            model.DownloadCount++;
            await db.SaveChangesAsync(cancellationToken);
            return (content, $"{SafeName(parts[0].Name)}.{parts[0].FileType}");
        }

        var temporaryFile = Path.Combine(Path.GetTempPath(), $"SpareShare3d-{Guid.NewGuid():N}.zip");
        try
        {
            await using (var output = new FileStream(temporaryFile, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None, 81920, FileOptions.Asynchronous))
            using (var archive = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true))
            {
                var usedNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var addedParts = 0;
                foreach (var part in parts)
                {
                    var source = await storage.OpenReadAsync(part.FilePath, cancellationToken);
                    if (source is null) continue;
                    var name = $"{SafeName(part.Name)}.{part.FileType}";
                    for (var suffix = 1; !usedNames.Add(name); suffix++) name = $"{SafeName(part.Name)}-{suffix}.{part.FileType}";
                    var entry = archive.CreateEntry(name, CompressionLevel.Fastest);
                    await using var target = entry.Open();
                    await using (source) await source.CopyToAsync(target, cancellationToken);
                    addedParts++;
                }
                if (addedParts == 0) return (null, null);
                model.DownloadCount++;
                await db.SaveChangesAsync(cancellationToken);
            }
            return (new DeleteOnDisposeStream(new FileStream(temporaryFile, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, FileOptions.Asynchronous), temporaryFile, logger), $"{SafeName(model.Title)}-assembly.zip");
        }
        catch
        {
            if (File.Exists(temporaryFile)) File.Delete(temporaryFile);
            throw;
        }
    }

    public async Task<(Stream? Content, string? FileName)> DownloadPartAsync(Model model, ModelPart part, CancellationToken cancellationToken)
    {
        if (part.ModelId != model.Id) return (null, null);
        var content = await storage.OpenReadAsync(part.FilePath, cancellationToken);
        if (content is null) return (null, null);
        part.DownloadCount++;
        model.DownloadCount++;
        await db.SaveChangesAsync(cancellationToken);
        return (content, $"{SafeName(part.Name)}.{part.FileType}");
    }

    public async Task DeleteModelFilesAsync(Model model, CancellationToken cancellationToken)
    {
        foreach (var part in await db.ModelParts.Where(part => part.ModelId == model.Id).ToListAsync(cancellationToken))
        {
            await storage.DeleteAsync(part.FilePath, cancellationToken);
            await storage.DeleteAsync(part.PreviewPath, cancellationToken);
        }
        await storage.DeleteAsync(model.PreviewPath, cancellationToken);
    }

    public static bool IsModelFile(IFormFile file) => TryGetExtension(file, ModelExtensions, ModelMaxBytes, out _);

    private async Task<string> SaveAsync(IFormFile file, string extension, CancellationToken cancellationToken)
    {
        await using var content = file.OpenReadStream();
        return await storage.SaveAsync(content, extension, cancellationToken);
    }

    private static string ValidateUpload(IFormFile file, HashSet<string> allowedExtensions, long maxSize)
    {
        if (!TryGetExtension(file, allowedExtensions, maxSize, out var extension))
        {
            throw new UploadValidationException($"The file must have an allowed extension and be no larger than {maxSize / (1024 * 1024)} MB.");
        }
        return extension;
    }

    private static async Task ValidateImageContentAsync(IFormFile file, string extension, CancellationToken cancellationToken)
    {
        var header = new byte[12];
        await using var stream = file.OpenReadStream();
        var read = await stream.ReadAsync(header, cancellationToken);
        var valid = extension switch
        {
            ".png" => read >= 8 && header.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }),
            ".jpg" or ".jpeg" => read >= 3 && header[0] == 0xff && header[1] == 0xd8 && header[2] == 0xff,
            ".webp" => read >= 12 && Encoding.ASCII.GetString(header, 0, 4) == "RIFF" && Encoding.ASCII.GetString(header, 8, 4) == "WEBP",
            _ => false
        };
        if (!valid) throw new UploadValidationException("The uploaded file does not contain a valid image.");
    }

    private static async Task ValidateModelContentAsync(IFormFile file, string extension, CancellationToken cancellationToken)
    {
        await using var stream = file.OpenReadStream();
        switch (extension)
        {
            case ".stl":
            {
                var header = new byte[84];
                var read = await stream.ReadAsync(header, cancellationToken);
                var ascii = read >= 5 && Encoding.ASCII.GetString(header, 0, Math.Min(read, header.Length)).TrimStart().StartsWith("solid", StringComparison.OrdinalIgnoreCase);
                if (ascii)
                {
                    stream.Position = 0;
                    using var reader = new StreamReader(stream, leaveOpen: true);
                    var content = await reader.ReadToEndAsync(cancellationToken);
                    if (content.Contains("facet", StringComparison.OrdinalIgnoreCase)) return;
                }
                if (read >= 84)
                {
                    var triangleCount = BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(80, 4));
                    if (triangleCount > 0 && file.Length == 84L + triangleCount * 50L) return;
                }
                throw new UploadValidationException("The uploaded STL file is not structurally valid.");
            }
            case ".obj":
            {
                using var reader = new StreamReader(stream, leaveOpen: true);
                var hasVertex = false;
                var hasFace = false;
                while (await reader.ReadLineAsync(cancellationToken) is { } line)
                {
                    var trimmed = line.TrimStart();
                    hasVertex |= trimmed.StartsWith("v ", StringComparison.Ordinal);
                    hasFace |= trimmed.StartsWith("f ", StringComparison.Ordinal);
                    if (hasVertex && hasFace) return;
                }
                throw new UploadValidationException("The uploaded OBJ file must contain vertices and faces.");
            }
            case ".gltf":
            {
                try
                {
                    using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
                    if (!HasEmbeddedGltfResources(document.RootElement))
                        throw new UploadValidationException("GLTF files must contain a mesh and use embedded resources; use GLB for external assets.");
                }
                catch (JsonException)
                {
                    throw new UploadValidationException("The uploaded GLTF file is not valid JSON.");
                }
                break;
            }
            case ".glb":
            {
                var header = new byte[20];
                var read = await stream.ReadAsync(header, cancellationToken);
                if (read < header.Length || BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(0, 4)) != 0x46546c67 || BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(4, 4)) != 2
                    || BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(8, 4)) != file.Length || BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(16, 4)) != 0x4e4f534a)
                    throw new UploadValidationException("The uploaded GLB file is not structurally valid.");
                var jsonLength = BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(12, 4));
                if (jsonLength > file.Length - 20 || jsonLength > int.MaxValue) throw new UploadValidationException("The uploaded GLB file is not structurally valid.");
                var json = new byte[jsonLength];
                await stream.ReadExactlyAsync(json, cancellationToken);
                try
                {
                    using var document = JsonDocument.Parse(json);
                    if (!HasEmbeddedGltfResources(document.RootElement))
                        throw new UploadValidationException("The uploaded GLB file must contain a mesh and embedded resources.");
                }
                catch (JsonException)
                {
                    throw new UploadValidationException("The uploaded GLB file contains invalid JSON.");
                }
                break;
            }
        }
    }

    private static bool HasEmbeddedGltfResources(JsonElement document)
    {
        if (!document.TryGetProperty("asset", out var asset)
            || !asset.TryGetProperty("version", out var version)
            || version.GetString() != "2.0"
            || !document.TryGetProperty("meshes", out var meshes)
            || meshes.ValueKind != JsonValueKind.Array
            || meshes.GetArrayLength() == 0) return false;
        foreach (var property in new[] { "buffers", "images" })
        {
            if (!document.TryGetProperty(property, out var resources)) continue;
            foreach (var resource in resources.EnumerateArray())
            {
                if (resource.TryGetProperty("uri", out var uri)
                    && (uri.ValueKind != JsonValueKind.String || !uri.GetString()!.StartsWith("data:", StringComparison.OrdinalIgnoreCase)))
                    return false;
            }
        }
        return true;
    }

    private static bool TryGetExtension(IFormFile file, HashSet<string> allowedExtensions, long maxSize, out string extension)
    {
        extension = Path.GetExtension(Path.GetFileName(file.FileName)).ToLowerInvariant();
        return file.Length > 0 && file.Length <= maxSize && allowedExtensions.Contains(extension);
    }

    private static string ContentType(string extension) => extension.ToLowerInvariant() switch
    {
        ".png" => "image/png",
        ".jpg" or ".jpeg" => "image/jpeg",
        ".webp" => "image/webp",
        ".obj" => "model/obj",
        ".gltf" => "model/gltf+json",
        ".glb" => "model/gltf-binary",
        ".zip" => "application/zip",
        _ => "model/stl"
    };

    private static string SafeName(string name)
    {
        var safe = string.Concat(name.ToLowerInvariant().Select(character => char.IsLetterOrDigit(character) || character is '-' or '_' ? character : '-')).Trim('-');
        return string.IsNullOrWhiteSpace(safe) ? "model" : safe;
    }

    private sealed class DeleteOnDisposeStream(Stream inner, string path, ILogger<FileService> streamLogger) : Stream
    {
        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                inner.Dispose();
                try { File.Delete(path); } catch (IOException exception) { streamLogger.LogWarning(exception, "Could not remove temporary download archive {Path}", path); }
            }
            base.Dispose(disposing);
        }
        public override async ValueTask DisposeAsync()
        {
            await inner.DisposeAsync();
            try { File.Delete(path); } catch (IOException exception) { streamLogger.LogWarning(exception, "Could not remove temporary download archive {Path}", path); }
            GC.SuppressFinalize(this);
        }
        public override bool CanRead => inner.CanRead;
        public override bool CanSeek => inner.CanSeek;
        public override bool CanWrite => inner.CanWrite;
        public override long Length => inner.Length;
        public override long Position { get => inner.Position; set => inner.Position = value; }
        public override void Flush() => inner.Flush();
        public override int Read(byte[] buffer, int offset, int count) => inner.Read(buffer, offset, count);
        public override long Seek(long offset, SeekOrigin origin) => inner.Seek(offset, origin);
        public override void SetLength(long value) => inner.SetLength(value);
        public override void Write(byte[] buffer, int offset, int count) => inner.Write(buffer, offset, count);
        public override Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken) => inner.ReadAsync(buffer, offset, count, cancellationToken);
        public override ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default) => inner.ReadAsync(buffer, cancellationToken);
    }
}

public sealed class UploadValidationException(string message) : Exception(message);

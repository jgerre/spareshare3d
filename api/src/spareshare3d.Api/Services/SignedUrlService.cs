using System.Security.Cryptography;
using System.Text;

namespace Spareshare3d.Api.Services;

public sealed class SignedUrlService(TokenSettings settings, IHttpContextAccessor contextAccessor)
{
    public string FileUrl(string path, string purpose = "view")
    {
        var expires = DateTimeOffset.UtcNow.Add(settings.SignedUrlLifetime).ToUnixTimeSeconds();
        var signature = Sign($"{purpose}:{path}:{expires}");
        return AbsoluteUrl($"/api/v1/files/{Uri.EscapeDataString(path)}?purpose={Uri.EscapeDataString(purpose)}&expires={expires}&signature={signature}");
    }

    public string DownloadModelUrl(int modelId)
    {
        var expires = DateTimeOffset.UtcNow.Add(settings.SignedUrlLifetime).ToUnixTimeSeconds();
        return AbsoluteUrl($"/api/v1/models/{modelId}/download?expires={expires}&signature={Sign($"model-download:{modelId}:{expires}")}");
    }

    public string DownloadPartUrl(int modelId, int partId)
    {
        var expires = DateTimeOffset.UtcNow.Add(settings.SignedUrlLifetime).ToUnixTimeSeconds();
        return AbsoluteUrl($"/api/v1/models/{modelId}/parts/{partId}/download?expires={expires}&signature={Sign($"part-download:{modelId}:{partId}:{expires}")}");
    }

    public bool IsValid(string purpose, string path, long expires, string signature) =>
        expires >= DateTimeOffset.UtcNow.ToUnixTimeSeconds()
        && CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(Sign($"{purpose}:{path}:{expires}")),
            Encoding.UTF8.GetBytes(signature));

    public bool IsModelDownloadValid(int modelId, long expires, string signature) =>
        IsValid("model-download", modelId.ToString(), expires, signature);

    public bool IsPartDownloadValid(int modelId, int partId, long expires, string signature) =>
        IsValid("part-download", $"{modelId}:{partId}", expires, signature);

    private string Sign(string value) => Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(settings.SigningKey), Encoding.UTF8.GetBytes(value))).ToLowerInvariant();

    private string AbsoluteUrl(string path)
    {
        var request = contextAccessor.HttpContext?.Request;
        return request is null ? path : $"{request.Scheme}://{request.Host}{path}";
    }
}

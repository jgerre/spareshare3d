namespace SpareShare3d.Api.Services;

public sealed record TokenSettings(string SigningKey, string Issuer, string Audience, TimeSpan AccessTokenLifetime, TimeSpan SignedUrlLifetime);

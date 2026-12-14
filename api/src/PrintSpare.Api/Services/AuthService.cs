using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.IdentityModel.Tokens;
using PrintSpare.Api.Contracts;
using PrintSpare.Api.Data;
using PrintSpare.Api.Domain;

namespace PrintSpare.Api.Services;

public sealed class AuthService(
    UserManager<AppUser> users,
    SignInManager<AppUser> signInManager,
    TokenSettings settings,
    ILogger<AuthService> logger,
    IWebHostEnvironment environment)
{
    public async Task<(AppUser? User, IEnumerable<IdentityError> Errors)> RegisterAsync(RegisterRequest request)
    {
        var email = request.Email.Trim();
        var user = new AppUser { UserName = email, Email = email, Name = request.Name.Trim(), EmailConfirmed = true, LockoutEnabled = true };
        var result = await users.CreateAsync(user, request.Password);
        return result.Succeeded ? (user, []) : (null, result.Errors);
    }

    public async Task<AppUser?> LoginAsync(LoginRequest request)
    {
        var user = await users.FindByEmailAsync(request.Email.Trim());
        if (user is null) return null;
        var result = await signInManager.CheckPasswordSignInAsync(user, request.Password, lockoutOnFailure: true);
        return result.Succeeded ? user : null;
    }

    public async Task<(string Token, DateTimeOffset ExpiresAt)> CreateAccessTokenAsync(AppUser user)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email ?? string.Empty),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.Name),
            new("sstamp", user.SecurityStamp ?? string.Empty)
        };
        if (user.IsAdmin) claims.Add(new Claim(ClaimTypes.Role, "Admin"));

        var expires = DateTimeOffset.UtcNow.Add(settings.AccessTokenLifetime);
        var credentials = new SigningCredentials(new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.SigningKey)), SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(settings.Issuer, settings.Audience, claims, expires: expires.UtcDateTime, signingCredentials: credentials);
        return (new JwtSecurityTokenHandler().WriteToken(token), expires);
    }

    public async Task<string> CreatePasswordResetTokenAsync(string email)
    {
        var user = await users.FindByEmailAsync(email.Trim());
        if (user is null) return string.Empty;
        var token = await users.GeneratePasswordResetTokenAsync(user);
        if (environment.IsDevelopment())
        {
            logger.LogInformation("Development password reset token for {Email}: {Token}", user.Email, token);
            return token;
        }
        logger.LogWarning("Password reset requested for {Email}, but no email delivery provider is configured.", user.Email);
        return string.Empty;
    }

    public async Task<IdentityResult> ResetPasswordAsync(ResetPasswordRequest request)
    {
        var user = await users.FindByEmailAsync(request.Email.Trim());
        return user is null
            ? IdentityResult.Failed(new IdentityError { Code = "InvalidToken", Description = "This password reset token is invalid or expired." })
            : await users.ResetPasswordAsync(user, request.Token, request.Password);
    }

    public static ApiUser ToApiUser(AppUser user) => new(user.Id, user.Name, user.Email ?? string.Empty, user.IsAdmin, user.CreatedAt);
}

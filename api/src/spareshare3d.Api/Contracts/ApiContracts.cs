using FluentValidation;

namespace Spareshare3d.Api.Contracts;

public sealed record ApiEnvelope<T>(T Data);
public sealed record ApiUser(int Id, string Name, string Email, bool IsAdmin, DateTimeOffset CreatedAt);
public sealed record ApiCategory(int Id, string Name, string Slug, string? Description, int SortOrder, int? ModelsCount);
public sealed record ApiPart(int Id, int ModelId, string Name, string FileType, long FileSize, string? PreviewUrl, string ViewerUrl, string DownloadUrl, int DownloadCount, int SortOrder, DateTimeOffset CreatedAt);
public sealed record ApiModel(int Id, string Title, string Description, string Status, string? FileType, long? FileSize, int DownloadCount, double? AverageRating, int RatingsCount, string? PreviewUrl, string? ViewerUrl, string? DownloadUrl, int PartsCount, IReadOnlyList<ApiPart> Parts, ApiCategory Category, ApiModelUser User, DateTimeOffset CreatedAt);
public sealed record ApiModelUser(int Id, string Name);
public sealed record ApiRanking(int Id, int ModelId, int UserId, int Rating, DateTimeOffset CreatedAt);
public sealed record PageLinks(string? First, string? Last, string? Prev, string? Next);
public sealed record PageMeta(int CurrentPage, int PerPage, int Total, int LastPage);
public sealed record PaginatedResponse<T>(IReadOnlyList<T> Data, PageLinks Links, PageMeta Meta);
public sealed record ModelFilters(int? CategoryId, string? Search, string Sort = "latest", int PerPage = 18, int Page = 1, string? Status = null);
public sealed record RegisterRequest(string Name, string Email, string Password, string PasswordConfirmation);
public sealed record LoginRequest(string Email, string Password);
public sealed record ForgotPasswordRequest(string Email);
public sealed record ResetPasswordRequest(string Email, string Token, string Password, string PasswordConfirmation);
public sealed record UpdateProfileRequest(string Name, string Email);
public sealed record CreateModelRequest(int CategoryId, string Title, string Description);
public sealed record UpdateModelRequest(int CategoryId, string Title, string Description);
public sealed record RateModelRequest(int Rating);
public sealed record CreateCategoryRequest(string Name, string? Description, int SortOrder = 0);
public sealed record UpdateCategoryRequest(string Name, string? Description, int SortOrder);

public sealed class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(request => request.Name).NotEmpty().MaximumLength(80);
        RuleFor(request => request.Email).NotEmpty().EmailAddress().MaximumLength(254);
        RuleFor(request => request.Password).NotEmpty().MinimumLength(8).MaximumLength(255);
        RuleFor(request => request.PasswordConfirmation).Equal(request => request.Password);
    }
}

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(request => request.Email).NotEmpty().EmailAddress();
        RuleFor(request => request.Password).NotEmpty();
    }
}

public sealed class CreateModelRequestValidator : AbstractValidator<CreateModelRequest>
{
    public CreateModelRequestValidator()
    {
        RuleFor(request => request.CategoryId).GreaterThan(0);
        RuleFor(request => request.Title).NotEmpty().MaximumLength(160);
        RuleFor(request => request.Description).NotEmpty().MaximumLength(5000);
    }
}

public sealed class UpdateModelRequestValidator : AbstractValidator<UpdateModelRequest>
{
    public UpdateModelRequestValidator()
    {
        RuleFor(request => request.CategoryId).GreaterThan(0);
        RuleFor(request => request.Title).NotEmpty().MaximumLength(160);
        RuleFor(request => request.Description).NotEmpty().MaximumLength(5000);
    }
}

public sealed class RateModelRequestValidator : AbstractValidator<RateModelRequest>
{
    public RateModelRequestValidator() => RuleFor(request => request.Rating).InclusiveBetween(1, 5);
}

public sealed class CategoryRequestValidator : AbstractValidator<CreateCategoryRequest>
{
    public CategoryRequestValidator()
    {
        RuleFor(request => request.Name).NotEmpty().MaximumLength(120);
        RuleFor(request => request.Description).MaximumLength(2000);
        RuleFor(request => request.SortOrder).InclusiveBetween(0, 65535);
    }
}

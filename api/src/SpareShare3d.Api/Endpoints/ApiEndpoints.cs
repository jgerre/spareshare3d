using System.Security.Claims;
using System.Text.Json;
using FluentValidation;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SpareShare3d.Api.Contracts;
using SpareShare3d.Api.Data;
using SpareShare3d.Api.Domain;
using SpareShare3d.Api.Services;

namespace SpareShare3d.Api.Endpoints;

public static class ApiEndpoints
{
    private static readonly string[] ModelStatuses = ["draft", "processing", "ready", "rejected", "failed"];

    public static IEndpointRouteBuilder MapSpareShare3dEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var api = endpoints.MapGroup("/api/v1");
        MapAuth(api);
        MapCatalog(api);
        MapFiles(api);
        MapUser(api);
        MapAdmin(api);
        return endpoints;
    }

    private static void MapAuth(RouteGroupBuilder api)
    {
        var auth = api.MapGroup("/auth");
        auth.MapPost("/register", async (RegisterRequest request, IValidator<RegisterRequest> validator, AuthService service, CancellationToken cancellationToken) =>
        {
            var validation = await ValidateAsync(validator, request, cancellationToken);
            if (validation is not null) return validation;
            var (user, errors) = await service.RegisterAsync(request);
            if (user is null) return IdentityErrors(errors);
            return Results.Json(await CreateAuthResponse(user, service), statusCode: StatusCodes.Status201Created);
        }).AllowAnonymous().RequireRateLimiting("auth");

        auth.MapPost("/login", async (LoginRequest request, IValidator<LoginRequest> validator, AuthService service, CancellationToken cancellationToken) =>
        {
            var validation = await ValidateAsync(validator, request, cancellationToken);
            if (validation is not null) return validation;
            var user = await service.LoginAsync(request);
            return user is null
                ? Results.ValidationProblem(new Dictionary<string, string[]> { ["email"] = ["The provided credentials are incorrect."] }, statusCode: StatusCodes.Status422UnprocessableEntity)
                : Results.Ok(await CreateAuthResponse(user, service));
        }).AllowAnonymous().RequireRateLimiting("auth");

        auth.MapPost("/logout", async (ClaimsPrincipal principal, UserManager<AppUser> users, ApplicationDbContext db, CancellationToken cancellationToken) =>
        {
            var user = await CurrentUserAsync(principal, db, cancellationToken);
            if (user is not null) await users.UpdateSecurityStampAsync(user);
            return Results.NoContent();
        }).RequireAuthorization();
        auth.MapGet("/me", async (ClaimsPrincipal principal, ApplicationDbContext db, CancellationToken cancellationToken) =>
        {
            var user = await CurrentUserAsync(principal, db, cancellationToken);
            return user is null ? Results.Unauthorized() : Results.Ok(new ApiEnvelope<ApiUser>(AuthService.ToApiUser(user)));
        }).RequireAuthorization();

        auth.MapPost("/forgot-password", async (ForgotPasswordRequest request, AuthService service) =>
        {
            if (string.IsNullOrWhiteSpace(request.Email) || request.Email.Length > 254 || !request.Email.Contains('@'))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["email"] = ["A valid email address is required."] }, statusCode: StatusCodes.Status422UnprocessableEntity);
            var token = await service.CreatePasswordResetTokenAsync(request.Email);
            var result = new Dictionary<string, object?> { ["message"] = "If an account with this email address exists, you will receive a password reset link shortly." };
            if (!string.IsNullOrEmpty(token)) result["reset_token"] = token;
            return Results.Ok(result);
        }).AllowAnonymous().RequireRateLimiting("auth");

        auth.MapPost("/reset-password", async (ResetPasswordRequest request, AuthService service) =>
        {
            var errors = new Dictionary<string, string[]>();
            if (string.IsNullOrWhiteSpace(request.Email) || !request.Email.Contains('@')) errors["email"] = ["A valid email address is required."];
            if (string.IsNullOrWhiteSpace(request.Token)) errors["token"] = ["The reset token is required."];
            if (string.IsNullOrWhiteSpace(request.Password) || request.Password.Length < 8) errors["password"] = ["The password must be at least 8 characters."];
            if (request.Password != request.PasswordConfirmation) errors["password_confirmation"] = ["The password confirmation does not match."];
            if (errors.Count > 0) return Results.ValidationProblem(errors, statusCode: StatusCodes.Status422UnprocessableEntity);
            var result = await service.ResetPasswordAsync(request);
            if (!result.Succeeded) return IdentityErrors(result.Errors);
            return Results.Ok(new { message = "Your password has been reset successfully. You can now sign in." });
        }).AllowAnonymous().RequireRateLimiting("auth");
    }

    private static void MapCatalog(RouteGroupBuilder api)
    {
        api.MapGet("/categories", async (CatalogService catalog, CancellationToken cancellationToken) =>
            Results.Ok(new ApiEnvelope<IReadOnlyList<ApiCategory>>(await catalog.CategoriesAsync(cancellationToken)))).AllowAnonymous();

        api.MapGet("/categories/{categoryId:int}/models", async (int categoryId, HttpRequest request, ApplicationDbContext db, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            if (!await db.Categories.AnyAsync(category => category.Id == categoryId, cancellationToken)) return Results.NotFound();
            var filterError = ValidateFilters(request, allowStatus: false);
            if (filterError is not null) return filterError;
            var categoryFilterError = await ValidateCategoryFilterAsync(request, db, cancellationToken);
            if (categoryFilterError is not null) return categoryFilterError;
            var filters = ReadFilters(request, allowStatus: false);
            var query = catalog.ApplyFilters(catalog.Models.AsNoTracking().Where(model => model.Status == "ready" && model.CategoryId == categoryId), filters, false);
            return Results.Ok(await catalog.PageAsync(query, filters, request, cancellationToken));
        }).AllowAnonymous();

        api.MapGet("/models/random", async (string? limit, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var parsedLimit = ReadInt(limit, 1, 30);
            if (limit is not null && parsedLimit is null) return InvalidQuery("limit", "The limit must be between 1 and 30.");
            var take = parsedLimit ?? 12;
            var models = await catalog.Models.AsNoTracking().Where(model => model.Status == "ready").OrderBy(_ => EF.Functions.Random()).Take(take).ToListAsync(cancellationToken);
            return Results.Ok(new ApiEnvelope<IReadOnlyList<ApiModel>>(models.Select(catalog.Map).ToArray()));
        }).AllowAnonymous();

        api.MapGet("/models", async (HttpRequest request, ApplicationDbContext db, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var filterError = ValidateFilters(request, allowStatus: false);
            if (filterError is not null) return filterError;
            var categoryFilterError = await ValidateCategoryFilterAsync(request, db, cancellationToken);
            if (categoryFilterError is not null) return categoryFilterError;
            var filters = ReadFilters(request, allowStatus: false);
            var query = catalog.ApplyFilters(catalog.Models.AsNoTracking().Where(model => model.Status == "ready"), filters, false);
            return Results.Ok(await catalog.PageAsync(query, filters, request, cancellationToken));
        }).AllowAnonymous();

        api.MapGet("/models/{modelId:int}", async (int modelId, ClaimsPrincipal principal, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var model = await catalog.Models.AsNoTracking().FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            if (model is null) return Results.NotFound();
            if (!CanView(principal, model)) return principal.Identity?.IsAuthenticated == true ? Results.Forbid() : Results.Unauthorized();
            return Results.Ok(new ApiEnvelope<ApiModel>(catalog.Map(model)));
        }).AllowAnonymous();

        api.MapPost("/models", async (CreateModelRequest request, ClaimsPrincipal principal, IValidator<CreateModelRequest> validator, ApplicationDbContext db, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var validation = await ValidateAsync(validator, request, cancellationToken);
            if (validation is not null) return validation;
            if (!await db.Categories.AnyAsync(category => category.Id == request.CategoryId, cancellationToken)) return InvalidField("category_id", "The selected category does not exist.");
            var userId = CurrentUserId(principal);
            var model = new Model { UserId = userId, CategoryId = request.CategoryId, Title = request.Title.Trim(), Description = request.Description.Trim() };
            db.Models.Add(model);
            await db.SaveChangesAsync(cancellationToken);
            model = await catalog.Models.SingleAsync(item => item.Id == model.Id, cancellationToken);
            return Results.Json(new ApiEnvelope<ApiModel>(catalog.Map(model)), statusCode: StatusCodes.Status201Created);
        }).RequireAuthorization();

        api.MapPut("/models/{modelId:int}", async (int modelId, UpdateModelRequest request, ClaimsPrincipal principal, IValidator<UpdateModelRequest> validator, ApplicationDbContext db, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var validation = await ValidateAsync(validator, request, cancellationToken);
            if (validation is not null) return validation;
            var model = await catalog.Models.FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            if (model is null) return Results.NotFound();
            if (!CanEdit(principal, model)) return Results.Forbid();
            if (!await db.Categories.AnyAsync(category => category.Id == request.CategoryId, cancellationToken)) return InvalidField("category_id", "The selected category does not exist.");
            model.CategoryId = request.CategoryId;
            model.Title = request.Title.Trim();
            model.Description = request.Description.Trim();
            model.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(cancellationToken);
            return Results.Ok(new ApiEnvelope<ApiModel>(catalog.Map(model)));
        }).RequireAuthorization();

        api.MapDelete("/models/{modelId:int}", async (int modelId, ClaimsPrincipal principal, ApplicationDbContext db, FileService files, CancellationToken cancellationToken) =>
        {
            var model = await db.Models.Include(item => item.Parts).FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            if (model is null) return Results.NotFound();
            if (!CanEdit(principal, model)) return Results.Forbid();
            await files.DeleteModelFilesAsync(model, cancellationToken);
            db.Models.Remove(model);
            await db.SaveChangesAsync(cancellationToken);
            return Results.NoContent();
        }).RequireAuthorization();

        api.MapPost("/models/{modelId:int}/upload-file", async (int modelId, IFormFile file, ClaimsPrincipal principal, ApplicationDbContext db, FileService files, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var model = await catalog.Models.FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            if (model is null) return Results.NotFound();
            if (!CanEdit(principal, model)) return Results.Forbid();
            try { await files.UploadMainFileAsync(model, file, cancellationToken); }
            catch (UploadValidationException exception) { return InvalidField("file", exception.Message); }
            model = await catalog.Models.SingleAsync(item => item.Id == modelId, cancellationToken);
            return Results.Ok(new ApiEnvelope<ApiModel>(catalog.Map(model)));
        }).RequireAuthorization().DisableAntiforgery().WithMetadata(new RequestSizeLimitAttribute(110 * 1024 * 1024));

        api.MapPost("/models/{modelId:int}/preview", async (int modelId, IFormFile file, ClaimsPrincipal principal, CatalogService catalog, FileService files, CancellationToken cancellationToken) =>
        {
            var model = await catalog.Models.FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            if (model is null) return Results.NotFound();
            if (!CanEdit(principal, model)) return Results.Forbid();
            try { await files.UploadPreviewAsync(model, file, cancellationToken); }
            catch (UploadValidationException exception) { return InvalidField("file", exception.Message); }
            model = await catalog.Models.SingleAsync(item => item.Id == modelId, cancellationToken);
            return Results.Ok(new ApiEnvelope<ApiModel>(catalog.Map(model)));
        }).RequireAuthorization().DisableAntiforgery().WithMetadata(new RequestSizeLimitAttribute(12 * 1024 * 1024));

        api.MapPost("/models/{modelId:int}/parts", async (int modelId, HttpRequest request, ClaimsPrincipal principal, CatalogService catalog, FileService files, SignedUrlService signer, CancellationToken cancellationToken) =>
        {
            var model = await catalog.Models.FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            if (model is null) return Results.NotFound();
            if (!CanEdit(principal, model)) return Results.Forbid();
            var form = await request.ReadFormAsync(cancellationToken);
            var file = form.Files.GetFile("file");
            if (file is null) return InvalidField("file", "A model file is required.");
            var name = form["name"].ToString();
            var preview = form.Files.GetFile("preview");
            if (name?.Length > 160) return InvalidField("name", "The name may not exceed 160 characters.");
            try
            {
                var part = await files.UploadPartAsync(model, file, name, preview, cancellationToken);
                return Results.Json(new ApiEnvelope<ApiPart>(new ApiPart(part.Id, part.ModelId, part.Name, part.FileType, part.FileSize,
                    part.PreviewPath is null ? null : signer.FileUrl(part.PreviewPath), signer.FileUrl(part.FilePath),
                    signer.DownloadPartUrl(model.Id, part.Id), part.DownloadCount, part.SortOrder, part.CreatedAt)),
                    statusCode: StatusCodes.Status201Created);
            }
            catch (UploadValidationException exception) { return InvalidField("file", exception.Message); }
        }).RequireAuthorization().DisableAntiforgery().WithMetadata(new RequestSizeLimitAttribute(110 * 1024 * 1024));

        api.MapDelete("/models/{modelId:int}/parts/{partId:int}", async (int modelId, int partId, ClaimsPrincipal principal, ApplicationDbContext db, FileService files, CancellationToken cancellationToken) =>
        {
            var model = await db.Models.FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            var part = await db.ModelParts.FirstOrDefaultAsync(item => item.Id == partId, cancellationToken);
            if (model is null || part is null || part.ModelId != modelId) return Results.NotFound();
            if (!CanEdit(principal, model)) return Results.Forbid();
            await files.DeletePartAsync(model, part, cancellationToken);
            return Results.NoContent();
        }).RequireAuthorization();

        api.MapGet("/models/{modelId:int}/parts/{partId:int}/view-file", async (int modelId, int partId, ClaimsPrincipal principal, ApplicationDbContext db, SignedUrlService signer, CancellationToken cancellationToken) =>
        {
            var model = await db.Models.Include(item => item.Parts).FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            var part = model?.Parts.FirstOrDefault(item => item.Id == partId);
            return model is null || part is null || !CanView(principal, model) ? Results.NotFound() : Results.Redirect(signer.FileUrl(part.FilePath));
        }).AllowAnonymous();
        api.MapGet("/models/{modelId:int}/parts/{partId:int}/download", async (int modelId, int partId, long expires, string signature, SignedUrlService signer, ApplicationDbContext db, FileService files, CancellationToken cancellationToken) =>
        {
            if (!signer.IsPartDownloadValid(modelId, partId, expires, signature)) return Results.NotFound();
            var model = await db.Models.FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            var part = await db.ModelParts.FirstOrDefaultAsync(item => item.Id == partId && item.ModelId == modelId, cancellationToken);
            if (model is null || part is null) return Results.NotFound();
            var (stream, fileName) = await files.DownloadPartAsync(model, part, cancellationToken);
            return stream is null ? Results.NotFound() : Results.File(stream, "application/octet-stream", fileName, enableRangeProcessing: true);
        }).AllowAnonymous();

        api.MapPost("/models/{modelId:int}/rank", async (int modelId, RateModelRequest request, ClaimsPrincipal principal, IValidator<RateModelRequest> validator, ApplicationDbContext db, CancellationToken cancellationToken) =>
        {
            var validation = await ValidateAsync(validator, request, cancellationToken);
            if (validation is not null) return validation;
            var model = await db.Models.FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            if (model is null) return Results.NotFound();
            var userId = CurrentUserId(principal);
            if (model.UserId == userId) return Results.Forbid();
            var ranking = await db.Rankings.FirstOrDefaultAsync(item => item.ModelId == modelId && item.UserId == userId, cancellationToken);
            if (ranking is null)
            {
                ranking = new Ranking { ModelId = modelId, UserId = userId, Rating = request.Rating };
                db.Rankings.Add(ranking);
            }
            else
            {
                ranking.Rating = request.Rating;
                ranking.CreatedAt = DateTimeOffset.UtcNow;
            }
            await db.SaveChangesAsync(cancellationToken);
            return Results.Json(new ApiEnvelope<ApiRanking>(new ApiRanking(ranking.Id, ranking.ModelId, ranking.UserId, ranking.Rating, ranking.CreatedAt)), statusCode: StatusCodes.Status201Created);
        }).RequireAuthorization();

        api.MapGet("/models/{modelId:int}/view-file", async (int modelId, ClaimsPrincipal principal, ApplicationDbContext db, SignedUrlService signer, CancellationToken cancellationToken) =>
        {
            var model = await db.Models.Include(item => item.Parts).FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            var part = model?.Parts.OrderBy(item => item.SortOrder).ThenBy(item => item.Id).FirstOrDefault();
            return model is null || part is null || !CanView(principal, model) ? Results.NotFound() : Results.Redirect(signer.FileUrl(part.FilePath));
        }).AllowAnonymous();
        api.MapGet("/models/{modelId:int}/download", async (int modelId, long expires, string signature, SignedUrlService signer, ClaimsPrincipal principal, ApplicationDbContext db, FileService files, CancellationToken cancellationToken) =>
        {
            if (!signer.IsModelDownloadValid(modelId, expires, signature)) return Results.NotFound();
            var model = await db.Models.FirstOrDefaultAsync(item => item.Id == modelId, cancellationToken);
            if (model is null) return Results.NotFound();
            var (stream, fileName) = await files.DownloadModelAsync(model, cancellationToken);
            return stream is null ? Results.NotFound() : Results.File(stream, fileName?.EndsWith(".zip", StringComparison.OrdinalIgnoreCase) == true ? "application/zip" : "application/octet-stream", fileName, enableRangeProcessing: true);
        }).AllowAnonymous();

        api.MapGet("/ranking/top", async (string? limit, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var parsedLimit = ReadInt(limit, 1, 30);
            if (limit is not null && parsedLimit is null) return InvalidQuery("limit", "The limit must be between 1 and 30.");
            var models = await catalog.Models.AsNoTracking().Where(model => model.Status == "ready" && model.Rankings.Any())
                .OrderByDescending(model => model.Rankings.Average(ranking => (double?)ranking.Rating)).ThenByDescending(model => model.Rankings.Count)
                .ThenByDescending(model => model.Id).Take(parsedLimit ?? 20).ToListAsync(cancellationToken);
            return Results.Ok(new ApiEnvelope<IReadOnlyList<ApiModel>>(models.Select(catalog.Map).ToArray()));
        }).AllowAnonymous();

        api.MapGet("/ranking/trending", async (string? limit, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var parsedLimit = ReadInt(limit, 1, 30);
            if (limit is not null && parsedLimit is null) return InvalidQuery("limit", "The limit must be between 1 and 30.");
            var models = await catalog.Models.AsNoTracking().Where(model => model.Status == "ready")
                .OrderByDescending(model => model.Rankings.Count).ThenByDescending(model => model.Rankings.Average(ranking => (double?)ranking.Rating))
                .ThenByDescending(model => model.DownloadCount).ThenByDescending(model => model.Id).Take(parsedLimit ?? 12).ToListAsync(cancellationToken);
            return Results.Ok(new ApiEnvelope<IReadOnlyList<ApiModel>>(models.Select(catalog.Map).ToArray()));
        }).AllowAnonymous();
    }

    private static void MapFiles(RouteGroupBuilder api)
    {
        api.MapGet("/files/{path}", async (string path, string purpose, long expires, string signature, SignedUrlService signer, FileService files, CancellationToken cancellationToken) =>
        {
            if (!signer.IsValid(purpose, path, expires, signature)) return Results.NotFound();
            var (stream, contentType) = await files.OpenAsync(path, cancellationToken);
            return stream is null ? Results.NotFound() : Results.File(stream, contentType, enableRangeProcessing: true);
        }).AllowAnonymous();
    }

    private static void MapUser(RouteGroupBuilder api)
    {
        var user = api.MapGroup("/user").RequireAuthorization();
        user.MapGet("/profile", async (ClaimsPrincipal principal, ApplicationDbContext db, CancellationToken cancellationToken) =>
        {
            var account = await CurrentUserAsync(principal, db, cancellationToken);
            return account is null ? Results.Unauthorized() : Results.Ok(new ApiEnvelope<ApiUser>(AuthService.ToApiUser(account)));
        });
        user.MapPut("/profile", async (UpdateProfileRequest request, ClaimsPrincipal principal, UserManager<AppUser> users, ApplicationDbContext db, CancellationToken cancellationToken) =>
        {
            if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Length > 80) return InvalidField("name", "Name is required and may not exceed 80 characters.");
            if (string.IsNullOrWhiteSpace(request.Email) || request.Email.Length > 254 || !request.Email.Contains('@')) return InvalidField("email", "A valid email address is required.");
            var account = await CurrentUserAsync(principal, db, cancellationToken);
            if (account is null) return Results.Unauthorized();
            var existing = await users.FindByEmailAsync(request.Email.Trim());
            if (existing is not null && existing.Id != account.Id) return InvalidField("email", "This email address is already in use.");
            account.Name = request.Name.Trim();
            var emailResult = await users.SetEmailAsync(account, request.Email.Trim());
            if (!emailResult.Succeeded) return IdentityErrors(emailResult.Errors);
            var nameResult = await users.SetUserNameAsync(account, request.Email.Trim());
            if (!nameResult.Succeeded) return IdentityErrors(nameResult.Errors);
            var result = await users.UpdateAsync(account);
            return result.Succeeded ? Results.Ok(new ApiEnvelope<ApiUser>(AuthService.ToApiUser(account))) : IdentityErrors(result.Errors);
        });
        user.MapGet("/models", async (HttpRequest request, ClaimsPrincipal principal, ApplicationDbContext db, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var filterError = ValidateFilters(request, allowStatus: true);
            if (filterError is not null) return filterError;
            var categoryFilterError = await ValidateCategoryFilterAsync(request, db, cancellationToken);
            if (categoryFilterError is not null) return categoryFilterError;
            var filters = ReadFilters(request, allowStatus: true);
            var query = catalog.ApplyFilters(catalog.Models.AsNoTracking().Where(model => model.UserId == CurrentUserId(principal)), filters, true);
            return Results.Ok(await catalog.PageAsync(query, filters, request, cancellationToken));
        });
    }

    private static void MapAdmin(RouteGroupBuilder api)
    {
        var admin = api.MapGroup("/admin").RequireAuthorization(policy => policy.RequireRole("Admin"));
        admin.MapGet("/models", async (HttpRequest request, ApplicationDbContext db, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var filterError = ValidateFilters(request, allowStatus: true);
            if (filterError is not null) return filterError;
            var categoryFilterError = await ValidateCategoryFilterAsync(request, db, cancellationToken);
            if (categoryFilterError is not null) return categoryFilterError;
            if (request.Query.TryGetValue("category_id", out var categoryId)
                && !await db.Categories.AnyAsync(category => category.Id == int.Parse(categoryId!), cancellationToken))
                return InvalidQuery("category_id", "The selected category does not exist.");
            var filters = ReadFilters(request, allowStatus: true);
            var query = catalog.ApplyFilters(catalog.Models.AsNoTracking(), filters, true);
            return Results.Ok(await catalog.PageAsync(query, filters, request, cancellationToken));
        });
        admin.MapPost("/categories", async (CreateCategoryRequest request, IValidator<CreateCategoryRequest> validator, ApplicationDbContext db, CatalogService catalog, CancellationToken cancellationToken) =>
        {
            var validation = await ValidateAsync(validator, request, cancellationToken);
            if (validation is not null) return validation;
            var slug = Slugify(request.Name);
            if (slug.Length == 0 || await db.Categories.AnyAsync(category => category.Slug == slug || category.Name == request.Name.Trim(), cancellationToken))
                return InvalidField("name", "This category name or slug is already in use.");
            var category = new Category { Name = request.Name.Trim(), Slug = slug, Description = request.Description, SortOrder = request.SortOrder };
            db.Categories.Add(category);
            await db.SaveChangesAsync(cancellationToken);
            return Results.Json(new ApiEnvelope<ApiCategory>(new ApiCategory(category.Id, category.Name, category.Slug, category.Description, category.SortOrder, 0)), statusCode: StatusCodes.Status201Created);
        });
        admin.MapPut("/categories/{categoryId:int}", async (int categoryId, UpdateCategoryRequest request, ApplicationDbContext db, CancellationToken cancellationToken) =>
        {
            var category = await db.Categories.FirstOrDefaultAsync(item => item.Id == categoryId, cancellationToken);
            if (category is null) return Results.NotFound();
            if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Length > 120 || request.SortOrder is < 0 or > 65535)
                return InvalidField("name", "Name is required (maximum 120 characters) and sort_order must be between 0 and 65535.");
            var slug = Slugify(request.Name);
            if (slug.Length == 0 || await db.Categories.AnyAsync(item => item.Id != categoryId && (item.Slug == slug || item.Name == request.Name.Trim()), cancellationToken))
                return InvalidField("name", "This category name or slug is already in use.");
            category.Name = request.Name.Trim();
            category.Slug = slug;
            category.Description = request.Description;
            category.SortOrder = request.SortOrder;
            await db.SaveChangesAsync(cancellationToken);
            return Results.Ok(new ApiEnvelope<ApiCategory>(new ApiCategory(category.Id, category.Name, category.Slug, category.Description, category.SortOrder,
                await db.Models.CountAsync(model => model.CategoryId == category.Id && model.Status == "ready", cancellationToken))));
        });
        admin.MapDelete("/categories/{categoryId:int}", async (int categoryId, ApplicationDbContext db, CancellationToken cancellationToken) =>
        {
            var category = await db.Categories.FirstOrDefaultAsync(item => item.Id == categoryId, cancellationToken);
            if (category is null) return Results.NotFound();
            if (await db.Models.AnyAsync(model => model.CategoryId == categoryId, cancellationToken))
                return Results.Conflict(new { message = "Move or delete this category's models before deleting it." });
            db.Categories.Remove(category);
            await db.SaveChangesAsync(cancellationToken);
            return Results.NoContent();
        });
    }

    private static async Task<IResult?> ValidateAsync<T>(IValidator<T> validator, T request, CancellationToken cancellationToken)
    {
        var result = await validator.ValidateAsync(request, cancellationToken);
        if (result.IsValid) return null;
        var errors = result.Errors.GroupBy(error => JsonNamingPolicy.SnakeCaseLower.ConvertName(error.PropertyName))
            .ToDictionary(group => group.Key, group => group.Select(error => error.ErrorMessage).ToArray());
        return Results.ValidationProblem(errors, statusCode: StatusCodes.Status422UnprocessableEntity);
    }

    private static async Task<AppUser?> CurrentUserAsync(ClaimsPrincipal principal, ApplicationDbContext db, CancellationToken cancellationToken)
    {
        var id = CurrentUserId(principal);
        return id <= 0 ? null : await db.Users.FirstOrDefaultAsync(user => user.Id == id, cancellationToken);
    }

    private static int CurrentUserId(ClaimsPrincipal principal) =>
        int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    private static bool CanView(ClaimsPrincipal principal, Model model) =>
        model.Status == "ready" || CurrentUserId(principal) == model.UserId || IsAdmin(principal);

    private static bool CanEdit(ClaimsPrincipal principal, Model model) =>
        CurrentUserId(principal) == model.UserId || IsAdmin(principal);

    private static bool IsAdmin(ClaimsPrincipal principal) => principal.IsInRole("Admin");

    private static async Task<object> CreateAuthResponse(AppUser user, AuthService service)
    {
        var (token, expires) = await service.CreateAccessTokenAsync(user);
        return new { data = AuthService.ToApiUser(user), access_token = token, token_type = "Bearer", expires_at = expires };
    }

    private static IResult IdentityErrors(IEnumerable<IdentityError> errors)
    {
        var grouped = errors.GroupBy(error => error.Code.Contains("Email", StringComparison.OrdinalIgnoreCase) ? "email" : "password")
            .ToDictionary(group => group.Key, group => group.Select(error => error.Description).ToArray());
        return Results.ValidationProblem(grouped, statusCode: StatusCodes.Status422UnprocessableEntity);
    }

    private static IResult InvalidField(string field, string message) => Results.ValidationProblem(
        new Dictionary<string, string[]> { [field] = [message] },
        statusCode: StatusCodes.Status422UnprocessableEntity);
    private static IResult InvalidQuery(string field, string message) => InvalidField(field, message);

    private static string Slugify(string value)
    {
        var chars = value.Trim().ToLowerInvariant().Select(character => char.IsLetterOrDigit(character) ? character : '-').ToArray();
        return string.Join('-', new string(chars).Split('-', StringSplitOptions.RemoveEmptyEntries));
    }

    private static ModelFilters ReadFilters(HttpRequest request, bool allowStatus)
    {
        var query = request.Query;
        int? categoryId = ReadInt(query["category_id"], 1, int.MaxValue);
        var page = ReadInt(query["page"], 1, int.MaxValue) ?? 1;
        var perPage = ReadInt(query["per_page"], 1, 50) ?? 18;
        var sort = query["sort"].FirstOrDefault() ?? "latest";
        if (sort is not ("latest" or "popular" or "rating")) sort = "latest";
        var status = allowStatus ? query["status"].FirstOrDefault() : null;
        if (status is not null && !ModelStatuses.Contains(status)) status = null;
        var search = query["search"].FirstOrDefault();
        if (search?.Length > 100) search = search[..100];
        return new ModelFilters(categoryId, search, sort, perPage, page, status);
    }

    private static IResult? ValidateFilters(HttpRequest request, bool allowStatus)
    {
        var query = request.Query;
        if (query.TryGetValue("category_id", out var category) && ReadInt(category, 1, int.MaxValue) is null)
            return InvalidQuery("category_id", "The category_id must be a positive integer.");
        if (query.TryGetValue("page", out var page) && ReadInt(page, 1, int.MaxValue) is null)
            return InvalidQuery("page", "The page must be a positive integer.");
        if (query.TryGetValue("per_page", out var perPage) && ReadInt(perPage, 1, 50) is null)
            return InvalidQuery("per_page", "The per_page value must be between 1 and 50.");
        if (query.TryGetValue("search", out var search) && search.ToString().Length > 100)
            return InvalidQuery("search", "The search may not exceed 100 characters.");
        if (query.TryGetValue("sort", out var sort) && sort.ToString() is not ("latest" or "popular" or "rating"))
            return InvalidQuery("sort", "The sort value must be latest, popular, or rating.");
        if (allowStatus && query.TryGetValue("status", out var status) && !ModelStatuses.Contains(status.ToString()))
            return InvalidQuery("status", "The requested status is invalid.");
        return null;
    }

    private static async Task<IResult?> ValidateCategoryFilterAsync(HttpRequest request, ApplicationDbContext db, CancellationToken cancellationToken)
    {
        if (!request.Query.ContainsKey("category_id")) return null;
        var categoryId = ReadInt(request.Query["category_id"], 1, int.MaxValue);
        if (categoryId is null) return InvalidQuery("category_id", "The category_id must be a positive integer.");
        return await db.Categories.AnyAsync(category => category.Id == categoryId.Value, cancellationToken)
            ? null
            : InvalidQuery("category_id", "The selected category does not exist.");
    }

    private static int? ReadInt(string? raw, int minimum, int maximum) =>
        int.TryParse(raw, out var value) && value >= minimum && value <= maximum ? value : null;
}

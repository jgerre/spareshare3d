using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using SpareShare3d.Api.Data;

namespace SpareShare3d.Api.Tests;

public sealed class ApiIntegrationTests
{
    [Fact]
    public async Task Categories_ReturnSeededResourceEnvelope()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var response = await client.GetFromJsonAsync<JsonElement>("/api/v1/categories");

        Assert.Equal(8, response.GetProperty("data").GetArrayLength());
        Assert.Equal("cars-vehicles", response.GetProperty("data")[0].GetProperty("slug").GetString());
    }

    [Fact]
    public async Task Registration_AuthenticatesUserAndReturnsSnakeCaseIdentity()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            name = "Ada Lovelace",
            email = "ada@example.test",
            password = "Password1",
            password_confirmation = "Password1"
        });

        Assert.True(response.StatusCode == HttpStatusCode.Created, await response.Content.ReadAsStringAsync());
        var auth = await response.Content.ReadFromJsonAsync<JsonElement>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.GetProperty("access_token").GetString());
        var currentUser = await client.GetFromJsonAsync<JsonElement>("/api/v1/auth/me");

        Assert.Equal("Ada Lovelace", currentUser.GetProperty("data").GetProperty("name").GetString());
        Assert.False(currentUser.GetProperty("data").GetProperty("is_admin").GetBoolean());
    }

    [Fact]
    public async Task OwnerCanUploadPartAndUseSignedViewerAndDownloadUrls()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        await RegisterAndAuthenticate(client);

        var createResponse = await client.PostAsJsonAsync("/api/v1/models", new
        {
            category_id = 4,
            title = "Spool Holder",
            description = "A replacement 3D printed handle."
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<JsonElement>();
        var modelId = created.GetProperty("data").GetProperty("id").GetInt32();

        using var upload = new MultipartFormDataContent();
        upload.Add(new StringContent("Handle"), "name");
        upload.Add(new ByteArrayContent(System.Text.Encoding.UTF8.GetBytes("solid handle\n facet normal 0 0 1\nendsolid handle\n")), "file", "handle.stl");
        var uploadResponse = await client.PostAsync($"/api/v1/models/{modelId}/parts", upload);

        Assert.Equal(HttpStatusCode.Created, uploadResponse.StatusCode);
        var part = await uploadResponse.Content.ReadFromJsonAsync<JsonElement>();
        var viewerUrl = part.GetProperty("data").GetProperty("viewer_url").GetString();
        Assert.NotNull(viewerUrl);
        var viewerResponse = await client.GetAsync(viewerUrl);
        Assert.Equal(HttpStatusCode.OK, viewerResponse.StatusCode);
        Assert.Contains("solid handle", await viewerResponse.Content.ReadAsStringAsync());

        var modelResponse = await client.GetFromJsonAsync<JsonElement>($"/api/v1/models/{modelId}");
        var downloadUrl = modelResponse.GetProperty("data").GetProperty("download_url").GetString();
        Assert.NotNull(downloadUrl);
        var downloadResponse = await client.GetAsync(downloadUrl);
        Assert.Equal(HttpStatusCode.OK, downloadResponse.StatusCode);
        Assert.Equal("handle.stl", downloadResponse.Content.Headers.ContentDisposition?.FileName?.Trim('"'));

        using var anonymous = factory.CreateClient();
        var publicModel = await anonymous.GetAsync($"/api/v1/models/{modelId}");
        Assert.Equal(HttpStatusCode.OK, publicModel.StatusCode);

        var categoryModels = await anonymous.GetFromJsonAsync<JsonElement>("/api/v1/categories/4/models");
        Assert.Equal(1, categoryModels.GetProperty("meta").GetProperty("total").GetInt32());
        Assert.Equal(modelId, categoryModels.GetProperty("data")[0].GetProperty("id").GetInt32());

        var searchResults = await anonymous.GetFromJsonAsync<JsonElement>("/api/v1/models?search=spoo");
        Assert.Equal(1, searchResults.GetProperty("meta").GetProperty("total").GetInt32());
        Assert.Equal(modelId, searchResults.GetProperty("data")[0].GetProperty("id").GetInt32());
    }

    [Fact]
    public async Task InvalidRating_ReturnsValidationError()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        await RegisterAndAuthenticate(client);
        var response = await client.PostAsJsonAsync("/api/v1/models/1/rank", new { rating = 6 });

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(body.GetProperty("errors").TryGetProperty("Rating", out _) || body.GetProperty("errors").TryGetProperty("rating", out _));
    }

    [Fact]
    public async Task LogoutInvalidatesIssuedAccessToken()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();
        await RegisterAndAuthenticate(client);

        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/v1/auth/logout", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/auth/me")).StatusCode);
    }

    [Fact]
    public async Task InvalidCatalogFiltersReturnValidationErrors()
    {
        using var factory = new ApiFactory();
        using var client = factory.CreateClient();

        var invalidPageSize = await client.GetAsync("/api/v1/models?per_page=51");
        var nonexistentCategory = await client.GetAsync("/api/v1/models?category_id=999");
        var randomModels = await client.GetFromJsonAsync<JsonElement>("/api/v1/models/random?limit=3");

        Assert.Equal(HttpStatusCode.UnprocessableEntity, invalidPageSize.StatusCode);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, nonexistentCategory.StatusCode);
        Assert.Empty(randomModels.GetProperty("data").EnumerateArray());
    }

    private static async Task RegisterAndAuthenticate(HttpClient client)
    {
        var response = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            name = "Test Maker",
            email = $"maker-{Guid.NewGuid():N}@example.test",
            password = "Password1",
            password_confirmation = "Password1"
        });
        response.EnsureSuccessStatusCode();
        var auth = await response.Content.ReadFromJsonAsync<JsonElement>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.GetProperty("access_token").GetString());
    }
}

internal sealed class ApiFactory : WebApplicationFactory<Program>
{
    private readonly string _databasePath = Path.Combine(Path.GetTempPath(), $"SpareShare3d-test-{Guid.NewGuid():N}.db");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<DbContextOptions<ApplicationDbContext>>();
            services.RemoveAll<ApplicationDbContext>();
            services.AddDbContext<ApplicationDbContext>(options => options.UseSqlite($"Data Source={_databasePath}"));
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing && File.Exists(_databasePath)) File.Delete(_databasePath);
    }
}

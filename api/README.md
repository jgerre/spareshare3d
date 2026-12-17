# SpareShare3d

ASP.NET Core 10 minimal API for the SpareShare3d client. It uses EF Core migrations, SQLite by default, optional SQL Server, JWT bearer authentication, and local file storage.

## Requirements

- .NET 10 SDK

## Run locally

From the repository root:

```sh
dotnet restore api/SpareShare3d.slnx
dotnet run --project api/src/SpareShare3d.Api
```

The Development launch profile listens at `http://localhost:5177`. The API applies EF Core migrations and seeds the default categories on startup. Visit [Scalar](http://localhost:5177/scalar/v1) for interactive API documentation, or [OpenAPI JSON](http://localhost:5177/openapi/v1.json). Health status is at `/health`.

The default SQLite database is created in the API project directory. Uploaded models and previews are stored under `api/src/SpareShare3d.Api/data/uploads/`; keep this directory and the database in backups.

## Configuration

Use environment variables or another ASP.NET Core configuration provider for deployment. Do not use the development signing key outside local development.

| Setting | Purpose |
| --- | --- |
| `Database__Provider` | `Sqlite` (default) or `SqlServer` |
| `ConnectionStrings__Default` | Database connection string |
| `Auth__SigningKey` | JWT signing secret; required in Production and must be at least 32 bytes |
| `Auth__Issuer` / `Auth__Audience` | JWT issuer and audience |
| `Auth__AccessTokenMinutes` | JWT lifetime; defaults to 30 minutes |
| `Files__SignedUrlHours` | Lifetime of signed viewer/download URLs; defaults to one hour |
| `Cors__AllowedOrigins__0` | First allowed client origin; add further origins with `__1`, `__2`, etc. |
| `Seed__AdminEmail` / `Seed__AdminPassword` | Optional initial administrator, created only when both values are set |

For example, configure `Database__Provider=SqlServer` and a SQL Server `ConnectionStrings__Default` to use SQL Server. The initial migration supports both providers; verify generated migration scripts when adding future provider-specific schema changes.

Authentication uses 30-minute bearer tokens and has no refresh-token flow. Tokens are held in browser `sessionStorage`. Password reset is usable locally: Development responses include a reset token. A production email delivery provider is not configured, so password reset requires adding one before production use.

## Client

The client defaults to `http://localhost:5177`. Override this with `VITE_API_URL` in `client/.env` if the API uses another address. Configure `Cors__AllowedOrigins__0` to match the browser origin when deploying.

## Tests

```sh
dotnet test api/SpareShare3d.slnx
```

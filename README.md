# SpareShare3d

3D model sharing focused on 3D printing for home repair.

## Projects

- [`api/`](./api/README.md) — .NET 10 API, EF Core persistence, JWT authentication, and local file storage.
- [`client/`](./client/README.md) — React 19 / Vite web client.
- [`SpareShare3d-server/`](./SpareShare3d-server/README.md) — original Laravel backend retained for reference.

For local development, start the API and client in separate terminals:

```sh
dotnet run --project api/src/SpareShare3d.Api
cd client && npm install && npm run dev
```

The API listens at `http://localhost:5177`; its OpenAPI document and Scalar UI are available at `/openapi/v1.json` and `/scalar/v1` in Development. See the project READMEs for configuration and test commands.

## Azure demo deployment

The project can be deployed with the following free-tier services:

- Azure Static Web Apps (Free) for the React client.
- Azure App Service (F1) for the .NET API.
- Azure SQL Database (Free tier) for persistent application data.
- Local App Service storage for demo uploads. Uploads may be lost after a restart or deployment.

### Azure resources

Create:

1. A resource group.
2. A logical SQL server and a new Azure SQL Database using the free tier with `AutoPause` when the free limit is reached.
3. A Linux App Service plan using the `F1` tier and an App Service for the API.
4. A Static Web App using the `Free` tier.

Allow the App Service to reach Azure SQL by enabling **Allow Azure services and resources to access this server** in the SQL server firewall settings. This is suitable for a demo; a production deployment should use private networking or a more restrictive firewall.

### App Service configuration

Configure these application settings in the API App Service:

```text
Database__Provider=SqlServer
ConnectionStrings__Default=<Azure SQL connection string>
Auth__SigningKey=<random secret of at least 32 bytes>
Auth__Issuer=SpareShare3d
Auth__Audience=SpareShare3d.Client
Cors__AllowedOrigins__0=https://<your-static-web-app>.azurestaticapps.net
ASPNETCORE_ENVIRONMENT=Production
```

The SQL connection string must include the database name and credentials. Do not commit any of these values.

### GitHub Actions

The repository includes deployment workflows for the API and client. Configure these GitHub repository settings:

| Type | Name | Value |
| --- | --- | --- |
| Secret | `AZURE_WEBAPP_PUBLISH_PROFILE` | Publish profile downloaded from the API App Service |
| Secret | `AZURE_STATIC_WEB_APPS_API_TOKEN` | Deployment token from the Static Web App |
| Variable | `AZURE_API_APP_NAME` | API App Service name |
| Variable | `VITE_API_URL` | `https://<api-app>.azurewebsites.net` |

Push to `main` or run each workflow manually. The API applies EF Core migrations and seeds categories during startup.

Before creating a public demo, set a strong admin password with `Seed__AdminEmail` and `Seed__AdminPassword` in App Service settings. Remove those settings after the account has been created. Use `AutoPause` rather than `BillOverUsage` to avoid charges after the free SQL allowance is exhausted, and configure an Azure budget alert.

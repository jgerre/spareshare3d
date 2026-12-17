# Proposed .NET 10 Architecture

## Goals and non-goals

Build a maintainable learning API that preserves the React-facing business contract, is easy to run locally, and has a straightforward path to Azure. Keep the system small: one ASP.NET Core API, one relational database, and persistent object storage for uploaded files. Avoid introducing a message broker, microservices or a large Clean Architecture solution without an implemented feature that needs them.

This is a target proposal. The existing behavior is documented in `PROJECT_ANALYSIS.md`; the React contract and JWT implications are in `REACT_COMPATIBILITY_REPORT.md`. No implementation code is included in this design phase.

## Proposed solution structure

```text
api/
  SpareShare3d.sln
  src/
    SpareShare3d.Api/              HTTP endpoints, auth, OpenAPI, DI, configuration
    SpareShare3d.Core/             domain types and focused business rules
    SpareShare3d.Infrastructure/   EF Core, Identity, file storage, email adapters
  tests/
    SpareShare3d.UnitTests/
    SpareShare3d.IntegrationTests/
```

Start with these projects only if the boundaries help the learner understand code ownership. An even simpler first vertical slice can keep API/domain/persistence in one project and tests in a second; split `Core`/`Infrastructure` when the domain or adapters become large enough to benefit. Do not create a project per feature.

### Responsibility boundaries

- **API:** route groups/controllers, request/response DTOs, authorization policies, HTTP error mapping, OpenAPI/Scalar and health endpoints.
- **Core:** entities/value constraints and business decisions such as who may rate a model or what public status means. No ASP.NET or EF dependency.
- **Infrastructure:** `ApplicationDbContext`, Identity stores, migrations, query implementations, local/Azure blob storage adapters and reset-email adapter.
- **Tests:** unit tests for business rules; integration tests drive the real HTTP pipeline and persistence.

Use Minimal APIs for straightforward resource endpoints when route handlers remain clear. Use controllers for complex multipart/format-specific endpoints or when grouping filters and actions improves discoverability. Do not mix styles arbitrarily; choose per resource group and keep shared behavior in services/filters.

## Technology choices

| Technology | Proposed use | Why it fits this project | Alternative and trade-off |
|---|---|---|---|
| ASP.NET Core 10 / C# latest stable supported by .NET 10 | HTTP host and API | Current long-term-support platform and the learning goal. | Older target frameworks extend support window only if the actual environment cannot use .NET 10. |
| EF Core 10 | Relational persistence and migrations | Strong .NET convention, LINQ queries, Identity integration, SQLite/SQL Server providers. | Dapper/handwritten SQL gives control but adds mapping and migration work; not needed here. |
| ASP.NET Core Identity | Account/password management, role/claims | Provides password hashing, user management and recovery primitives rather than custom auth storage. | External identity provider is appropriate for public production systems with SSO/MFA needs, but adds setup and cost. |
| JWT bearer access token | API authorization as requested | Works across origins and non-browser API consumers; enables stateless access validation. | Identity application cookies fit this browser SPA better and simplify refresh/CSRF/session revocation. JWT adds lifecycle and token-storage complexity. |
| Microsoft.AspNetCore.OpenApi + Scalar | OpenAPI document and interactive dev docs | Uses modern first-party OpenAPI integration and a focused UI without legacy Swagger generator conventions. | A generated client or external docs platform may be useful later; Scalar is adequate for this learning API. |
| FluentValidation | Request DTO rules | Keeps multi-field validation readable and testable; integrate validation explicitly with endpoint execution. | Data annotations are simpler for a few basic rules; avoid using both for the same rules without a clear boundary. |
| Serilog | Structured console logging and optional Azure sink | Consistent structured events, useful for learning and production diagnostics. | Built-in logging is sufficient for a tiny app; Serilog is chosen because it is explicitly requested, not because it is required. |
| ASP.NET Core Health Checks | `/health` readiness/liveness checks | Host and deployment platforms can confirm process/database readiness. | A plain status endpoint is insufficient once DB/storage dependencies affect readiness. |
| xUnit | Unit and integration test framework | Common .NET test framework and explicitly requested. | NUnit/MSTest offer similar capabilities; avoid mixing frameworks. |

Use UTC timestamps, cancellation tokens for request-bound I/O, async EF/file operations, and strongly typed configuration options. Keep exceptions visible through centralized problem-details/error handling and structured logs; don't convert storage/database failures into successful-looking empty responses.

## API surface and compatibility

Retain `/api/v1` and the existing method/route names initially. Define explicit DTOs rather than serializing EF entities. Preserve JSON envelopes, pagination, nullable fields, numeric public IDs, status strings and `is_admin` described in the compatibility report. Use centralized validation/error responses while retaining the client's expected `message` and `errors` properties or deliberately update the client.

Use authorization policies for:

- authenticated users creating uploads and ratings;
- owner-or-admin model/part modification and deletion;
- public visibility only for ready models;
- admin-only model listing/category administration;
- disallowing model owners from rating their own model.

The public profile DTO must never bind role/admin state. Identity roles/claims are the authorization source; `is_admin` is a read-only compatibility projection.

## Data model and relationships

Suggested entities:

- `ApplicationUser : IdentityUser<int>` plus display name and timestamps. Integer key keeps the API's current numeric user IDs. Confirm provider support and ID generation before finalizing.
- `Category`: ID, name, unique slug, description, sort order, timestamps.
- `Model`: ID, owner ID, category ID, title, description, status, download count, timestamps, optional preview object key.
- `ModelPart`: ID, model ID, name, file type, byte size, sort order, download count, source object key, optional preview key.
- `Ranking`: ID, model ID, user ID, rating, timestamps; unique index on `(ModelId, UserId)`.

Prefer `ModelPart` as the canonical file representation. Derive legacy model fields (`file_type`, `file_size`, `viewer_url`, `download_url`) from the first/aggregate part as required by the API instead of maintaining two sources of truth. If existing data is migrated, map `models.stl_path` into an initial part and preserve ordering and preview association.

Use database foreign keys and indexes based on actual queries: category/status/created date for catalog filters; model/part sort order; unique normalized email; unique category slug; unique ranking pair. Make delete behavior intentional: category delete restricted while referenced; model/parts/rankings cascade only if that is approved; user deletion must be reviewed because cascading can erase content. Add concurrency handling for counters/updates where race behavior matters.

## EF Core and provider strategy

- Development provider: SQLite, stored in a gitignored local file (or in-memory DB for isolated tests).
- Production provider: Microsoft SQL Server provider to target Azure SQL.
- Keep provider conditionals in host/configuration and provider-specific migrations, not in application services.
- Maintain separate migration sets/snapshots for SQLite and SQL Server using the same model, and select the corresponding migrations assembly based on provider. Test both migration paths in CI. A single migration folder is not automatically portable between providers.
- Do not switch providers by editing source code; select via environment configuration and validate required connection strings on startup.
- Avoid provider-specific SQL in core queries. Check SQL Server translation, case/collation behavior, date/decimal types, generated identity keys, filtered indexes and max string lengths explicitly.
- Database migrations should be deployed as a controlled release step with backups and reviewed scripts for production, not run concurrently by every app instance.

### SQLite versus Azure SQL

SQLite is a convenient embedded local database: no server installation, fast reset, easy tests. It has different concurrency, type, collation and SQL feature behavior; it is not a guarantee of SQL Server correctness.

Azure SQL is a managed SQL Server-compatible database, reducing server maintenance and fitting .NET/EF Core well. It is not the same as a local file: network latency, connection/security setup, collation, resource limits and backups matter. The advertised SQL Database free offer is subject to account/region/usage eligibility and quotas that may change; verify current Azure terms before relying on zero cost. Set budgets/alerts and ensure the deployment handles quota exhaustion.

## File storage and upload design

Define an application-level storage adapter that accepts streams and metadata:

- local filesystem implementation for development/tests;
- Azure Blob Storage implementation for deployed model files and previews.

Store object keys and metadata in SQL, never the large file contents. Use generated storage names rather than trusting client paths. Validate extension, content structure and size server-side. Stream uploads and downloads instead of buffering entire files in memory. Add safe content types, attachment names, cancellation, and cleanup when DB writes fail.

Make downloads compatible with the SPA's direct links. Since an in-memory JWT cannot accompany an anchor, `<img>` or Three.js request, choose and document one: public assets for public models, expiring signed Blob URLs, or a frontend authenticated-fetch/object-URL flow. Ensure unpublished model assets remain protected. Avoid exposing a durable Blob account key or long-lived SAS token.

The existing 100 MiB limit is an end-to-end requirement only if the host, reverse proxy, multipart parser and storage support it. Azure Blob direct-to-client uploads could later reduce API bandwidth, but signed upload URLs add security and retry complexity; start with API streaming unless measured scale justifies direct uploads.

## Authentication design and React impact

Use Identity for accounts, password hashing, reset token lifecycle and roles. Issue short-lived JWT access tokens with issuer/audience/signing key from environment-managed secrets. Validate issuer, audience, expiry and signing key. Keep signing keys out of repository and rotate through a deliberate process.

Browser token handling is a key unresolved design choice:

- Preferred browser pattern if JWT is mandatory: short-lived access token in memory plus rotated refresh token in an `HttpOnly`, `Secure`, appropriately `SameSite` cookie; refresh/logout endpoints; revoke/rotate refresh tokens; strict CORS origin allowlist and CSRF protection for cookie-authenticated refresh.
- Simpler alternative: ASP.NET Identity application cookie for the SPA, retaining credentialed requests and CSRF controls. This better matches the current React design but is a departure from the requested JWT choice.
- Do not persist long-lived access/refresh tokens in `localStorage`.

Direct file links must be designed separately from API bearer auth as described above. Password-reset email requires a real mail provider in deployment; local development can log mail or use a developer mail catcher. Avoid account enumeration in reset responses and rate-limit auth operations.

## OpenAPI, Scalar, validation and errors

- Register `Microsoft.AspNetCore.OpenApi`; use endpoint metadata/XML docs to describe operations and schemas.
- Map OpenAPI in development and map Scalar against that document. Do not expose detailed docs or diagnostics publicly unless intended.
- Add OpenAPI security metadata for bearer access, upload multipart schemas, standard response codes and examples.
- Use FluentValidation for request DTO rules. Preserve existing constraints such as title max 160, description max 5000, valid existing category, page size max 50, rating 1–5, accepted extensions and file-size limits.
- Standardize error responses (prefer Problem Details with a compatibility adapter if required). Validation errors must remain actionable to the current `apiErrorMessage` helper.
- Treat the checked-in Laravel OpenAPI file as a reference, not ground truth: it currently has a reset flow description that does not fully match the running controller behavior.

## Logging, health and diagnostics

Use Serilog structured console output with request correlation/trace IDs and useful fields (route, status, elapsed time). Do not log passwords, tokens, reset URLs, file contents or sensitive request bodies. Configure retention/collection at the hosting layer; an Azure Monitor integration should be added only if needed and its ingestion cost understood.

Provide liveness and readiness health checks. Readiness can verify SQL connectivity; storage checks should be non-destructive and not make every health poll expensive. Keep details/connection strings out of unauthenticated responses.

## Azure target

```mermaid
flowchart LR
    Browser[User browser]
    SWA[Azure Static Web Apps Free\nReact SPA]
    API[Azure Container Apps\nConsumption: ASP.NET Core API]
    SQL[Azure SQL Database\nFree offer if eligible]
    Blob[Azure Blob Storage\nmodel files and previews]

    Browser --> SWA
    Browser -->|HTTPS API / CORS| API
    API --> SQL
    API --> Blob
```

| Component | Purpose and cost notes |
|---|---|
| Azure Static Web Apps Free | Hosts React static assets; suitable for a learning/demo frontend. Free tier has feature/usage limits; validate custom-domain, bandwidth and environment needs. |
| Azure Container Apps Consumption | Runs ASP.NET in a container and can scale to zero for low-use demos. Cold starts are expected; replicas/resources and outbound/network usage can incur charges. A minimum replica improves latency but can create ongoing cost. |
| Azure SQL Database Free offer | Relational production target; usage is constrained by eligibility and current free limits. Confirm current offer, region, compute/storage quota, backup and overage behavior before provisioning. |
| Azure Blob Storage | Required for durable model/preview files if the API can scale/redeploy. Stored bytes, operations and bandwidth are billable; monitor size and egress. Local container storage is not a substitute. |

Do not add Redis, a queue service, Key Vault, Application Insights, Front Door or a separate worker as a default. Add each only when a specific requirement justifies its setup and cost. Production deployments should use managed secrets (for example platform secrets, or Key Vault if the operational need merits it), least-privilege SQL/storage identities where supported, TLS and budget alerts.

## Alternatives and enterprise differences

### Simplest practical learning solution

Single API project, a small EF Core model, SQLite local database, local file adapter, Identity, basic health checks, generated OpenAPI/Scalar and focused tests. Deploy the API as one container and use Blob Storage for deployed files. This is easiest to reason about and avoids premature microservices.

### Professional production evolution

Add dedicated integration/security testing, role governance, token rotation/revocation strategy, private file access with signed URLs, staged uploads, rate limits and abuse protection, managed identities, SQL backup/restore drills, structured telemetry, database deployment pipeline, resiliency/timeouts, quota/cost alerts, vulnerability updates, disaster recovery and documented SLOs. Consider a background queue for expensive previews only when that pipeline is implemented and operationally justified.

### Why the proposed middle ground fits

The project is explicitly for learning and demos, so a single API and relational database are appropriate. The app already needs file persistence, authentication and multiple endpoints, so those boundaries should be real rather than placeholders. Avoid extra services until usage or a concrete feature requires them.


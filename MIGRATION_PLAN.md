# Migration Plan

## Purpose and guardrails

This plan sequences the Laravel-to-.NET migration while keeping the Laravel application as the business-requirement reference and the React app compatible wherever possible. The immediate prerequisite is the analysis phase: `PROJECT_ANALYSIS.md`, `REACT_COMPATIBILITY_REPORT.md`, this plan, and `ARCHITECTURE.md` are created before .NET implementation.

Do not port Laravel classes one-for-one. Preserve tested behavior and public API contracts, not framework patterns. Keep changes small, reviewable, and covered by tests. A running .NET API must not be treated as production-ready until auth, uploads, migrations, deployment configuration and data/file cutover are verified.

## Current observed baseline

- Backend: standalone Laravel 13 API at `SpareShare3d-server/`, PHP 8.3+.
- Frontend: React SPA at `client/`.
- Target folder: `api/`, currently empty.
- Current DB configuration: MySQL. Current Laravel test DB: in-memory SQLite.
- Current auth: Sanctum stateful cookie sessions + CSRF; the proposed target calls for ASP.NET Identity + JWT, which requires client auth work.
- Current model/part files: local Laravel public disk; no automated transfer exists.
- Core behaviors: account/profile, admin flag and category management, model/part upload/view/download, search/pagination, ratings, ownership and moderation visibility.

## Work sequence

### Phase 0 — Analysis (complete before implementation)

1. Inspect Laravel routes, models, validation, authorization, storage, config, migrations and feature tests.
2. Inspect React routes, API hooks/types, auth, uploads, viewer, errors and deployment configuration.
3. Create and review the four prerequisite documents.
4. Confirm unresolved decisions before implementation: token/refresh design; direct file URL access; category deletion semantics; upload completion/retry; database migration scope and cutover.

**Exit criteria:** documents represent observed behavior and clearly label proposals. No .NET implementation has been generated.

### Phase 1 — Contract and domain decisions

1. Freeze the endpoint inventory and resource/validation/error shapes from the compatibility report.
2. Decide integer Identity IDs versus a numeric public-ID mapping.
3. Decide JWT access/refresh flow and public/signed/authenticated file delivery.
4. Define canonical .NET model/part schema and how legacy `models.stl_path` data maps to parts.
5. Decide whether this is a greenfield learning app or a data-preserving replacement. Do not promise existing-account/file migration until source DB and storage access are confirmed.

**Deliverable:** approved endpoint/auth/storage/database decisions, then update docs if the decisions diverge from proposals.

### Phase 2 — Solution skeleton and developer workflow

1. Create a .NET 10 solution under `api/` with an API project and focused test project.
2. Add only necessary dependencies: EF Core providers, Identity, JWT bearer support, OpenAPI/Scalar, FluentValidation, Serilog and health checks.
3. Configure local SQLite and environment-based configuration; keep secrets out of source control.
4. Add a minimal `/health` endpoint and development-only Scalar/OpenAPI.
5. Document exact local setup and commands before adding domain features.

**Exit criteria:** clean clone can restore/build/test/run locally; no business endpoint is claimed complete.

### Phase 3 — Persistence and domain

1. Implement Identity user mapping, categories, models, parts and rankings.
2. Define keys, constraints, indexes, decimal/average behavior, delete rules and status values.
3. Add idempotent category seed data; do not seed a publicly known administrator password.
4. Create and test provider-specific EF migrations for SQLite and SQL Server.
5. Add repository/query logic only where it simplifies application behavior; avoid recreating thin Laravel interfaces without need.
6. Build a deliberate legacy data/file mapping if preserving existing data is in scope.

**Exit criteria:** migrations apply from an empty database on both providers; domain and persistence integration tests pass.

### Phase 4 — Read-only catalog vertical slice

1. Implement category listing, public model listing/search/sort/pagination, random/top/trending and model detail.
2. Add DTO mappings matching React's envelopes and field names, including model/part URLs.
3. Implement public readiness filtering and owner/admin visibility rules.
4. Add API integration tests comparing exact response contract and filtering.
5. Point a local React build at the .NET API for the public browse/detail flow.

**Exit criteria:** core public React pages work with the .NET API without UI changes other than explicit configuration.

### Phase 5 — Authentication and authorization

1. Implement ASP.NET Identity with an integer user key or a numeric public identifier.
2. Implement the agreed JWT access/refresh lifecycle, throttling, password reset and logout/revocation behavior.
3. Keep `is_admin` in the response but manage actual authorization through a role/claim.
4. Enforce owner/admin policies server-side for model/part writes and unpublished content.
5. Update the React client auth transport and test expiry, reload, logout, CSRF/CORS (where applicable) and admin checks.

**Exit criteria:** browser auth works in local and production-like cross-origin setup; no public endpoint can assign admin.

### Phase 6 — Storage and upload lifecycle

1. Implement local filesystem storage for development and Azure Blob-compatible storage abstraction for production.
2. Stream upload/downloads; enforce server-side size, extension and format checks, and safe file names.
3. Support STL/OBJ/GLTF/GLB and optional previews/parts; maintain `viewer_url` and `download_url` usability.
4. Define a coherent multipart status/retry/cleanup flow and update React only where behavior changes.
5. Handle download counts, ZIP behavior for multiple parts and deletion cleanup.
6. Test large files, malformed files, interrupted uploads, unavailable storage and authorization.

**Exit criteria:** supported file formats complete an upload/view/download cycle; no file operation depends on container-local production persistence.

### Phase 7 — Remaining API features

Implement profile updates, ratings, user submissions, model updates/deletes and admin model/category operations. Preserve uniqueness, deletion restrictions and HTTP status codes. Add endpoint-level tests as each feature lands.

**Exit criteria:** compatibility checklist passes for all API routes, and frontend behavior is reviewed where needed.

### Phase 8 — CI, deployment and cutover preparation

1. Add GitHub Actions for .NET build/tests and React build/tests/lint; make PR checks required before deployment.
2. Add separate backend/frontend deployment workflows after environment/secrets and hosting are provisioned.
3. Deploy the backend to a low-cost Azure Container Apps Consumption setup (scale-to-zero for demos), React to Static Web Apps Free, data to Azure SQL Free (subject to current offer limits), and required file bytes to Blob Storage.
4. Configure CORS, origin URLs, secrets, database migration execution and health checks per environment.
5. Validate cost/quotas and cold-start behavior in the selected region/account; never assume a free tier is unlimited.
6. If replacing live Laravel data, stage a database and file migration, verify row/file counts and hashes, test rollback, then switch the SPA API URL.

**Exit criteria:** deployed smoke tests pass and rollback/recovery is documented. Keep Laravel available until the cutover is explicitly accepted.

## Testing strategy and release gates

- **Unit tests (xUnit):** validation rules, rating/average logic, mapping, status transitions, authorization decisions where separated from ASP.NET middleware.
- **Integration tests:** real ASP.NET pipeline, SQLite database, Identity/JWT, representative route responses, pagination/filtering, multipart forms, file downloads, errors and authorization.
- **Provider tests:** apply migrations and execute representative query suite against SQLite and SQL Server; SQLite success alone is not SQL Server proof.
- **Client checks:** `npm run build`, `npm run lint`, API contract tests, plus browser verification for auth and direct file access.
- **Operational checks:** `/health`, structured logs, configuration validation, CORS origins, upload limits, Blob persistence and SQL migration ordering.
- **PR/release:** branch from `develop` (or the team's chosen stable base), make focused feature branches, review contract changes, run checks, merge via PR, deploy to a test environment, then promote deliberately. Do not deploy from arbitrary feature branches.

## Main migration risks

1. Auth architecture forces changes to the SPA; using JWT without solving refresh and direct file access is incomplete.
2. Existing files are not inside MySQL and require a separate transfer/mapping plan.
3. Multi-request uploads can leave partial state; the replacement must not hide this from users.
4. MySQL/SQLite/SQL Server differences can alter constraints, comparisons and migrations.
5. Existing Laravel OpenAPI docs may not exactly describe runtime behavior; tests and code are the authority.
6. Cloud hosting local disk is not durable; uploads require object storage.
7. Scope is deliberately phased; queues, moderation pipelines, background previews and extra Azure products should be added only when implemented requirements justify them.

## Rollback and migration approach

For an initial learning build, use a greenfield .NET database and keep Laravel intact. For a live replacement, use expand-and-contract: provision target schema/storage, copy and verify data/files, run both APIs in a controlled period if practical, switch the SPA API configuration, monitor, and retain a tested rollback path. Do not run irreversible schema/file cleanup in the same step as cutover.


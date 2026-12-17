# Project Analysis

## Scope and evidence

This report describes the checked-in Laravel API and React client as they exist today. The Laravel code is the source of business behavior; recommendations for the .NET replacement are proposals, not claims about the existing implementation.

Inspected areas include `SpareShare3d-server/routes`, `app/Models`, `app/Http`, `app/Services`, `app/Repositories`, `app/Policies`, database migrations and seeders, `config`, Laravel tests and OpenAPI documentation, plus `client/src`, its API types and package configuration.

## Executive summary

SpareShare3d is a versioned REST API and separate React SPA for publishing and browsing 3D-printable models and replacement parts. Users register, create model records, upload one or more 3D files and preview images, and rate models. Owners can manage their own submissions; admins can manage categories and remove any model.

The backend is Laravel 13.17+ with PHP 8.3+, Eloquent and MySQL in the sample configuration. Tests run on in-memory SQLite. The client is React 19, TypeScript, Vite, Axios, TanStack Query, React Router and Three.js. The backend currently authenticates browser requests with Laravel Sanctum's stateful session cookies and CSRF protection; it does not use JWT for the SPA.

The `api` directory is empty. No .NET implementation has been created. This analysis phase does not create implementation code.

## Existing architecture

```text
React SPA (Vite, :5173)
  ├─ Axios + TanStack Query
  ├─ BrowserRouter pages and components
  └─ Three.js model viewer and browser-generated thumbnails
             │ HTTP + credentialed Sanctum session / CSRF
             ▼
Laravel API (PHP 8.3+, Laravel 13, :8000; /api/v1)
  ├─ Routes → controllers → requests/resources
  ├─ Services → repository interfaces → Eloquent repositories
  ├─ Eloquent models, policies, auth/session middleware
  ├─ MySQL configured locally; SQLite used by automated tests
  └─ Local public filesystem for model/preview files
```

### Backend components

| Concern | Current implementation |
|---|---|
| Routing | Versioned routes in `SpareShare3d-server/routes/api.php`; auth and admin route groups use Sanctum and the `can:admin` gate. |
| Controllers | Seven API controllers for auth, categories, models, model files, parts, rankings, and user profile/uploads. |
| Input validation | Laravel Form Requests for auth, model filters, profile, ranking and file uploads; category administration validates inline. |
| Response mapping | JSON Resources expose explicit user, category, model, model-part and ranking shapes. Paginated collections use Laravel pagination links and metadata. |
| Business services | Auth, user, category, model, ranking and file operations are separated into services. |
| Persistence | Four repository interfaces and Eloquent implementations; Eloquent models define relations. Some simple category/admin behavior remains in controllers. |
| Authorization | `ModelPolicy` governs viewing, editing, deleting and rating. An `is_admin` gate governs category administration and admin model listing. |
| Authentication | Sanctum stateful browser session, session regeneration on login/register, CSRF-cookie initialization before mutations, and password reset notifications. Auth routes are throttled to 10 requests/minute per normalized email/IP key. |
| Files | Files are written to Laravel's local `public` disk in `storage/app/public/models/...`; `storage:link` exposes public URLs. Uploads accept STL, OBJ, GLTF and GLB, up to 100 MiB. Preview images accept PNG/JPG/JPEG/WEBP, up to 10 MiB for whole-model previews and 5 MiB for part previews. |
| Async work | Database queue tables and queue configuration exist, and the README suggests running a worker. No application job, scheduled task, or dispatch use was found in the inspected `app`/`routes` code. `BLENDER_BINARY` is configured/documented, but the currently inspected upload path does not dispatch a preview-rendering job. |
| OpenAPI | A checked-in OpenAPI 3.1 file exists at `SpareShare3d-server/docs/openapi.yaml`. It is not generated from the running app and has at least one inconsistency with implementation behavior (see risks). |
| Tests | PHPUnit 12 and Laravel feature tests cover auth, catalog, uploads, parts, rankings, profile and admin behavior; test configuration uses SQLite `:memory:`. A `.NET` test suite does not exist. |

### Domain model and relationships

| Entity | Important fields and behavior | Relationships / constraints |
|---|---|---|
| User | Name, unique email, password hash, verification timestamp, `is_admin` boolean (false by default), timestamps. Password and remember token are hidden from serialization. | Has models and rankings. Registration/profile validation caps name at 80 characters and email at 254. Admin is not accepted from public profile input. |
| Category | Name, unique slug, nullable description, unsigned 16-bit sort order, timestamps. | Has models. Deletion is rejected with HTTP 409 while models still reference it. |
| Model | Owner/category IDs, title, description, nullable primary file/preview paths, file type and size, status, download count, timestamps. | Belongs to User and Category; has rankings and ordered parts. Category deletion is restricted; owner deletion cascades in the current schema. |
| ModelPart | Parent model, name, stored file path/type/size, optional preview path, sort order and download count. | Belongs to Model; model deletion cascades. Ordered by sort order then ID. Existing model files were backfilled into this table by the parts migration. |
| Ranking | Model/user IDs, integer rating and timestamps. | Belongs to Model and User; unique `(model_id, user_id)` constraint means a user's next rating replaces their previous one. |

Model status values accepted by filters and returned to the frontend are `draft`, `processing`, `ready`, `rejected` and `failed`. Public catalog queries include only `ready` models. Owners/admins can see non-ready models via their own/admin views. Current uploads can set a model to `ready`; do not infer a review/processing pipeline from the status vocabulary alone.

### API capability inventory

All application endpoints are under `/api/v1`; Sanctum's CSRF bootstrap is `/sanctum/csrf-cookie`.

| Capability | Routes / behavior |
|---|---|
| Authentication | Register, login, logout, current user, forgot password, reset password. Login/register establish a session; logout returns 204. |
| Catalog | List categories; list a category's ready models; list/search/filter/sort ready models; fetch one model; fetch a bounded random selection. |
| Model lifecycle | Authenticated users create a model record, edit or delete their own models; admins may also delete/edit according to policy. Owner/admin model views include non-ready statuses. |
| Files and parts | Upload/replace a main model file or preview; upload/delete parts; serve a viewer file; download one part or model. A multi-part model download is packaged as ZIP when `ZipArchive` is available. Model and part download counters are incremented. |
| Ratings | Authenticated non-owners can set/update a 1–5 rating. Public top-rated and trending lists are available. |
| User | Read/update current profile and list the current user's uploads. |
| Admin | List all models and create/update/delete categories. Category slugs are generated from names and must be unique. |

Model list filters include category, search, sort (`latest`, `popular`, `rating`), page size (default 18, maximum 50), and an optional status filter for owner/admin listings. Random/top/trending limits are bounded at 30 by validation; the top list defaults to 20 and random/trending defaults are used by the client as 12.

Model/file validation and behavior that should be treated as business requirements:

- Model title: required, at most 160 characters; description: required, at most 5,000.
- Category must exist. Registration requires name (max 80), valid unique email (max 254), password (8–255 characters) and confirmation.
- Ranking must be an integer from 1 through 5; owners cannot rate their own model.
- STL/OBJ/GLTF/GLB extensions are accepted, and the backend performs format-specific content checks rather than relying only on the extension.
- GLTF resources must be embedded as data URIs; GLB header/chunk fields are checked; STL and OBJ content receive basic structural checks.
- Multi-part upload is a sequence of API requests after model creation, not one atomic transaction. A later failed request may leave a model and earlier uploaded parts in place.
- The frontend treats whole-item preview upload as optional and continues after its failure.

## React client analysis

### Client architecture

- `client/src/App.tsx` maps BrowserRouter paths to discover, category, model, upload, profile, admin, login, registration and password-reset pages.
- `client/src/api/client.ts` creates one Axios client with `VITE_API_URL` (defaults to `http://localhost:8000`), `withCredentials: true`, XSRF support and JSON `Accept`.
- `client/src/api/queries.ts` owns TanStack Query hooks and REST calls. Queries use stable keys; successful mutations invalidate affected catalog/profile/admin queries.
- `client/src/api/types.ts` expresses the Laravel response contract, including `data` envelopes, paginated Laravel-style responses, numeric IDs, `is_admin`, statuses and model/part URL fields.
- The upload page generates thumbnails in the browser, processes whole-item images, then creates the model and uploads part files sequentially as `FormData`.
- Three.js viewer and model-color helpers handle STL/OBJ/GLTF/GLB display; `ModelPage` uses server-provided viewer/download URLs.
- Authentication state comes from `/api/v1/auth/me`; a 401 is represented as an unauthenticated user. There is no client-side bearer-token storage or Authorization header.
- API errors are displayed from Laravel's `message` and first validation error. Some optional preview upload failures are logged or intentionally ignored; a required part upload failure aborts the upload flow.

### React-facing contract that a replacement must preserve

The following are compatibility requirements unless the client is deliberately changed:

1. Keep `/api/v1` routes and HTTP methods. Return JSON with the same `data` envelopes for singular/resources and the same pagination structure (`data`, `links`, `meta`) for lists.
2. Keep field names such as `category_id`, `file_type`, `file_size`, `average_rating`, `ratings_count`, `preview_url`, `viewer_url`, `download_url`, `models_count`, and `is_admin`.
3. Keep numeric user/category/model/part IDs, status values, route/query names, and the model/part response relationships.
4. Preserve route-level access rules and HTTP outcomes: 401 unauthenticated, 403 forbidden, 404 missing resource, 409 category cannot be deleted while used, 422 validation failure, and 204 delete/logout.
5. Continue accepting multipart `file`, `preview`, and optional `name` fields and stream model downloads with usable content headers. The SPA directly navigates to `viewer_url`/`download_url` and loads preview URLs as images.
6. Preserve model selection and sort/filter semantics; ordinary catalog endpoints must not expose draft/rejected/processing models.
7. Keep credentialed CORS configured for the deployed SPA/API origins and support error payloads the client can interpret.

### Frontend changes if the target uses JWT

The requirement specifies ASP.NET Identity plus JWT, but the current client is cookie/CSRF based. Keeping the API contract does **not** make these auth transports interchangeable. The client will need a reviewed auth change:

- Decide how the access token is acquired, renewed, and attached as `Authorization: Bearer ...`; update Axios and `useCurrentUser`.
- Remove Sanctum-specific `/sanctum/csrf-cookie` bootstrap and `withXSRFToken` for bearer-authenticated API mutations. Keep credentialed cookies only if a separate refresh cookie is used.
- Do not put long-lived bearer or refresh credentials in `localStorage`. A practical browser design is a short-lived access token kept in memory plus a rotated, `HttpOnly`, `Secure` refresh cookie, with explicit login/refresh/logout endpoints. This adds cross-origin cookie/CORS and CSRF design work; an Identity application-cookie approach is a simpler compatibility alternative if JWT is not mandatory.
- Ensure direct viewer/download navigation remains possible: browser `<a href>` requests cannot attach the SPA's in-memory bearer token. Either keep those resources public where business rules permit, use short-lived signed URLs, or change the client to fetch authenticated blobs and create object URLs. This is a key design decision before implementation.
- Continue mapping Identity's roles/claims to the existing `is_admin` JSON property. Use an integer Identity key or an explicit numeric public identifier to avoid breaking the client's `ApiUser.id: number`.

## Data, storage and configuration

- `SpareShare3d-server/.env.example` currently selects MySQL on port 3306, local public filesystem storage, database sessions/cache/queues, local log mail, and localhost SPA origins. AWS/S3 configuration is present in `config/filesystems.php` but not selected by default.
- Database migrations define users/password reset tokens, categories, models, rankings, model parts and framework tables for Sanctum tokens, sessions, cache and queues.
- Only `CategorySeeder` is called by `DatabaseSeeder`; it idempotently seeds eight categories. There is no seeded demo account/model data in the inspected seeder.
- Uploaded files are distinct from database records. A SQL migration alone cannot migrate or preserve file bytes. Model deletion removes the local model directory, while part deletion removes its files explicitly.
- Laravel tests use SQLite independently of the MySQL development configuration. The .NET plan should keep provider-specific details out of business services and explicitly validate both providers.

## Technical debt and modernization opportunities

These are observations for prioritization, not reasons to copy the existing design:

1. **Duplicated file metadata:** `models` retains primary-file columns while `model_parts` also represents the primary file. This supports older/single-file behavior and is useful for compatibility, but creates synchronization and migration complexity. The new design should choose one canonical representation and preserve legacy API fields as projections.
2. **Local public storage:** the current filesystem is easy to run locally but does not provide durable shared file storage across stateless cloud instances. Production needs object storage and a storage abstraction; a database must not contain large model-file bytes.
3. **Multi-request upload workflow:** model creation, optional preview and one or more part uploads are not atomic. A failed transfer can leave a partial submission. The replacement should make its state/retry semantics explicit and use compensating cleanup or a staged upload workflow rather than pretending the requests form one transaction.
4. **Thin service/repository indirection:** multiple service and repository layers contain mostly forwarding logic. Do not reproduce every interface in .NET by default. Keep EF Core behind focused application services when they provide testability or transaction boundaries.
5. **Status/process ambiguity:** status values include `processing`, but no app job or dispatch was found in this checkout. Either implement a real status transition workflow or keep status changes limited to supported operations.
6. **Static API description drift:** `docs/openapi.yaml` describes reset-token data in a way that does not match the controller's generic response and notification flow. Generate/validate the new OpenAPI document from endpoint metadata and contract tests.
7. **Public URL assumption:** `preview_url` is built from the public disk. Viewer/download endpoints authorize access, but public-disk image URLs are directly addressable. The .NET design should explicitly decide whether preview assets are public or require authorization.
8. **Legacy framework tables/configuration:** Sanctum's personal access token table is present while the inspected SPA uses stateful sessions. Queue/cache/session configuration is available, but not every configured facility is used by application features.
9. **Folder/documentation drift:** the Laravel README refers to a sibling client named `model-share-client`, while the checked-out folder is `client`. New root documentation should use the actual paths and explain the two-app setup.
10. **SQLite/SQL Server differences:** the existing SQLite test setup does not prove equivalent behavior on MySQL or Azure SQL. Provider-specific migrations, collation, generated keys, query translation and file paths require explicit tests in the target.

## Migration risks and decisions needed

| Risk | Why it matters | Mitigation in the migration |
|---|---|---|
| Auth transport mismatch | Sanctum session/CSRF is not compatible with JWT bearer auth without client/API changes. | Freeze login/session/refresh/logout contract and token transport before implementing auth; update React intentionally and test browser refresh/navigation. |
| Direct links vs bearer tokens | The SPA follows returned file URLs using `<img>` and `<a>`; those requests cannot use an in-memory bearer token. | Decide public assets vs signed URL vs authenticated blob fetch before implementation. |
| Existing file data | Database migration will not transfer uploads, previews or directory layout. | Inventory file store, write a manifest/verification approach, copy to Blob Storage, and test old/new URL mapping before cutover. |
| Database migration | MySQL, SQLite and SQL Server differ in types, collations, constraints and migrations. | Define authoritative schema, EF migration strategy per provider, test SQLite and SQL Server migrations, and plan staged data conversion. |
| API contract drift | Field casing, envelopes, pagination, status values and error shapes are consumed throughout React. | Add contract/integration tests before replacing endpoints; keep adapter/DTO mappings explicit. |
| Large uploads | 100 MiB uploads are subject to browser, proxy, app host, multipart and storage limits; multi-part uploads can partially succeed. | Set and test limits end-to-end, stream files, validate content, support retry/cleanup, and show per-file progress/errors. |
| Admin/account bootstrap | Admin status must never be granted from public registration/profile payload. | Use Identity roles/claims and a documented controlled bootstrap; no default production credentials. |
| Availability and cutover | Serving SPA from Azure Static Web Apps and API from a separate origin makes CORS/cookie settings and URLs deployment-dependent. | Configure explicit environments/origins, secrets and health checks; test production-style domain/auth topology early. |
| Scope creep | The requested stack includes many technologies not currently needed by the small API. | Implement the smallest working vertical slice and defer queues, elaborate Clean Architecture or extra Azure services until a concrete feature needs them. |

## Existing test coverage to preserve

Laravel feature tests cover registration/session auth and password reset, catalog filters/random/category listing, valid and invalid uploads, multipart downloads and counters, profile updates, ratings/top/trending, ownership rules, and admin permissions/category operations. These tests are useful as behavioral references but will not run against the .NET implementation. Port the behavior into .NET unit/integration tests with explicit API contract assertions.


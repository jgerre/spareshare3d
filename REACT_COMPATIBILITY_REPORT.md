# React Compatibility Report

## Summary

The React application is a standalone SPA in `client/`. Its API compatibility surface is concentrated in `client/src/api/client.ts`, `client/src/api/queries.ts` and `client/src/api/types.ts`; pages use the response fields and server-generated URLs directly.

The catalog/content contract can largely remain unchanged if the new API preserves paths, payloads, response envelopes, field names and access behavior. Authentication cannot remain unchanged if the requested .NET implementation uses JWT: the existing React app uses Sanctum session cookies and CSRF tokens, so an auth-client change is required.

## Frontend inventory

| Area | Current behavior |
|---|---|
| API origin | `VITE_API_URL`; defaults to `http://localhost:8000`. |
| HTTP client | Axios, `Accept: application/json`, `withCredentials: true`, `withXSRFToken: true`. |
| Auth | `GET /api/v1/auth/me`; 401 maps to `null`. Mutations first call `/sanctum/csrf-cookie`. Login/register/logout, forgot/reset password are API calls. Session state is invalidated via TanStack Query. |
| Data/query state | TanStack Query v5; default 45-second stale time, one query retry, no refetch on focus. The hooks in `api/queries.ts` centralize requests and cache invalidation. |
| Routing | React Router routes for home, categories/category detail, model detail, upload, profile, admin, login, register, forgot/reset password and fallback. |
| Types | TypeScript interfaces in `api/types.ts`; numeric IDs, `is_admin`, literal file/status types, response envelope and Laravel pagination contract. |
| Upload | Browser image optimization and Three.js thumbnail generation; create a model then sequentially POST `FormData` for parts and optional previews. Maximum client-side part size is 100 MiB and accepted extensions are STL/OBJ/GLTF/GLB. |
| Rendering/download | `ModelPage` uses returned `viewer_url`, `download_url`, and image URLs for direct browser requests. GLTF uploads are expected to embed external resources; the backend validates this restriction. |
| Error handling | `apiErrorMessage` reads Laravel `message` or first `errors` entry. Some optional preview failures are swallowed so upload can continue. |
| Environment/toolchain | React 19, TypeScript 6, Vite 8, React Router 7, Axios, TanStack Query, Three.js, Tailwind Vite plugin and Oxlint. Scripts include build and lint; no test script is defined in `client/package.json`. |

## API calls used by the client

| Method and path | Client usage |
|---|---|
| `GET /api/v1/auth/me` | Current session and auth state. |
| `POST /api/v1/auth/register` | Registration; sends `name`, `email`, `password`, `password_confirmation`. |
| `POST /api/v1/auth/login` | Login; sends email/password. |
| `POST /api/v1/auth/logout` | Logout. |
| `POST /api/v1/auth/forgot-password` | Request reset; client reads `message`. |
| `POST /api/v1/auth/reset-password` | Reset with email, token, password and confirmation. |
| `GET /api/v1/categories` | Category list and ready-model counts. |
| `GET /api/v1/categories/{id}/models` | Paginated category catalog, with model filters. |
| `GET /api/v1/models` | Paginated catalog; filters include category, search, sort, page/per-page. |
| `GET /api/v1/models/random?limit=...` | Random model suggestions. |
| `GET /api/v1/models/{id}` | Model detail; client polls every three seconds while status is `processing`. |
| `POST /api/v1/models` | Create model metadata (`category_id`, title, description). |
| `PUT /api/v1/models/{id}` | Update category/title/description. |
| `DELETE /api/v1/models/{id}` | Delete model. |
| `POST /api/v1/models/{id}/preview` | Upload preview `file`. |
| `POST /api/v1/models/{id}/parts` | Upload part `file`, optional `name`, optional `preview`. |
| `DELETE /api/v1/models/{id}/parts/{partId}` | Remove a part. |
| `POST /api/v1/models/{id}/rank` | Submit integer rating. |
| `GET /api/v1/ranking/trending?limit=...` | Trending catalog. |
| `GET /api/v1/user/profile`, `PUT /api/v1/user/profile` | Read/update current name and email. |
| `GET /api/v1/user/models` | Current user's paginated submissions. |
| `GET /api/v1/admin/models` | Admin listing. |
| `POST/PUT/DELETE /api/v1/admin/categories[/{id}]` | Category administration. |
| Direct server URLs | `preview_url` is used as an image source; `viewer_url` feeds Three.js; `download_url` is used in anchor navigation. Part resources expose equivalent URLs. |

The `ranking/top` endpoint exists on the Laravel server but no use of it was found in the client code searched. Keeping it is harmless and preserves the broader API, but the UI does not currently depend on it.

## Request and response shapes

The current TypeScript contract expects:

- Singular Laravel resources in `{ "data": { ... } }`.
- Resource arrays in `{ "data": [ ... ] }`.
- Paginated lists with `data: T[]`, `links: {first,last,prev,next}` and `meta: {current_page,per_page,total,last_page}`.
- Model properties: `id`, `title`, `description`, `status`, `file_type`, `file_size`, `download_count`, `average_rating`, `ratings_count`, `preview_url`, `viewer_url`, `download_url`, `parts_count`, `parts`, `category`, `user`, `created_at`.
- Part properties: `id`, `model_id`, `name`, `file_type`, `file_size`, `preview_url`, `viewer_url`, `download_url`, `download_count`, `sort_order`, `created_at`.
- User properties: numeric `id`, `name`, `email`, boolean `is_admin`, optional `created_at`.
- Category properties: numeric `id`, `name`, `slug`, nullable `description`, optional `sort_order` and `models_count`.

Maintain these names and nullability precisely; TypeScript currently treats top-level `viewer_url` and `download_url` as nullable, while part viewer/download URLs are required strings.

## What can remain unchanged

Provided the endpoint contract is preserved:

- All public browse/detail/category pages and their React Router paths.
- TanStack Query hooks for model/category/profile/admin data and cache invalidation patterns.
- Model/category/part DTOs and most UI components.
- Three.js viewer and browser thumbnail code, if the file URL delivery mechanism remains directly accessible.
- Search/sort/pagination query names, validation error rendering and server-generated preview/viewer/download URLs.
- `VITE_API_URL` as a configurable API root.

## Required or likely changes

### Required for JWT bearer authentication

The existing client does not store or send JWTs. It sends cookies and obtains an XSRF cookie before every mutation. If JWT is adopted:

1. Update `client/src/api/client.ts` and auth hooks to obtain, attach and renew bearer access tokens.
2. Replace Sanctum CSRF initialization with the chosen JWT/refresh-token flow.
3. Decide how auth survives page reloads without storing long-lived credentials in `localStorage`.
4. Test CORS and cookies for the actual Azure SPA/API origins if an `HttpOnly` refresh cookie is selected.
5. Preserve `/auth/me`'s response shape and the `is_admin` property so role checks in the UI continue working.

### Direct viewer/download navigation

`ModelPage` loads the server-provided viewer URL in Three.js and uses ordinary links for downloads; previews use `<img src>`. Browser navigation and image requests cannot add a bearer token held only in JavaScript memory. To preserve this UX, select one of:

- public read access for files whose model is publicly visible, with private/unpublished file paths protected separately;
- short-lived signed URLs, with expiry and caching behavior handled by the client; or
- explicit authenticated fetches for the viewer/download and image flows, with blob/object URL handling and careful memory cleanup.

The choice also affects ownership/admin access to draft content. It must be settled before implementing JWT or storage URLs.

### Upload flow and failure handling

The client creates a model record first and uploads parts sequentially; optional preview failures are suppressed. This means partial model creation is already possible. Keep existing behavior only if intended; otherwise introduce explicit `draft`/upload-complete state, retry and cleanup semantics, and update the upload UI to explain recoverable failures. Server limits, reverse-proxy limits and storage limits must all support the existing 100 MiB client cap.

## Compatibility checklist for the .NET API

- [ ] Same `/api/v1` routes/methods and route ID types.
- [ ] Same JSON property names, envelopes and pagination metadata.
- [ ] Same numeric public IDs or a deliberate client migration.
- [ ] Same status strings and public-vs-owner/admin filtering.
- [ ] Same authentication identity/profile fields, including `is_admin`.
- [ ] Same validation bounds and Laravel-compatible error shape (or update `apiErrorMessage`).
- [ ] Same multipart field names, accepted formats and size constraints.
- [ ] Same file URL usability, content type, download name and CORS behavior.
- [ ] Same 401/403/404/409/422/204 semantics.
- [ ] Browser-level tests for login, reload, upload, viewer and download on the deployed origins.

## Client-side quality opportunities

`client/package.json` defines build and lint scripts but no automated test script. Add focused API contract/component tests when the migration starts, especially for auth state, partial multipart uploads and URL access. Avoid treating a successful TypeScript build as evidence that server contract compatibility is correct.


# 02 — Tech Stack

No new dependencies. Existing stack only.

## Backend (.NET)
- ASP.NET Core Web API (`[ApiController]`), Kestrel.
- Custom middleware pipeline (`SecurityMiddleware`, `MeshGatewayAuthMiddleware`).
- `Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature` (already used in
  `WebApplicationPipelineExtensions` for the OIDC callback) — pattern to reuse for any
  per-route body limit.
- `IOptions<T>` / configuration binding (`SecurityOptions`, `Web` options).
- EF Core (`TransfersDbContext`) — unchanged.

## Frontend (React)
- React (class component `Response.jsx`), Redux, `axios` (`src/web/src/lib/api.js`,
  baseURL includes `/api/v0`).
- Existing helpers: `buildDownloadRequestFiles`, `transfers.download`.
- Jest + React Testing Library for unit tests.

## Tests
- xUnit (`slskd.Tests.Unit`, `slskd.Tests.Integration`) for middleware + endpoint.
- Jest for client batching.
- Playwright e2e (`src/web/e2e`) for the large-folder flow (optional/manual).

## Config
- YAML: `config/slskd.example.yml` (keys `Security:NetworkGuard:MaxMessageSize`,
  `Web:MaxRequestBodySize`).
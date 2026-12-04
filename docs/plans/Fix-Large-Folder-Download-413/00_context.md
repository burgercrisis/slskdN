# 00 — Source of Truth: Fix Large-Folder Download (HTTP 413)

## Status
- Plan state: **Completed (implemented & verified)**
- Owner: Architect
- Created: 2026-12-02
- Completed: 2026-12-03
- Branch at planning time: `UI-Organization-ETC-enhacements`

## Problem statement
Starting a download of a **large folder** (many files) from search results fails in the
web UI with:

```
Download failed (HTTP 413 Payload Too Large)
```

Small selections work. The failure appears only once the selected file set grows large
enough that the JSON request body sent to the server exceeds a request-size limit.

## Confirmed root cause
The web client sends the **entire selected file list as one JSON array** in a single
`POST /api/v0/transfers/downloads/{username}` request
(`src/web/src/lib/transfers.js` → `download()`).

That request is rejected by `SecurityMiddleware`, which runs **first in the HTTP
pipeline** (before routing/authentication/path-base rewriting) and enforces a global
request-body cap:

- `src/slskd/Common/Security/SecurityMiddleware.cs` (~line 247):
  ```csharp
  if (context.Request.ContentLength > _networkGuard?.MaxMessageSize)
  {
      context.Response.StatusCode = StatusCodes.Status413PayloadTooLarge;
      await context.Response.WriteAsync("Payload Too Large");
      return;
  }
  ```
- `MaxMessageSize` default = **65536 bytes (64 KB)**
  (`src/slskd/Common/Security/NetworkGuard.cs` and
  `SecurityOptions.cs` → `NetworkGuardOptions.MaxMessageSize = 65536`).
- The check has **no path exemption** and is **not skipped for private/LAN IPs**
  (only connection/rate checks are relaxed for private IPs).
- `SecurityOptions.Enabled = true` and `NetworkGuard.Enabled = true` by default, so this
  cap is active out of the box.

A folder of a few hundred to a few thousand files produces a JSON body well over 64 KB
(each entry carries filename + size + optional metadata), so the request is rejected.

### Secondary ceiling (higher, not the primary trigger)
Kestrel's global max request body size:
- `src/slskd/Core/Options.cs` → `Web.MaxRequestBodySize = 10 * 1024 * 1024` (10 MB)
- Applied in `src/slskd/Bootstrap/WebHostConfigurationExtensions.cs`
  (`options.Limits.MaxRequestBodySize = ...`).

This also yields `413 Payload Too Large`, but 64 KB is hit first. It matters only for
extremely large folders (or if the NetworkGuard cap is exempted without client batching).

### Why the message is ambiguous
Both the NetworkGuard 413 and the Kestrel 413 produce the reason phrase
`Payload Too Large`. Distinguish them via server logs:
`SecurityMiddleware` logs `Request body too large from {Ip}: {Size}` before returning 413.
Phase 1 confirms which limit fired before changing code.

## Affected surfaces
- Management REST API: `/api/v0/...` (authenticated, local UI + API clients).
- Mesh HTTP gateway: `/mesh/http/...` — **separate**, has its own bounded read +
  `MaxRequestBodyBytes` (1 MB) and must retain its protection. Not under `/api`.
- Untrusted peer/federation/overlay endpoints — must keep the 64 KB cap.

## Goals
1. A user can enqueue a download of an arbitrarily large folder without a 413.
2. DoS protection for untrusted/public endpoints is preserved.
3. Behavior is configurable and documented.
4. No regression to path-traversal protection or mesh gateway limits.

## Non-goals
- Changing Soulseek protocol behavior or transfer throughput.
- Redesigning the download pipeline / multi-source swarm.
- Altering mesh gateway limits.

## Proposed solution (layered, see 01_Master Plan)
- **Layer 1 (server, the actual fix):** scope the NetworkGuard `MaxMessageSize` body
  cap so it does **not** apply to the authenticated management API (`/api/...`), while
  remaining enforced for all other surfaces. Kestrel `MaxRequestBodySize` stays as the
  hard ceiling.
- **Layer 2 (config):** document/configure `Security:NetworkGuard:MaxMessageSize` and
  `Web:MaxRequestBodySize` in `config/slskd.example.yml`.
- **Layer 3 (client, hardening):** batch large enqueues client-side under a safe byte
  threshold, sequentially, preserving one shared `BatchId`, aggregating results/errors.
- **Layer 4 (tests/verification):** unit + integration + client tests and a manual
  large-folder download.

## Key files
| Concern | Path |
|---|---|
| Client download call | `src/web/src/lib/transfers.js` (`download`) |
| Client trigger + error UI | `src/web/src/components/Search/Response.jsx` (`download`, error label) |
| Client payload builder | `src/web/src/components/Search/Response.jsx` (`buildDownloadRequestFiles`) |
| Server endpoint | `src/slskd/Transfers/API/Controllers/TransfersController.cs` (`EnqueueAsync`) |
| Request DTO | `src/slskd/Transfers/API/DTO/QueueDownloadRequest.cs` |
| 64 KB cap (middleware) | `src/slskd/Common/Security/SecurityMiddleware.cs` |
| Cap defaults | `src/slskd/Common/Security/NetworkGuard.cs`, `SecurityOptions.cs` |
| Pipeline order | `src/slskd/Bootstrap/WebApplicationPipelineExtensions.cs` |
| Kestrel limit | `src/slskd/Core/Options.cs`, `Bootstrap/WebHostConfigurationExtensions.cs` |
| Mesh gateway (do not weaken) | `src/slskd/API/Mesh/MeshGatewayController.cs` |
| Example config | `config/slskd.example.yml` |
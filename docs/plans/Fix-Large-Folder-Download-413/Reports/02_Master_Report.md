# 02 — Master Report: Fix Large-Folder Download (HTTP 413)

## Summary
A user can now enqueue a download of an arbitrarily large folder without the
`HTTP 413 Payload Too Large` error. The fix is layered: the 64 KB `NetworkGuard`
request-body cap no longer applies to the authenticated management API (`/api/...`),
while untrusted surfaces (mesh gateway, federation, overlay) keep the cap and Kestrel's
`Web.MaxRequestBodySize` (10 MB) remains the API hard ceiling. The web client additionally
splits very large enqueues into sequential, size-bounded batches that share one `BatchId`.

## Root cause (confirmed)
`SecurityMiddleware` (first in the pipeline) enforced `NetworkGuard.MaxMessageSize`
(65536 bytes) on every request with no path exemption. A large-folder enqueue POST to
`/api/v0/transfers/downloads/{username}` exceeded 64 KB and was rejected with 413 before
reaching the controller.

## Changes
### Server (primary fix)
- `src/slskd/Common/Security/SecurityOptions.cs`
  - Added `NetworkGuardOptions.BodySizeExemptPrefixes` (default `["/api"]`).
- `src/slskd/Common/Security/SecurityMiddleware.cs`
  - Body-size check now skipped for exempt prefixes via `IsBodySizeExempt`
    (segment-aware; `StripUrlBase` accounts for a configured `Web.UrlBase`).
  - Path-traversal checks remain unconditional and run first.
  - `UseSecurityMiddleware` resolves the exempt prefixes (`IOptions<SecurityOptions>`)
    and `Web.UrlBase` (`IOptionsMonitor<slskd.Options>`), both optional.
- Kestrel `Web.MaxRequestBodySize` unchanged (still the API ceiling).

### Config & docs
- `config/slskd.example.yml`
  - Documented `security.network_guard.max_message_size` (64 KB, untrusted surfaces)
    and `body_size_exempt_prefixes: [/api]`.
  - Clarified `web.max_request_body_size` as the management API hard ceiling.

### Client (hardening)
- `src/web/src/lib/transfers.js`
  - `download()` now splits large file sets into batches under
    `DOWNLOAD_BATCH_MAX_BYTES` (48 KB), sends them sequentially with one shared
    `batchId` (uuid v4), and aggregates failures into a single rejection that
    preserves the axios `error.response` shape (so `Response.jsx` error UI is unchanged).
  - Exported `splitFilesIntoBatches` and `DOWNLOAD_BATCH_MAX_BYTES` for tests.
- `src/web/src/components/Search/Response.jsx` — unchanged (already calls `transfers.download`).

### Tests
- `tests/slskd.Tests.Unit/Common/Security/SecurityMiddlewareBodySizeTests.cs` (new, 8 tests)
  - Exempt `/api` allows >64 KB; non-exempt path 413; UrlBase handling; traversal still 400;
    custom prefixes; segment-aware matching.
- `tests/slskd.Tests.Integration/Security/HttpSecurityMiddlewareIntegrationTests.cs`
  - Added POST >64 KB to `/api/...` → 201 (not 413); non-exempt → 413; traversal → 400.
  - Test host sets a loopback `RemoteIpAddress` (Kestrel does this in production).
- `tests/slskd.Tests.Integration/StubWebApplicationFactory.cs`
  - Added the missing `StreamAutoRetryCandidatesAsync(DateTime, string?, CancellationToken)`
    stub overload (pre-existing compile break that blocked the integration test project).
- `src/web/src/lib/transfers.test.js`
  - Split threshold, single shared `batchId`, sequential ordering, error aggregation,
    small-list single request.

## Verification
- `dotnet build slskd.sln` (artifacts path, .NET 11 SDK) — **0 errors**.
- `slskd.Tests.Unit` filter `Common.Security` — **425/425 passed**.
- `slskd.Tests.Integration` filter `HttpSecurityMiddlewareIntegrationTests` — **14/14 passed**.
- `slskd.Tests.Unit` filter `YamlConfigurationSourceTests` — **13/13 passed** (against edited config).
- `pnpm --filter web exec vitest run src/lib/transfers.test.js` — **9/9 passed**.
- Related component tests (`Response.test.jsx`, `Directory.test.jsx`) — **7/7 passed**.
- Full unit suite: 5900 passed / 24 failed — all 24 pre-existing/environmental
  (real TLS handshakes, Windows symlink privilege, file locks, pre-existing Search Moq
  expectations, and 2 YAML tests that only fail under `--artifacts-path` because the
  relocated assembly cannot see the repo `config/`; those pass when the file is reachable).
  None are caused by this change.

## Code review
`code-review` skill verdict: **APPROVE** (no P0/P1 findings). Minor P3 notes only:
- `splitFilesIntoBatches` re-stringifies the candidate per file (bounded to 48 KB batches;
  acceptable for a one-time user action).
- Exempting `/api` allows authenticated (and pre-auth) bodies up to Kestrel's 10 MB; this is
  the intended design and remains bounded by Kestrel + rate limiting.

## Notes / follow-ups
- Build/test used a locally installed .NET 11 SDK (repo pins 11.0.100; host had only 8.0.301)
  and `--artifacts-path` because a running `slskd` process locks `src/slskd/bin`.
- No DB migration, no breaking API change (`BatchId` already existed in the DTO).
- Behavior for small selections is unchanged (single POST, no injected batch id).

## Gap audit (post-implementation)
Two gaps the original plan did not account for were found and fixed:
1. **`security.network_guard` configuration was dead code.** `NetworkGuard` was registered
   with `TryAddSingleton<NetworkGuard>()` (default constructor), so `max_message_size`,
   `max_connections_per_ip`, `max_global_connections`, `max_messages_per_minute`, and
   `max_pending_requests_per_ip` were documented but never applied. Fixed by constructing
   `NetworkGuard` from a DI factory bound to `IOptions<SecurityOptions>` (falls back to the
   built-in defaults when options are not registered). Covered by `NetworkGuardConfigurationTests`.
2. **`splitFilesIntoBatches` was O(n²).** It re-`JSON.stringify`'d the growing candidate for
   every file, which would block the UI on very large folders (the plan's "arbitrarily large
   folder" goal). Rewritten to O(n): each file is serialized once, then accumulated with exact
   JSON-array sizing so no batch exceeds the threshold. Added edge-case tests (empty list,
   single oversized file, 5k-file ordering/sizing).

Also verified there is no other body-size gate that would re-introduce a 413 for `/api`:
the only other 413 middleware is the 16 KB `/signin-oidc` callback limit, and
`NetworkGuard.AllowMessage` has no callers. Mesh/federation 413s are intentional (untrusted).
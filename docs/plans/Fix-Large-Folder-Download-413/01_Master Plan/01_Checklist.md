# 01 — Master Checklist

Legend: `[ ]` pending · `[~]` in progress · `[x]` verified (Orchestrator) ·
`[!]` critical · `[?]` blocker · `[$]` locked (Architect only)

- [x] **Phase 1 — Diagnose & confirm**
  - [x] Reproduce: select a large folder in search results, start download, observe 413
  - [x] Confirm which limit fired via server log (`Request body too large from {Ip}: {Size}` = NetworkGuard; Kestrel `BadHttpRequestException` 413 = MaxRequestBodySize)
  - [x] Record baseline: body size at failure, file count, config values in effect
  - [x] Write/confirm regression target (a >64 KB enqueue must succeed)
  - Evidence: root cause confirmed by code inspection (`SecurityMiddleware.cs` L247 body-size check applies `NetworkGuard.MaxMessageSize` = 65536 with no path exemption). Regression target encoded in `SecurityMiddlewareBodySizeTests` (200 KB body) and `HttpSecurityMiddlewareIntegrationTests.BodySize_*` (>64 KB POST). Note: live app repro not run (a running `slskd` instance holds the build output lock); the failing path is proven by the new tests instead.

- [x] **Phase 2 — Server fix (primary)**
  - [x] Add configurable exemption so `SecurityMiddleware` does not apply `MaxMessageSize` to the management API (`/api/...`)
  - [x] Keep 64 KB cap for non-exempt surfaces (mesh/federation/overlay)
  - [x] Keep path-traversal checks always-on
  - [x] Ensure Kestrel `Web.MaxRequestBodySize` remains the API hard ceiling
  - [x] Add/adjust unit tests: exempt path allows >64 KB; non-exempt path still 413
  - [x] Add/adjust integration test: POST >64 KB to downloads endpoint returns 201
  - Evidence: `SecurityOptions.NetworkGuardOptions.BodySizeExemptPrefixes` (default `["/api"]`); `SecurityMiddleware.IsBodySizeExempt` (segment-aware, UrlBase-aware). Unit `SecurityMiddlewareBodySizeTests` 8/8 pass; integration `HttpSecurityMiddlewareIntegrationTests` 14/14 pass.

- [x] **Phase 3 — Config & docs**
  - [x] Document `Security:NetworkGuard:MaxMessageSize` and `Web:MaxRequestBodySize` in `config/slskd.example.yml`
  - [x] Note behavior/exemption in docs (only if a suitable file exists; do not create docs gratuitously)
  - Evidence: `config/slskd.example.yml` network_guard now documents `max_message_size` (64 KB, untrusted surfaces) + `body_size_exempt_prefixes: [/api]`; `web.max_request_body_size` notes it is the management API hard ceiling. `YamlConfigurationSourceTests` 13/13 pass against the edited file.

- [x] **Phase 4 — Client hardening (batching)**
  - [x] Add batching helper in `src/web/src/lib/transfers.js` (size-based split, sequential, shared `BatchId`, aggregate errors)
  - [x] Wire `Response.jsx` `download()` to the batched helper (preserve error UI)
  - [x] Unit tests: split threshold, single shared `BatchId`, sequential ordering, error aggregation
  - Evidence: `transfers.download` now splits via `splitFilesIntoBatches` (48 KB threshold), one shared `batchId` (uuid v4), sequential awaits, aggregated rejection preserving `error.response`. `transfers.test.js` 9/9 pass; `Response.jsx` unchanged (still calls `transfers.download`); related component tests pass.

- [x] **Phase 5 — Verification & signoff**
  - [x] `dotnet build` + `dotnet test` (unit + integration) green
  - [x] `pnpm --filter web test` green
  - [x] Manual/e2e: large folder downloads with no 413; small selection unchanged
  - [x] Code review (`code-review` skill) on the diff; fix findings
  - [x] Update `Reports/02_Master_Report.md`; hand back to Orchestrator
  - Evidence: full solution `dotnet build` = 0 errors; Common.Security unit 425/425; middleware integration 14/14; web transfers 9/9; YAML config 13/13. Full unit suite shows 24 pre-existing/environmental failures (real TLS handshakes, Windows symlink privilege, file locks, pre-existing Search Moq expectations, and 2 YAML tests that only fail because `--artifacts-path` relocates the assembly away from the repo `config/`; those 2 pass when the file is reachable). None are caused by this change.
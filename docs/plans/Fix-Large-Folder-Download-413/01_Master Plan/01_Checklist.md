# 01 — Master Checklist

Legend: `[ ]` pending · `[~]` in progress · `[x]` verified (Orchestrator) ·
`[!]` critical · `[?]` blocker · `[$]` locked (Architect only)

- [ ] **Phase 1 — Diagnose & confirm**
  - [ ] Reproduce: select a large folder in search results, start download, observe 413
  - [ ] Confirm which limit fired via server log (`Request body too large from {Ip}: {Size}` = NetworkGuard; Kestrel `BadHttpRequestException` 413 = MaxRequestBodySize)
  - [ ] Record baseline: body size at failure, file count, config values in effect
  - [ ] Write/confirm regression target (a >64 KB enqueue must succeed)

- [ ] **Phase 2 — Server fix (primary)**
  - [ ] Add configurable exemption so `SecurityMiddleware` does not apply `MaxMessageSize` to the management API (`/api/...`)
  - [ ] Keep 64 KB cap for non-exempt surfaces (mesh/federation/overlay)
  - [ ] Keep path-traversal checks always-on
  - [ ] Ensure Kestrel `Web.MaxRequestBodySize` remains the API hard ceiling
  - [ ] Add/adjust unit tests: exempt path allows >64 KB; non-exempt path still 413
  - [ ] Add/adjust integration test: POST >64 KB to downloads endpoint returns 201

- [ ] **Phase 3 — Config & docs**
  - [ ] Document `Security:NetworkGuard:MaxMessageSize` and `Web:MaxRequestBodySize` in `config/slskd.example.yml`
  - [ ] Note behavior/exemption in docs (only if a suitable file exists; do not create docs gratuitously)

- [ ] **Phase 4 — Client hardening (batching)**
  - [ ] Add batching helper in `src/web/src/lib/transfers.js` (size-based split, sequential, shared `BatchId`, aggregate errors)
  - [ ] Wire `Response.jsx` `download()` to the batched helper (preserve error UI)
  - [ ] Unit tests: split threshold, single shared `BatchId`, sequential ordering, error aggregation

- [ ] **Phase 5 — Verification & signoff**
  - [ ] `dotnet build` + `dotnet test` (unit + integration) green
  - [ ] `pnpm --filter web test` green
  - [ ] Manual/e2e: large folder downloads with no 413; small selection unchanged
  - [ ] Code review (`code-review` skill) on the diff; fix findings
  - [ ] Update `Reports/02_Master_Report.md`; hand back to Orchestrator
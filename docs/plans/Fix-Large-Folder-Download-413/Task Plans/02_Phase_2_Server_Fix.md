# Task Plan — Phase 2: Server Fix (primary)

## Objective
Stop the 64 KB `NetworkGuard` message-size cap from rejecting the authenticated management
API, without weakening untrusted surfaces.

## Design
In `src/slskd/Common/Security/SecurityMiddleware.cs`, the body-size check
(`context.Request.ContentLength > _networkGuard?.MaxMessageSize`) must be skipped for the
management API path prefix (`/api`), while:
- path-traversal checks remain unconditional;
- non-exempt surfaces (mesh `/mesh/http`, federation, overlay, root) keep the cap;
- Kestrel `Web.MaxRequestBodySize` remains the hard ceiling for `/api`.

Implementation notes:
- The middleware runs before `UsePathBase`, so use `context.Request.Path` (and/or the
  computed `normalizedPath`) for the prefix test. Account for a configured `UrlBase`.
- Prefer a small, explicit, configurable predicate (e.g., an `IsManagementApi(path)`
  helper or an options list of exempt prefixes) over ad-hoc string checks.
- Do NOT special-case only the downloads route; the cliff affects any large API body.
  Exempting `/api` is the coherent fix. The mesh gateway is not under `/api`, so it is
  unaffected and keeps both its own 1 MB bounded read and the 64 KB guard.

## Files
- `src/slskd/Common/Security/SecurityMiddleware.cs` (core change)
- Possibly `src/slskd/Common/Security/SecurityOptions.cs` / `NetworkGuardOptions`
  (if adding a configurable exempt-prefix list)
- Tests: `tests/slskd.Tests.Unit/Common/Security/*`,
  `tests/slskd.Tests.Integration/Security/*`

## Tests
- Unit: `InvokeAsync` with `ContentLength` > 64 KB on `/api/...` calls `_next`
  (no 413); on a non-exempt path returns 413.
- Unit: path traversal still 400 even with a large body on an exempt path.
- Integration: POST > 64 KB JSON to `/api/v0/transfers/downloads/{username}` → 201
  (or non-413; 403/429 acceptable only if unrelated to size).

## Risks / mitigations
- Risk: reduced defense-in-depth for `/api`. Mitigation: Kestrel 10 MB cap + auth +
  mesh keeps its own limit.
- Risk: path-base/normalization mismatch. Mitigation: test with and without `UrlBase`.

## Exit criteria
- Large API body accepted; untrusted paths still capped; traversal still blocked.
- Unit + integration tests green.

## Handoff
- Return `DONE` with test output, or `BLOCKED`/`CRITICAL` per contract.
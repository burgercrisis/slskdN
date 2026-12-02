# 03 — Requirements 1 (Functional & Non-Functional)

## Functional requirements

### FR-1 — Large folder enqueue succeeds
- **Given** a search response with a folder selection whose JSON enqueue payload exceeds
  64 KB, **when** the user starts the download, **then** the request is accepted (2xx)
  and all selected files are enqueued.
- Acceptance: no `413` in the UI; transfer records appear for the files.

### FR-2 — Untrusted surfaces keep the cap
- **Given** a request to a non-management-API surface (mesh `/mesh/http`, federation,
  overlay), **when** its body exceeds the configured message size, **then** it is still
  rejected with `413`.
- Acceptance: existing mesh/federation tests still pass; no cap removal for those paths.

### FR-3 — Path traversal protection unchanged
- **Given** any request containing traversal sequences, **when** it arrives, **then** it
  is rejected with `400` regardless of the body-size exemption.
- Acceptance: `SecurityMiddleware` path-traversal tests pass.

### FR-4 — Configurable limits
- **Given** an operator, **when** they set `Security:NetworkGuard:MaxMessageSize` and/or
  `Web:MaxRequestBodySize`, **then** the effective limits reflect the configuration.
- Acceptance: documented in `config/slskd.example.yml`; binding verified.

### FR-5 — Client batching (hardening)
- **Given** a file set whose serialized size exceeds the client batch threshold, **when**
  `transfers.download` runs, **then** it splits into sequential batches, sends one shared
  `BatchId`, and reports a single aggregated error if any batch fails.
- Acceptance: unit tests for split/shared-id/sequential/aggregate.

### FR-6 — Error message clarity
- **Given** a genuine remaining failure (e.g., true 413 from a misconfiguration), **when**
  the UI shows the error, **then** it remains informative (status + reason), ideally with
  guidance. (No regression to existing `Response.jsx` error rendering.)

## Non-functional requirements

### NFR-1 — Security
- Do not weaken DoS protection for untrusted endpoints. The management API remains
  bounded by Kestrel `MaxRequestBodySize`.
- No new unauthenticated large-body surface.

### NFR-2 — Compatibility
- No DB schema changes. No breaking API contract changes (batch is additive; `BatchId`
  already in DTO).
- Behavior unchanged for small selections.

### NFR-3 — Testability
- Middleware exemption is unit-testable without a live server.
- Endpoint accepts >64 KB in an integration test.
- Client batching is pure/testable.

### NFR-4 — Observability
- When a body is rejected, log includes path + size (already present) and which limit
  fired, to disambiguate NetworkGuard vs. Kestrel in future.

### NFR-5 — Performance
- Batching adds at most a small number of sequential requests; no measurable impact for
  typical folders.

## Out of scope
- Transfer throughput, swarm, protocol changes, mesh limit changes, DB migrations.
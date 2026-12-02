# 00 — Broad View

## Summary
Fix the `Download failed (HTTP 413 Payload Too Large)` error that occurs when starting a
download of a large folder. The web UI uploads the whole folder file list in one JSON
POST; a global 64 KB request-body cap in `SecurityMiddleware` rejects it.

## Root cause (one line)
`SecurityMiddleware` applies `NetworkGuard.MaxMessageSize` (64 KB) to **every** HTTP
request with no path exemption, so the large-folder enqueue POST to `/api/v0/transfers/downloads/{username}`
is rejected with 413 before it reaches the controller.

## Solution shape
A small, layered change:

1. **Server (fix):** stop applying the 64 KB message cap to the authenticated management
   API (`/api/...`). Keep it for untrusted surfaces (mesh, federation, overlay). Kestrel's
   10 MB limit remains the hard API ceiling.
2. **Config:** expose/document the limits in `config/slskd.example.yml`.
3. **Client (hardening):** split very large enqueues into sequential batches under a safe
   size, sharing one `BatchId`, so the UI is resilient even if a stricter limit is set.
4. **Tests:** prove >64 KB API bodies are accepted, non-exempt paths still 413, and a
   large folder downloads end-to-end.

## Why not just raise the 64 KB default?
Raising a global anti-DoS cap weakens protection for untrusted endpoints and merely moves
the cliff. Scoping the cap to trusted vs. untrusted surfaces is correct and keeps the
default safe.

## Invariants preserved
- Path-traversal checks remain always-on.
- Mesh HTTP gateway (`/mesh/http`) keeps its own bounded read + `MaxRequestBodyBytes`.
- Kestrel `Web.MaxRequestBodySize` still bounds API bodies.
- No change to transfer/Soulseek behavior.

## Rollout
Server fix is the true bug fix and resolves the report on its own. Client batching ships
with it as defense-in-depth. No DB migration, no config required for the default path.
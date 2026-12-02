# Task Plan — Phase 1: Diagnose & Confirm

## Objective
Prove the exact limit that returns 413 for a large-folder enqueue, and capture a baseline
before any code change.

## Steps
1. Reproduce in the running app (dev):
   - Search, expand a large folder (thousands of files), select all, click **Download**.
   - Observe the red label `Download failed (HTTP 413 Payload Too Large)`.
2. Inspect server logs at the moment of failure:
   - `SecurityMiddleware` emits `Request body too large from {Ip}: {Size}` → confirms the
     64 KB `NetworkGuard.MaxMessageSize` cap.
   - If instead a Kestrel `BadHttpRequestException` / `RequestEntityTooLarge` 413 appears
     without the SecurityMiddleware line → it is `Web.MaxRequestBodySize` (10 MB).
3. Record baseline values:
   - Approximate JSON body size (file count × per-entry bytes).
   - Effective config: `Security:NetworkGuard:MaxMessageSize`, `Web:MaxRequestBodySize`.
4. Define the regression target: a single enqueue whose JSON body is > 64 KB must return
   2xx and create transfer records.

## Evidence to capture
- Log excerpt showing the 413 source.
- File count + estimated body size.
- `git rev-parse HEAD` at reproduction.

## Exit criteria
- Root cause attributed to a specific limit with log evidence.
- Regression target written into the checklist/issue.

## Handoff
- Return `DONE` with evidence, or `BLOCKED: <reason>` if the app cannot be run.
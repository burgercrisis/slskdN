# 00 — Broad View

## Overview

Add a Downloads-page toggle that arms an event-driven retry: when a peer with failed
downloads returns `Online`, the daemon re-enqueues that peer's retryable failed
downloads. The toggle is persisted and survives restarts. Time-based auto-retry and
auto-replace are untouched.

## Goals

1. A visible, accessible toggle on the Downloads page header (download direction only).
2. When ON, a peer transitioning to `Online` triggers a bounded retry of that peer's
   failed downloads.
3. When OFF, no peer-online retries occur.
4. State persists across daemon restarts; a config default seeds first-run behavior.
5. Reuse existing eligibility/cooldown/attempt-budget logic (no parallel pipeline).

## Non-goals

- Changing time-based auto-retry behavior or limits.
- Retrying non-audio files (unless Q1 is resolved otherwise).
- Triggering on `Away`.
- New persistence/config systems.

## Personas / flows

- **User:** flips "Retry on Login" on the Downloads page → later a peer reconnects →
  their failed files are re-queued automatically → user sees them move to Queued.
- **Operator:** sets `transfers.download.auto_retry.retry_on_peer_online: true` in
  YAML to ship the feature enabled by default.

## Success criteria

- Toggle reflects and persists real backend state (not local-only).
- `GET/PUT` endpoints round-trip status; enable/disable idempotent.
- Unit tests prove: disabled = no-op; only `Online` triggers; cooldown/attempt budget
  respected; exclusions respected; per-peer debounce coalesces flapping.
- `dotnet build` + `dotnet test` (unit) + `pnpm --dir src/web test` pass.
- Manual: toggle persists after restart; reconnect re-queues a failed file.

## Architecture summary

```
TransfersHeader (chip)  →  TransferManager (state/handler)
        → lib/downloadRetryOnPeerOnline.js
        → PUT /api/v0/transfers/downloads/retry-on-peer-online/{enable,disable}
        → TransfersController
        → DownloadAutoRetryService (Enable/Disable/GetStatus + UserStatusChanged)
        → DownloadService.StreamAutoRetryCandidatesAsync(username) + EnqueueAsync
        → ISoulseekClient
```

See `10_Master_Codemap.mmd` for the diagram.
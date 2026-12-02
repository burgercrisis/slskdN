# 03 — Requirements

## 1. Functional requirements

### FR-1 Toggle control (frontend)
- FR-1.1 A chip-style toggle labeled **"Retry on Login"** appears in the Downloads
  header action row (`TransfersHeader.jsx`), download direction only.
- FR-1.2 The chip exposes `aria-pressed` reflecting current state and is disabled when
  the Soulseek server is disconnected.
- FR-1.3 Clicking the chip calls the backend enable/disable endpoint and updates state
  from the response (authoritative), with success/error toasts.
- FR-1.4 State is loaded on mount alongside auto-replace/accelerated status.

### FR-2 Status API (backend)
- FR-2.1 `GET /api/v0/transfers/downloads/retry-on-peer-online` returns
  `{ enabled, userConfigured, configuredDefault, lastPeerOnlineAt, lastRunRequeuedCount }`.
- FR-2.2 `PUT .../enable` and `PUT .../disable` set state, persist to JSON, return status.
- FR-2.3 Enable/disable require `ReadWriteOrAdministrator`; GET requires `Any`.
- FR-2.4 Operations are idempotent.

### FR-3 Peer-online retry (backend)
- FR-3.1 When enabled AND `client.State` is `Connected`, a `UserStatusChanged` event with
  `Presence == Online` schedules a retry pass for that username.
- FR-3.2 The pass selects that peer's failed, retryable downloads (Completed but not
  Succeeded/Cancelled/Rejected, not Removed, not excluded, within attempt budget, not in
  cooldown) and re-enqueues them via `DownloadService.EnqueueAsync`.
- FR-3.3 When disabled, `UserStatusChanged` causes no retry work.
- FR-3.4 `Away`/`Offline` transitions do not trigger retries.
- FR-3.5 A per-username debounce (default 30s) coalesces flapping; shared
  `peerRetryCooldowns`/`retryCounts`/`retriedIds` prevent double-queuing.
- FR-3.6 A per-pass global cap (`MaxFilesPerCycle`) bounds work on first-connect bursts.

### FR-4 Configuration
- FR-4.1 `Global.Download.AutoRetry.RetryOnPeerOnline` (bool, default `false`) with
  `[Argument(default, "download-retry-on-peer-online")]`,
  `[EnvironmentVariable("DOWNLOAD_RETRY_ON_PEER_ONLINE")]`.
- FR-4.2 JSON state `UserConfigured` flag: once the user toggles, the JSON value wins;
  otherwise the config default applies (mirrors auto-replace `LoadState`).
- FR-4.3 Document the key in `config/slskd.example.yml` and `docs/config.md`.

## 2. Non-functional requirements

- NFR-1 No new NuGet/npm dependencies.
- NFR-2 No blocking work on the `UserStatusChanged` notification thread; use a queue/worker.
- NFR-3 No regression to time-based auto-retry or auto-replace.
- NFR-4 All new UI strings go through `interfaceText`/`useInterfaceLanguage`; add keys to
  locale catalogs (English is source; other catalogs fall back to source if missing).
- NFR-5 Structured logs via Serilog with sanitized identifiers/paths.
- NFR-6 Public API addition must not break existing `/transfers` routes.

## 3. Edge cases

- EC-1 First connect after daemon start: server may emit many `Online` events → debounce +
  global cap + attempt budget prevent a storm.
- EC-2 Peer flaps Online/Offline rapidly → debounce coalesces.
- EC-3 Peer has only excluded/non-audio/removed failures → pass is a no-op.
- EC-4 Toggle flipped while a pass is running → `Disable()` cancels the active pass
  (linked CTS, like auto-replace).
- EC-5 State file corrupt → fall back to configured default, log warning.
- EC-6 `RemoteConfiguration=false` → toggle still works (dedicated endpoints).

## 4. Acceptance criteria

- AC-1 Chip visible on Downloads (not Uploads), reflects persisted state after restart.
- AC-2 Enable → reconnect peer → failed file re-queued (manual + unit test).
- AC-3 Disable → reconnect peer → no re-queue.
- AC-4 `dotnet build`, unit tests, and `pnpm --dir src/web test` pass.
- AC-5 No changes to existing auto-retry/auto-replace behavior (covered by existing tests).
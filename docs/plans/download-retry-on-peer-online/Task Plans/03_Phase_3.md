# Task Plan — Phase 3 (i18n, tests, verification)

## 3.1 Localization

Add the new source strings as keys in each `src/web/public/locales/<lang>.json`
(ar, de, es, fr, hi, id, ja, ko, pt-BR, vi, zh-Hans, zh-Hant). English is the source
(no en catalog needed). Missing keys fall back to source, so this is non-blocking but
required for parity. Keys:
- `"Retry on Login"`
- `"Automatically re-queue a peer's failed downloads when that peer comes back online. Separate from the periodic auto-retry of failed downloads."`
- `"Retry on login enabled. A peer returning online will re-queue its failed downloads."`
- `"Retry on login disabled."`
- `"Failed to toggle retry on login"`

Run `pnpm --dir src/web test` (locale coverage test may assert key parity).

## 3.2 Backend unit tests

Project: `tests/slskd.Tests.Unit` (mirror existing `DownloadAutoRetryService` tests if present;
otherwise add `Transfers/Downloads/DownloadAutoRetryServiceTests.cs`).

Cases:
1. Disabled → `Client_UserStatusChanged(Online)` performs no enqueue (verify `EnqueueAsync` not called).
2. Enabled + Online → enqueues only that peer's eligible failed downloads.
3. `Away`/`Offline` → no enqueue.
4. Cooldown: second Online within debounce → no second pass.
5. Attempt budget / `MaxFilesPerCycle` respected.
6. Excluded / non-audio / removed candidates skipped.
7. `Enable()/Disable()` round-trip + `GetStatus()` shape; `Disable()` cancels active pass.
8. `LoadState()`: no file → configured default; file with `UserConfigured` → file wins.
9. Controller: GET/enable/disable status codes + auth roles (if controller tests exist).

Use existing fakes/mocks for `IDownloadService`, `ISoulseekClient`, `IOptionsMonitor<Options>`.

## 3.3 Frontend tests

- `TransfersHeader.test.jsx`: chip renders on download, hidden on upload; `aria-pressed`
  reflects prop; click calls `onRetryOnPeerOnlineChange(!enabled)`; disabled when
  `server.isConnected === false`.
- `TransferManager.test.jsx`: mount fetches status; handler calls lib and toasts.
- New `downloadRetryOnPeerOnline.test.js`: lib calls correct method/URL.

## 3.4 Verification

- `dotnet build slskd.sln`
- `dotnet test tests/slskd.Tests.Unit` (at minimum)
- `pnpm --dir src/web test`
- Manual:
  1. Toggle ON → restart daemon → chip still ON (persistence).
  2. Start a download that fails; take the peer offline/online → file re-queued.
  3. Toggle OFF → repeat → no re-queue.
  4. Confirm time-based auto-retry and auto-replace unaffected.
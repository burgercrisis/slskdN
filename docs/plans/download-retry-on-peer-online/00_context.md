# 00 — Context (Source of Truth)

- **Plan name:** `download-retry-on-peer-online`
- **Status:** Implemented (Phase 1-3) — awaiting user manual verification + signoff (Phase 4)
- **Owner:** Architect
- **Last updated:** 2026-12-03

## 7. Implementation checkpoint (2026-12-03)

- Backend: option `Global.Download.AutoRetry.RetryOnPeerOnline` (default `false`); username-scoped
  `StreamAutoRetryCandidatesAsync`; `DownloadAutoRetryService` runtime toggle + JSON state
  (`download-retry-on-peer-online-state.json`) + `UserStatusChanged` (Online-only) trigger with
  30s per-peer debounce and single active pass; singleton DI; `TransfersController`
  GET/enable/disable at `downloads/retry-on-peer-online`.
- Frontend: `lib/downloadRetryOnPeerOnline.js`; "Retry on Login" chip (download only, `aria-pressed`,
  disabled when disconnected); `TransferManager` state/handler/toasts.
- i18n: 5 new keys in all 12 catalogs (plus 2 pre-existing missing keys backfilled).
- Tests: `DownloadAutoRetryServiceTests` (12), username-scope DB test, lib/header/manager frontend tests.
- Verification: backend build 0 errors; `dotnet test` downloads 85/85, controller/DI 45/45;
  `pnpm --dir src/web test` Transfers+lib 451 passed with 1 pre-existing locale-coverage failure.
- Note: `retriedIds` changed to `ConcurrentDictionary` for thread-safety across the two retry paths.

## 1. Request

> "work out a full plan to later implement — a switch on the downloads page that
> enables/disables a function to auto-retry files when a peer logs back on"

The user wants a **user-facing toggle on the Downloads page** that arms/disarms an
**event-driven** retry: when a peer the user has failed downloads from comes back
online, the daemon re-enqueues that peer's retryable failed downloads.

This is **distinct** from the existing time-based auto-retry
(`Global.Download.AutoRetry`, polled by `DownloadAutoRetryService`). The new toggle
controls only the *peer-online trigger*.

## 2. Key decisions (locked for this plan)

| # | Decision | Rationale |
|---|----------|-----------|
| D1 | Reuse `DownloadAutoRetryService` for the peer-online trigger (do not create a second retry pipeline). | It already owns eligibility, attempt budgets, per-peer cooldowns, alternate-source resolution and `EnqueueAsync`. DRY / SRP. |
| D2 | Toggle state is **runtime state persisted to JSON** (`download-retry-on-peer-online-state.json`) using the `UserConfigured` pattern from `AutoReplaceBackgroundService`. | Matches the existing chip UX (Auto-Replace) exactly; survives restarts; no `OptionsOverlay` extension needed (overlay is volatile and only supports Soulseek/Integration today). |
| D3 | Add a config default `Global.Download.AutoRetry.RetryOnPeerOnline` (default `false`) with CLI/env attributes. | Operators can ship a default; the JSON `UserConfigured` flag lets the UI toggle win over the config default. |
| D4 | Trigger on `UserPresence.Online` only (not `Away`). | "Logs back on" == Online. Away peers are still connected; retrying on Away would be surprising. |
| D5 | Reuse the existing audio-only + exclusion + attempt-budget eligibility from `StreamAutoRetryCandidatesAsync`. | Keeps peer-online retries consistent with time-based retries and respects `Filters.Download.Exclude`. |
| D6 | Endpoints live under `TransfersController` at `downloads/retry-on-peer-online` (GET status, PUT enable, PUT disable). | Mirrors `AutoReplaceController` and the accelerated endpoints; no new controller. |
| D7 | Per-username debounce + shared cooldown maps prevent status-flap storms and double-queuing. | Rapid Online/Offline flapping and first-connect bursts must not spam peers. |

## 3. Constraints

- Do not modify `[$]` items (none exist yet).
- Backend: .NET 11, `slskd` project, EF Core, Serilog, `IOptionsMonitor<Options>`.
- Frontend: React + Semantic UI, `interfaceText`/`useInterfaceLanguage` for i18n,
  Vitest for tests.
- Auth: enable/disable require `AuthRole.ReadWriteOrAdministrator`; GET requires
  `AuthPolicy.Any`. Controller already has `ValidateCsrfForCookiesOnly`.
- `RemoteConfiguration` is **not** required (dedicated endpoints, not options overlay).
- Preserve existing behavior of time-based auto-retry and auto-replace.

## 4. Grounding references (files inspected)

- `src/slskd/Transfers/Downloads/DownloadAutoRetryService.cs` — existing retry pipeline.
- `src/slskd/Transfers/Downloads/DownloadService.cs` — `EnqueueAsync`,
  `StreamAutoRetryCandidatesAsync` (lines 1118-1169), `IDownloadService` (lines 61-200).
- `src/slskd/Core/Options.cs` — `GlobalDownloadOptions.AutoRetryOptions` (lines 1502-1561).
- `src/slskd/Transfers/AutoReplace/AutoReplaceBackgroundService.cs` — runtime toggle + JSON persistence pattern.
- `src/slskd/Transfers/AutoReplace/API/AutoReplaceController.cs` — enable/disable/status endpoints.
- `src/slskd/Transfers/API/Controllers/TransfersController.cs` — target controller (lines 48-155).
- `src/slskd/Bootstrap/TransfersServiceCollectionExtensions.cs` — DI registration (line 60).
- `src/slskd/Application.cs` — `Client_UserStatusChanged` (line 2515).
- `vendor/slskNet.Runtime/src/UserStatus.cs`, `UserPresence.cs` — event args shape.
- `src/web/src/components/Transfers/TransfersHeader.jsx` — chip row (Accelerated / Auto-Replace / Auto Reply / Hide Complete).
- `src/web/src/components/Transfers/TransferManager.jsx` — chip state + handlers (lines 124-125, 449-454, 694-728, 964-971).
- `src/web/src/lib/autoReplace.js`, `transfers.js`, `humanChallengeAutoResponse.js`, `options.js` — lib patterns.
- `src/web/public/locales/*.json` — 12 locale catalogs.
- `config/slskd.example.yml` (lines 95-111) — auto-retry config block.

## 5. Out of scope

- Changes to the time-based auto-retry cadence/limits.
- Retry of non-audio files (see Open Question Q1).
- Retry on `Away` presence (see Open Question Q2).
- Any change to `OptionsOverlay` / YAML schema beyond the new default key.

## 6. Open questions (resolve at signoff)

- **Q1:** Should peer-online retry be audio-only (reuse existing eligibility) or cover
  *all* failed downloads? **Recommendation: audio-only** (consistency, D5).
- **Q2:** Also trigger on `Away`? **Recommendation: no** (D4).
- **Q3:** Chip label — "Retry on Login" vs "Auto-Retry on Connect". **Recommendation:
  "Retry on Login"** (short, matches user's words).
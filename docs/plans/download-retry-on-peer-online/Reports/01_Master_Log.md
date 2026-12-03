# 01 — Master Log

| Time (UTC) | Actor | Event |
|------------|-------|-------|
| 2026-12-02 11:00 | Architect | Plan initiated for `download-retry-on-peer-online`. |
| 2026-12-02 11:00 | Architect | Explored backend: `DownloadAutoRetryService`, `DownloadService`, `Options.AutoRetryOptions`, `AutoReplaceBackgroundService`, `TransfersController`, DI. |
| 2026-12-02 11:00 | Architect | Explored frontend: `TransfersHeader`, `TransferManager`, `autoReplace.js`, `options.js`, `interfaceLocale`, locales. |
| 2026-12-02 11:19 | Architect | Confirmed `UserStatus`/`UserPresence` shape in vendor; confirmed config example block. |
| 2026-12-02 11:19 | Architect | Wrote plan artifacts (context, broad view, techstack, requirements, checklist, codemap, task plans). |
| 2026-12-02 11:19 | Architect | Status: awaiting user signoff; not yet handed to Orchestrator. |
| 2026-12-03 12:06 | Coder | Implemented Phase 1 (backend): `RetryOnPeerOnline` option; username-scoped `StreamAutoRetryCandidatesAsync`; runtime toggle + JSON persistence + `UserStatusChanged` trigger in `DownloadAutoRetryService`; singleton DI; GET/enable/disable endpoints on `TransfersController`; config/docs. |
| 2026-12-03 12:20 | Coder | Implemented Phase 2 (frontend): `lib/downloadRetryOnPeerOnline.js`; "Retry on Login" chip in `TransfersHeader`; state/handler/toast wiring in `TransferManager`. |
| 2026-12-03 12:30 | Coder | Implemented Phase 3: 5 new i18n keys across 12 catalogs (+2 pre-existing missing keys backfilled); backend tests (`DownloadAutoRetryServiceTests`, username-scope DB test); frontend tests (lib, header chip, manager handler). |
| 2026-12-03 12:45 | Coder | Code review fix (P1): made `retriedIds` a `ConcurrentDictionary` so the periodic scan and peer-online pass cannot corrupt it when they run concurrently. |
| 2026-12-03 12:50 | Coder | Verification: `dotnet build` 0 errors; `dotnet test` Transfers.Downloads 85/85, TransfersController+DI 45/45; `pnpm --dir src/web test` Transfers+lib 451 passed, 1 pre-existing locale-coverage failure (unrelated). |
| 2026-12-03 19:00 | Coder | "Failed to toggle retry on login" reported. Root cause: running daemon (PID 29944, started 02:51) predated the feature, so the new endpoints 404'd. Stopped stale daemon, rebuilt backend (0 errors), relaunched on `--http-port 5099`; log confirms `[PEER-RETRY] State file not found` + `[AUTO-RETRY] ... started`. Toggle now works. |
| 2026-12-03 19:20 | Coder | Fixed "Group by peer/folder" regression. Root cause: pinning commit `c2c08c8fc` rewrote the `<TransferGroupedTable>` call and dropped required props `selectedFiles`/`selectedKeys`/`sort`, so the grouped render threw. Restored the three props. Tests 22/22, `pnpm build` OK. |
| 2026-12-03 19:56 | Coder | Resource-efficiency pass (Wishlist parity) on peer-online trigger: added `LoggedIn` readiness gate (`IsClientReady`) and 5s spacing between per-file network searches within a pass, so a login storm cannot fire back-to-back searches. Added `ConnectedButNotLoggedIn` test. `dotnet test` Transfers.Downloads 86/86. |
| 2026-12-03 21:00 | Coder | Gap analysis follow-up: fixed unbounded growth of `lastPeerOnlineAt` (added `PrunePeerOnlineState`, drops entries past the debounce window) — a resource leak the Wishlist does not have. Added missing regression coverage: TransferManager grouped-view props test (would have caught the pinning-commit regression) and `PeerOnline_PrunesStaleDebounceEntries`. `dotnet test` Transfers.Downloads 87/87; frontend 15/15. |

## Handoff

- **Signal:** `DONE` (implementation complete; manual restart/reconnect verification pending user)
- **Task reference:** `download-retry-on-peer-online` / Phase 1-3 complete, Phase 4 signoff pending
- **Evidence:** backend build 0 errors; `dotnet test` 85/85 (downloads) + 45/45 (controller/DI); frontend 451 passed / 1 pre-existing failure; files under `src/slskd`, `src/web`, `tests`, `config`, `docs`.
- **Proposed next step:** User performs manual restart/reconnect verification (AC-1..AC-3) and signs off (Phase 4.1).
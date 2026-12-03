# 01 — Master Checklist

Legend: `[ ]` pending · `[~]` in progress · `[x]` verified · `[!]` critical · `[?]` blocker · `[$]` locked

- [x] **Phase 1 — Backend (options, service, API, DI)**
  - [x] 1.1 Add `RetryOnPeerOnline` to `AutoRetryOptions` (`src/slskd/Core/Options.cs`)
  - [x] 1.2 Add username filter to `StreamAutoRetryCandidatesAsync` (`IDownloadService` + `DownloadService`)
  - [x] 1.3 Add runtime toggle + JSON persistence + `UserStatusChanged` trigger to `DownloadAutoRetryService`
  - [x] 1.4 Register `DownloadAutoRetryService` as singleton for controller injection (`TransfersServiceCollectionExtensions.cs`)
  - [x] 1.5 Add GET/enable/disable endpoints to `TransfersController`
  - [x] 1.6 Document key in `config/slskd.example.yml` + `docs/config.md`
- [x] **Phase 2 — Frontend (lib, chip, wiring)**
  - [x] 2.1 New `src/web/src/lib/downloadRetryOnPeerOnline.js`
  - [x] 2.2 Add chip to `TransfersHeader.jsx` (download only, `aria-pressed`, disabled when disconnected)
  - [x] 2.3 Wire state + handler + toasts in `TransferManager.jsx`
- [x] **Phase 3 — i18n, tests, verification**
  - [x] 3.1 Add new strings to `src/web/public/locales/*.json` (5 new keys in all 12 catalogs; also backfilled 2 pre-existing missing keys)
  - [x] 3.2 Backend unit tests (service trigger, eligibility, debounce, endpoints)
  - [x] 3.3 Frontend tests (chip render/aria/onClick, handler, lib)
  - [x] 3.4 Build + automated tests pass (`dotnet build`, `dotnet test` download/controller/DI, `pnpm --dir src/web test` Transfers+lib). Manual restart/reconnect verification left to user signoff.
- [ ] **Phase 4 — Handoff**
  - [ ] 4.1 Pre-handoff summary + user signoff
  - [x] 4.2 Update `00_context.md` checkpoint; initialize `Reports/01_Master_Log.md` handoff entry

## Notes

- `pnpm --dir src/web test` has one pre-existing failure in `interfaceLocaleCoverage.test.js`
  ("provides every fixed source reference") caused by broad locale debt already present at HEAD
  (e.g. "Expand all folders", "Unlock panel", "Save to Wishlist"). Not introduced by this change.
- Backend `dotnet test` was run with a redirected `BaseOutputPath` because a running `slskd` process
  locks the default `bin` output; the code compiles with 0 errors.
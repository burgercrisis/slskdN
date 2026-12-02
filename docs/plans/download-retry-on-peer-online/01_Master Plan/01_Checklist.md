# 01 — Master Checklist

Legend: `[ ]` pending · `[~]` in progress · `[x]` verified · `[!]` critical · `[?]` blocker · `[$]` locked

- [ ] **Phase 1 — Backend (options, service, API, DI)**
  - [ ] 1.1 Add `RetryOnPeerOnline` to `AutoRetryOptions` (`src/slskd/Core/Options.cs`)
  - [ ] 1.2 Add username filter to `StreamAutoRetryCandidatesAsync` (`IDownloadService` + `DownloadService`)
  - [ ] 1.3 Add runtime toggle + JSON persistence + `UserStatusChanged` trigger to `DownloadAutoRetryService`
  - [ ] 1.4 Register `DownloadAutoRetryService` as singleton for controller injection (`TransfersServiceCollectionExtensions.cs`)
  - [ ] 1.5 Add GET/enable/disable endpoints to `TransfersController`
  - [ ] 1.6 Document key in `config/slskd.example.yml` + `docs/config.md`
- [ ] **Phase 2 — Frontend (lib, chip, wiring)**
  - [ ] 2.1 New `src/web/src/lib/downloadRetryOnPeerOnline.js`
  - [ ] 2.2 Add chip to `TransfersHeader.jsx` (download only, `aria-pressed`, disabled when disconnected)
  - [ ] 2.3 Wire state + handler + toasts in `TransferManager.jsx`
- [ ] **Phase 3 — i18n, tests, verification**
  - [ ] 3.1 Add new strings to `src/web/public/locales/*.json`
  - [ ] 3.2 Backend unit tests (service trigger, eligibility, debounce, endpoints)
  - [ ] 3.3 Frontend tests (chip render/aria/onClick, handler, lib)
  - [ ] 3.4 Build + test + manual restart/reconnect verification
- [ ] **Phase 4 — Handoff**
  - [ ] 4.1 Pre-handoff summary + user signoff
  - [ ] 4.2 Update `00_context.md` checkpoint; initialize `Reports/01_Master_Log.md` handoff entry
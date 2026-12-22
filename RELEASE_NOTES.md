# slskdn++ 20261222 — First Release

Released: 2026-12-22

Compare: [1f7bd02da...main](https://github.com/burgercrisis/slskdNPlusPlus/compare/1f7bd02da...main)

## Highlights

### User-facing changes

#### Added

- **Peer/folder grouped transfer view:** Transfers grouped by peer or folder with one-click folder download. Pinned groups render as stacked fixed bars with cumulative offsets.
- **Load-all control:** "Load all remaining" action fetches every outstanding active/unsuccessful record in a single step, with bail-out when document hidden or cursor stops advancing.
- **Inline search detail edit:** Edit button in search detail header modifies current search. Opens shared WishlistModal when linked to wishlist item, otherwise collects new phrase/filters.
- **Persistent search detail panels:** LockablePanel wrapper and PinnedPanelsProvider pin panels to top of scroll container. Pinned IDs persist per browser; multiple panels stack via ResizeObserver-measured offsets.
- **Transfer group pinning and unified pin controls:** Transfer groups pinnable; single external control drives multiple lockable panels. SearchDetail uses one lock button for header + options panes.
- **Wishlist header/toolbar pin:** Single lock button pins both wishlist header and filter/view toolbar as a unit.
- **Wishlist delete confirmation:** Configurable `confirmWishlistDelete` preference (default off) skips confirmation dialog. Applies to wishlist row/card and SearchDetail.
- **Wishlist deletion from search detail:** Destructive action for searches backed by wishlist item. Prompts confirmation, captures item for real Undo toast, navigates back to wishlist.
- **Search-wishlist linking:** Searches persist `wishlistItemId` through DTO/controller. `useWishlistItemMatch` hook prefers stored ID or resolves unique searchText match.
- **Save search to wishlist:** "Save to Wishlist" button opens WishlistModal pre-populated with current search text/filters. WishlistModal exported for reuse.
- **UI chips and expand-all:** Group toggles → chip-style buttons. "Expand all"/"Collapse all" chips for peer and folder levels when grouped.
- **Wishlist summary counters:** "With Findings" (searches with visible hits) and "New (<24h)" (requests added last day). Neutral basic label styling.
- **Auto-find more files:** Opt-in `autoFindMoreFiles` (default off) auto-runs Find More Files for every folder when search opened. Controls on Search/Wishlist pages and Experience Settings. `getFullDirectory` refactored to functional setState.
- **Custom theme designer:** WCAG 2.2 AA designer with color wheel (ARIA slider), DesignerControls (harmony/variant/base), ContrastReport, themed randomizers, per-parameter randomize, base-colour locks. Live-preview, save custom dark theme persisted (`slskdn-custom-theme`).
- **Color/custom-theme libraries:** lib/color (types, converters, OkLCh/HSL math, harmony, WCAG contrast module). lib/theme/customTheme (config schema, validation, buildCustomTheme with AA enforcement). Invertible square-to-disk mapping for inner dial.
- **Theme designer inner dial as two-axis canvas field:** Canvas bilinear field — vertical = absolute lightness, horizontal = contrast. Low contrast compresses range toward base color. Fixed-resolution paint scaled via CSS.
- **Themed randomizers and base-colour locks:** 12 curated randomizers (Chaos, Cyberpunk, Cinematic, Pastel, Retro, Vivid, Earthy, Pop Art, Midnight, Psychedelic, Warm, Cool). Per-parameter randomize + RandomizerLocks. Injectable RNG for deterministic tests.
- **Retry on Login chip:** "Retry on Login" chip in TransfersHeader (downloads only) surfaces retry-on-peer-online toggle. Toast feedback, descriptive popup. State loaded with auto-replace/accelerated mode.
- **Login-triggered download retry sweep:** Immediate retry sweep on successful login. SemaphoreSlim single-flight guard against reconnect storms. Unit tests for enabled/disabled/client-ready states.
- **Re-queue failed downloads on peer online:** Event-driven complement to periodic auto-retry. New `transfers.download.auto_retry.retry_on_peer_online` option (env `DOWNLOAD_RETRY_ON_PEER_ONLINE`, default false). DownloadAutoRetryService singleton with runtime toggle persisted to `download-retry-on-peer-online-state.json`. 30s debounce, 5s per-file spacing. GET/PUT `downloads/retry-on-peer-online` endpoints.

#### Changed

- **Footer branding:** Fork labeled "slskdn++", upstream reads "slskdN and slskd".
- **Wishlist delete dialog:** Semantic Confirm → explicit Modal with scoped CSS on themed surface.
- **Pinned panels docking:** Sticky → fixed docking beneath nav. Compact pinned Search header/options as top-bar extension.
- **Theme system overhaul:** Palette scales remapped to per-mode `[lo, hi]` windows. Secondary accent from harmony rule with own saturation factor. Body text first-class in `Scales` (`text` + `textDirection`). Surface scale from wheel base hue. Inner dial saturation floor. Semantic UI dark-mode labels/messages use guarded theme text on inset surface. Custom themes restore per App instance.
- **Large download handling:** Client-side batching splits file list into 48 KB batches with shared batchId (uuid v4). O(n) serialization, greedy accumulation with exact JSON sizing. Per-batch failures aggregated into single rejection preserving axios error.response shape.
- **Management API:** Exempted from NetworkGuard 64 KB body-size cap. `NetworkGuardOptions.BodySizeExemptPrefixes` (default `/api`) with segment-aware `IsBodySizeExempt` and `StripUrlBase`. Kestrel `Web.MaxRequestBodySize` remains hard ceiling.
- **Dependency updates:** pnpm 12.4.1 → 12.23.0 across root packageManager, GH Actions, docs, packaging validator. eslint-plugin-import → `eslint-plugin-import-x` ^4.18.1. `@pnpm/exe` in lockfile.
- **Documentation:** Removed obsolete download plans (re-key/UX, downloads-grouping). Removed completed plan archives (custom theme, large-folder 413, peer-online retry). Added plans for three upcoming features. Tracked custom theme and retry implementations.

#### Fixed

- **Theme persistence:** Restores on remount. String "null" treated as absent.
- **Theme designer inner dial:** Vertical lightness ramp, horizontal contrast overlay, crosshair, live readout, drag hint.
- **Code-review findings (39 merged):** 22 fixed, 7 false positives, 10 deferred. Documented in `docs/design/code-review-findings.md`.
- **Retry passes (follow-up):** Shared gate serializes periodic + login sweeps. Pending peer set drains peers coming online during active pass. `EnqueueAsync` per-file `Failed` releases retry claim. Non-ASCII usernames skip SQL `LOWER()` predicate. SecurityMiddleware exemptions/URL base resolved per request. guardScales nudges roll back if breaking passing pair. Search-result directories marked fetched only after successful auto-fetch. Full hex validation in `hexToRgb` including alpha.
- **Auth-on-demand for exempt bodies:** SecurityMiddleware authenticates on-demand for oversized exempt requests (runs before `UseAuthentication`). Fail-closed when auth unavailable. Test-auth integration host in production pipeline.
- **Search auto-fetch visibility:** Defer while tab hidden, resume on visibilitychange, stop cleanly on unmount.
- **Retry service lifetime:** Stop disposing CancellationTokenSource while tokens may register. Drop event passes without lifetime token.
- **Log sanitization:** Peer usernames/filenames/exceptions sanitized in DownloadAutoRetryService failure logs.
- **WCAG guard accuracy:** Recompute report/allPass from final scales; record current value for adjustment.before so background nudges don't leave stale passing report.
- **hexToRgb validation:** Full hex string validation (4-digit expansion, non-hex rejection).
- **Test fixes:** Login-sweep mock for two-argument `StreamAutoRetryCandidates` overload; prune test respects 64-entry floor.
- **Peer-online retry concurrency/lifetime/logging:**
  - Atomic claim via `retriedIds.TryAdd` before enqueue in periodic + peer-online passes.
  - Per-peer debounce timestamp written after single-flight slot acquired.
  - Peer-online passes tied to hosted service lifetime via linked CancellationTokenSource.
  - Peer usernames validated (length + control chars) at event boundary.
  - Peer-controlled usernames/filenames sanitized before logging.
  - Debounce map pruned only above small floor to avoid O(n) during mass-reconnect.

#### Security

- **Authentication:** Auth-on-demand for exempt bodies; `/api` body-size exemption auth-gated; empty `body_size_exempt_prefixes` = no exemptions (fail-closed).
- **Peer filter in SQL:** `StreamAutoRetryCandidatesAsync` pushes peer filter into SQL (`LOWER(Username) == normalized`).
- **Dependency updates:** Vulnerable frontend dependency resolutions updated.
- **CI/CD packaging:** Chocolatey verified before upload; release URLs fixed; Chocolatey install cleans up on uninstall; copyright + pinned app icon; Windows publisher recognized.
- **Release metadata:** Stable metadata to 2026111723-slskdn.354; builds/distribution upgraded to .NET 11.

---

## Assets

- Linux (x64, arm64, musl)
- Windows (x64)
- macOS (x64, arm64)
- Docker: `ghcr.io/burgercrisis/slskdNPlusPlus:latest`
- AUR: `slskdN-bin`, `slskdN`
- Nix: `flake.nix`

---

*This is the first release of slskdn++, a curated distribution of slskdN. Covers all changes from fork base `1f7bd02da` (feat: peer/folder grouped view) to `main` at `66205cc07`.*
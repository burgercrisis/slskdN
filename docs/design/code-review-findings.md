# Code Review Findings — UI/UX Enhancements Branch

Comprehensive review of `UI-Organization-ETC-enhacements` (local branch diff, 40 commits
ahead of `main`). Six criteria were run (architecture, security, performance, code-quality,
requirements-compliance, bugs); findings were merged, deduplicated and prioritized.

Every finding was verified against the actual code before any fix. Status:
✅ fixed · ✖ false positive (does not apply / intentional) · ⏭ deferred (real but out of
scope / high risk-to-benefit for this pass).

## P1 — Major

| # | Finding | Location | Status |
|---|---------|----------|--------|
| 1 | Check-then-act race on `retriedIds` can double-enqueue | DownloadAutoRetryService.cs | ✅ atomic `TryAdd` claim before enqueue (both passes) |
| 2 | Peer online event dropped (debounce consumed) while a pass is active | DownloadAutoRetryService.cs | ✅ debounce written only after single-flight is acquired |
| 3 | `/api` body-size exemption path-based, not auth-based | SecurityMiddleware.cs | ✅ exemption now requires an authenticated principal |
| 4 | "Button label on accent 4.5:1" WCAG pair never enforced | customTheme.ts | ✖ false positive — pair exists (`surface:10` on `primary:5`, line 193) |
| 5 | Per-peer retry streams full failed set, filters in memory O(P×F) | DownloadService.cs | ✅ peer filter pushed into SQL (`LOWER(Username) == normalized`) |

## P2 — Minor

| # | Finding | Location | Status |
|---|---------|----------|--------|
| 6 | Empty `body_size_exempt_prefixes: []` falls back to default | SecurityMiddleware.cs | ✅ empty list now means "no exemptions" |
| 7 | Exempt-prefix match case-insensitive on case-sensitive servers | SecurityMiddleware.cs | ✖ false positive — ASP.NET Core routing is case-insensitive |
| 8 | Per-request prefix re-normalization allocations | SecurityMiddleware.cs | ⏭ negligible (1-element default; factory reads options per request) |
| 9 | Client-supplied `WishlistItemId` unvalidated | SearchesController.cs | ⏭ needs wishlist-service DI; single-tenant, low impact |
| 10 | Peer-online pass on global token, not service lifetime | DownloadAutoRetryService.cs | ✅ linked `lifetimeCts` from `ExecuteAsync` |
| 11 | Peer username used as target with no validation | DownloadAutoRetryService.cs | ✅ `IsValidUsername` (length + control chars) |
| 12 | Peer username/filename logged unsanitized | DownloadAutoRetryService.cs | ✅ `LoggingSanitizer` on all peer-controlled log values |
| 13 | Batch sizing omits per-file `batchId` bytes | transfers.js | ✅ `batchId` injected before sizing |
| 14 | Secondary scale used as foreground/second accent | customTheme.ts | ✖ false positive — `accent-warm` = primary; `color-subtle` = validated secondary tint; rotation is +30° |
| 15 | `guardScales` never nudges background as documented | wcag.ts | ✅ background-nudge fallback added |
| 16 | Inner-dial canvas repaints ~10k px per pointer move | ColorWheel.jsx | ✅ coalesced to one repaint per animation frame |
| 17 | Wheel conic-gradient recomputed per lightness change | ColorWheel.jsx | ✅ quantized lightness rebuild |
| 18 | Grouped table rebuilds rows every render | TransferGroupedTable.jsx | ✅ memoized pinned/non-pinned split + `keys` |
| 19 | Auto "Find More Files" unbounded sequential browses | Response.jsx | ✅ global concurrency cap (4) + skip when tab hidden |
| 20 | Two divergent pinning abstractions | TransferGroupedTable.jsx / LockablePanel.css | ⏭ large refactor; unify behind provider (follow-up) |

## P3 — Suggestions

| # | Finding | Location | Status |
|---|---------|----------|--------|
| 21 | Options read at construction; runtime changes ignored | SecurityMiddleware.cs | ✅ factory now resolves `IOptions`/`IOptionsMonitor` per request (the earlier "false positive" disposition was incorrect: the values were captured once at pipeline build) |
| 22 | Debounce map fully pruned per online event O(n²) burst | DownloadAutoRetryService.cs | ✅ prune only above a 64-entry floor |
| 23 | Module-level cache `cachedCustomConfig` | themes.js | ✖ intentional memoization keyed by config reference |
| 24 | Module-level TTL cache/in-flight `useWishlistItemMatch` | useWishlistItemMatch.js | ✖ intentional short-TTL cache |
| 25 | CSS mapping duplicated (buildCustomCssOverrides vs computeCssOverrides) | customTheme.ts / themes.js | ⏭ risky cross-module refactor (follow-up) |
| 26 | `buildScalesFromGroups` mixes concerns | customTheme.ts | ⏭ large split; risky (follow-up) |
| 27 | Magic lightness window numbers | customTheme.ts | ✅ named `PAGE_LIGHTNESS` |
| 28 | `randomizeThemed` ~120-line switch | randomizers.ts | ⏭ works and is fully tested; refactor is cosmetic |
| 29 | `resolveColor`/`isAdjustable`/`setColor` re-parse ref | wcag.ts | ✅ shared `parseReference` helper |
| 30 | `let` vs `const` in adjustLightnessForContrast | wcag.ts | ✖ false positive — `rgb`/`candidate` are reassigned |
| 31 | `hexToRgb` pads 4/5-char hex | converters.ts | ✅ malformed lengths rejected |
| 32 | GLITCH `flippedDelta` always `-delta` | variants.ts | ✅ simplified to `-delta` |
| 33 | Theme-restore chain duplicated in App.jsx | App.jsx | ⏭ critical path; extraction deferred (follow-up) |
| 34 | Grouping computed twice per data change | TransferManager.jsx | ⏭ needs shared selector refactor (follow-up) |
| 35 | `pinnedGroupsWithLayout` recomputed every render | TransferGroupedTable.jsx | ✅ memoized |
| 36 | `harmonyPoints` not memoized during drag | ColorWheel.jsx | ✅ memoized |
| 37 | `TransferGroupedTable` mixes 3 components | TransferGroupedTable.jsx | ⏭ large split (follow-up) |
| 38 | Sort key recomputed inside comparator | transferSort.js | ✅ decorate-sort-undecorate |
| 39 | Retry method length + duplicated plan/enqueue logic | DownloadAutoRetryService.cs | ⏭ pure refactor; deferred to avoid risk |

## Summary

- **Fixed:** 1, 2, 3, 5, 6, 10, 11, 12, 13, 15, 16, 17, 18, 19, 21, 22, 27, 29, 31, 32, 35, 36, 38 (23)
- **False positives:** 4, 7, 14, 23, 24, 30 (6)
- **Deferred (real, follow-up):** 8, 9, 20, 25, 26, 28, 33, 34, 37, 39 (10)

Deferred items are all either large/risky refactors (25, 26, 33, 34, 37, 39, 20) or
low-impact/negligible (8, 9, 28) and are documented for a dedicated follow-up pass.

## Follow-up verification (2026-12-10)

Re-audit of the ✅ items found three defects in the fixes themselves, now corrected:

- #3: the auth-gated exemption was unreachable in production — the security middleware
  runs before `UseAuthentication`, so `context.User` was always anonymous. It now
  authenticates on demand (default scheme, fail-closed) for oversized requests on an
  exempt prefix; unit and integration tests were updated to cover both paths.
- #19: the hidden-tab skip permanently abandoned the remaining directories for a
  search response. Auto-fetch now defers while hidden and resumes on
  `visibilitychange` / next update, tracking fetched directories per component.
- #15: `guardScales` reported ratios/`allPass` from intermediate states, so a later
  background nudge could break an earlier pair while the report still claimed a pass.
  The report is now recomputed from the final scales, and `adjustment.before` records
  the current value at adjustment time.

Also closed in the same pass: residual unsanitized peer values in
`DownloadAutoRetryService` failure logs (#12 follow-through), a
`CancellationTokenSource` dispose race on service shutdown (#10 follow-through), and
`hexToRgb` accepting partially-valid hex via `parseInt` (#31 follow-through; 4-digit
hex is now expanded). The remaining assessments stand — in particular #5's SQL
pushdown still materially reduces streamed candidates; an index-seek variant would
require a collation index and was judged disproportionate.

## Follow-up verification (2026-12-11)

Re-audit of the follow-ups above found further defects in the fixes themselves, now corrected:

- #1: `TryAdd` claims happened after alternate-source resolution, and the login gate did
  not serialize against the periodic loop, so concurrent sweeps duplicated resolution
  work. The periodic loop and login sweeps now share `sweepGate`; peer passes also drain
  peers that came online while a pass was active instead of dropping their events.
- #1/#19 (enqueue loops): both loops ignored `EnqueueAsync`'s per-file `Failed` result,
  counting failed files as re-queued and retaining their claims for the process lifetime.
  Failed files now release their claim and do not burn an attempt.
- #3: empty-list exemption semantics interact with the configuration binder; a
  `network_guard` section without `body_size_exempt_prefixes` retains the `/api` default
  (pinned by test). The middleware factory also now resolves security/url-base options
  per request (#21), so configuration reloads take effect.
- #5: SQLite `LOWER()` folds ASCII only; non-ASCII usernames now skip the SQL peer
  predicate and rely on the in-memory filter.
- #15: `guardScales` background nudges could break an earlier passing pair. Nudges are
  now rolled back when they would break a currently passing pair or fail to improve the
  current pair.
- #19: auto-fetch marked directories fetched before the request completed, abandoning
  failures. Directories are now marked only after a successful load.
- #31: `hexToRgb` ignored non-hex alpha digits; the full string is now validated.
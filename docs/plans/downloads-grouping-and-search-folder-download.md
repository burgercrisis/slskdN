# Plan: Downloads peer/folder grouping + Search one-click folder download

Two independent, additive UX improvements to the web app (`src/web`, served at
`localhost:5030`). No backend/API changes are required — both features are
pure client-side over data the UI already holds.

- **Feature A — Downloads/Uploads grouped view:** an opt-in "Group by peer →
  remote folder" mode with collapsible peer sections and collapsible folder
  sections, retaining every existing column and per-row action, plus per-peer
  and per-folder Retry / Cancel / Remove (Trash) / Info actions.
- **Feature B — Search folder download:** a one-click "Download" button on each
  result folder in the Search detail view that queues every (non-locked) file in
  that folder without manually selecting them.

Both features are gated behind saved view preferences so the current flat table
and current Search behavior remain the default.

---

## Current state (verified)

### Downloads / Uploads

- `src/web/src/components/Transfers/TransferManager.jsx`
  - Owns the transfer store, filters (`filteredTransfers`), selection, and the
    bulk actions `retryAll`, `cancelAll`, `removeAll` (which already accept an
    arbitrary array of file records).
  - Renders `<TransferTable … transfers={filteredTransfers} sort=… />`.
  - View state comes from `loadTransferViewState(direction)` /
    `saveTransferViewState` (`src/web/src/lib/transferViewPreferences.js`).
- `src/web/src/components/Transfers/TransferTable.jsx`
  - Virtualized flat table using `react-window` `List` (fixed `ROW_HEIGHT = 28`).
  - Contains the column header (sort, drag-reorder, resize, column chooser) and
    the memoized `Row` (all cell rendering + per-row Retry/Cancel/Remove/Info).
  - Column model: `src/web/src/lib/transferColumns.js` (`ALL_COLUMNS`,
    `visibleColumnDefinitions`, persisted order/visibility/widths).
- `src/web/src/lib/transfers.js` — `isStateRetryable`, `isStateCancellable`,
  `isStateRemovable`, `isStateSucceeded`, `formatTransferState`, etc.
- `src/web/src/lib/transferStore.js` — `transferKey(transfer)` stable identity.
- `react-window` is `^2.3.4` (v2 API: `List` with `rowComponent` / `rowCount` /
  `rowHeight` / `rowProps`; `rowHeight` accepts a function).
- Tests: `TransferTable.test.jsx`, `TransferManager.test.jsx` (Vitest +
  Testing Library, `ResizeObserver` stubbed).

### Search

- `src/web/src/components/Search/Detail/SearchDetail.jsx` — renders one
  `<Response>` per peer.
- `src/web/src/components/Search/Response.jsx` — per-peer card; builds a
  `tree` of `directory -> files[]` and renders a `<FileList>` per directory with
  a `footer` (currently "Find More Files" + optional "Ignore for Wishlist").
  `this.download(username, files)` already handles both bridged (mesh/pod) and
  plain Soulseek downloads via `transfers.download(...)` /
  `buildSearchItemActionPath(...)`.
- `src/web/src/components/Shared/FileList.jsx` — presentational folder table
  with select-all checkbox; renders the `footer` prop.
- Tests: `Response.test.jsx` (Vitest + Testing Library).

---

## Feature A — Grouped Downloads/Uploads view

### A1. View preference

`src/web/src/lib/transferViewPreferences.js`
- Extend `DEFAULT_TRANSFER_VIEW_STATE` with `groupBy: 'none'`.
- Add `VALID_GROUP_BY = new Set(['none', 'peer-folder'])` and normalize
  `groupBy` in `normalizeState` (default `'none'`).
- No migration needed; absent field falls back to `'none'`.

### A2. Grouping utilities (new file)

`src/web/src/lib/transferGrouping.js`
- `groupTransfersByPeerFolder(transfers)` → array of peer groups:
  ```
  [{
    username,
    files,                 // all files for the peer (already filtered)
    totalSize,             // sum of size
    counts: { active, queued, completed, failed },
    folders: [{
      directory,           // getDirectoryName(filename) || '-'
      files,
      totalSize,
      counts: { … },
    }],
  }]
  ```
  - Peers sorted by `username` (locale-aware, case-insensitive).
  - Folders sorted by `directory`.
  - Files within a folder keep the caller's current sort order (pass the
    already-sorted array in; do not re-sort) — preserves the active column sort.
- `groupKeyPeer(username)` → `peer:<username>`;
  `groupKeyFolder(username, directory)` → `folder:<username>\u0000<directory>`.
- `buildGroupedDisplayRows(groups, collapsedKeys)` → flat list of display items
  for virtualization:
  ```
  [{ type:'peer', height:34, group, key },
   { type:'folder', height:30, group, folder, key },   // only if peer open
   { type:'file', height:28, transfer, key }]          // only if folder open
  ```
  - `collapsedKeys` is a `Set` of peer/folder keys that are collapsed.
  - Default (nothing collapsed) = fully expanded.
- `getGroupFiles(groupOrFolder)` helper returning the file array for actions.
- Unit-testable, no React.

### A3. Shared row/header extraction (refactor, DRY)

To keep the grouped view visually and behaviorally identical at the row level,
extract the existing pieces from `TransferTable.jsx` into shared modules used by
both the flat and grouped tables:

- `src/web/src/components/Transfers/TransferRow.jsx`
  - The current memoized `Row` (all `cellContent` + per-row action buttons),
    parameterized by `transfer`, `selected`, `cols`, `widths`, `direction`,
    handlers, and `style`.
- `src/web/src/components/Transfers/TransferTableHeader.jsx`
  - The current header row: sort toggles, drag-reorder, resize handles, column
    chooser, reset-widths. Receives `colState`, `sort`, and callbacks
    (`onSortChange`, `onToggleVisible`, `onSetColumnWidth`, `onResetWidths`,
    drag handlers) as props.
- `TransferTable.jsx` (flat) keeps its own `colState` + drag/resize state and
  composes `TransferTableHeader` + `List` of `TransferRow`.
- **Regression guard:** existing `TransferTable.test.jsx` must still pass
  unchanged (behavioral parity for the flat view).

> Fallback if extraction proves too invasive: keep the header in a thin
> `TransferTableShell` wrapper and pass a `renderRow(item, style)` prop; the
> grouped view supplies its own row dispatcher. Either way the flat view's
> public props/behavior stay identical.

### A4. Grouped table component (new file)

`src/web/src/components/Transfers/TransferGroupedTable.jsx`
- Props mirror `TransferTable` plus `onRetryFiles`, `onCancelFiles`,
  `onRemoveFiles` (arrays of file records) and `collapsedKeys` /
  `onToggleCollapse`.
- Renders `TransferTableHeader` (same columns/sort/resize/chooser) followed by a
  virtualized `List`:
  - `rowCount = displayRows.length`
  - `rowHeight = ({ index }) => displayRows[index].height`
  - `rowComponent` dispatches on `item.type`:
    - `peer` → `TransferGroupHeader` (level = peer)
    - `folder` → `TransferGroupHeader` (level = folder)
    - `file` → `TransferRow`
  - `key` includes a collapse signature so the list remounts cleanly when
    sections toggle (v2 `List` does not auto-invalidate a function `rowHeight`).
- `TransferGroupHeader` (same file or `TransferGroupHeader.jsx`):
  - Full-width band (not column-aligned) with:
    - chevron toggle (aria-expanded), name (peer or folder), aggregate
      `size` + `counts` summary.
    - select-all checkbox for the group (tri-state) wired to
      `onSelectAll(files, checked)`.
    - Action buttons: **Retry** (green, if any retryable), **Cancel** (red, if
      any cancellable), **Remove/Trash** (if any removable), **Info** (popup
      summarizing counts/size). Each button calls the matching
      `on*Files(groupFiles)` handler.
  - Uses logical CSS properties + `dir` awareness for RTL.

### A5. Wire into TransferManager

`src/web/src/components/Transfers/TransferManager.jsx`
- Read `groupBy` from `viewState`; `updateViewState({ groupBy })`.
- Add a "Group by peer/folder" toggle (checkbox or small dropdown) in the
  existing `.transfer-filter-bar` (next to status chips / search).
- Track `collapsedKeys` in component state (optionally persisted per direction
  via a new key in `transferViewPreferences` — default: none collapsed).
- Render:
  - `groupBy === 'none'` → existing `<TransferTable>`.
  - `groupBy === 'peer-folder'` → `<TransferGroupedTable>` with
    `transfers={filteredTransfers}` and
    `onRetryFiles={retryAll}` / `onCancelFiles={cancelAll}` /
    `onRemoveFiles={removeAll}`.
- Selection handlers (`handleSelectAll`, `handleSelectionChange`) are reused
  unchanged; grouped select-all calls `handleSelectAll(files, checked)`.

### A6. Styles

`src/web/src/components/Transfers/Transfers.css`
- `.transfer-group-header` band styling (sticky-under-header optional, hover,
  selected), `.transfer-group-header.is-peer` vs `.is-folder` indentation,
  dark-mode variants, chevron rotation, action button sizing consistent with
  `.transfer-cell-actions`.

---

## Feature B — Search one-click folder download

### B1. Folder download button

`src/web/src/components/Search/Response.jsx` (render, inside the
`Object.keys(tree).map(directory => <FileList … footer={…} />)` block)
- Compute `const folderFiles = tree[directory].filter((f) => !f.locked);`
- Add a green **Download** button as the first item in the existing
  `footer` `Button.Group`:
  - `content={interfaceText("Download")}`, `icon="download"`.
  - `disabled={downloadRequest === 'inProgress' || folderFiles.length === 0}`.
  - `onClick={() => this.download(response.username, folderFiles)}`.
  - Tooltip: "Queue all {count} files in {directory} from {username} for
    download; locked files are skipped."
  - Optional label showing `{count}` files / total size (reuse
    `getSelectedSize`/`formatBytes`).
- Locked files are excluded (they cannot be transferred); if a folder is fully
  locked the button is disabled.
- Reuses the existing `download()` path, so bridged (mesh/pod) vs plain
  Soulseek routing and destination selection work unchanged.

### B2. (Optional) discoverability

- Keep the existing per-folder select-all checkbox in `FileList` as-is; the new
  Download button is additive and does not alter selection semantics.

### B3. Styles

`src/web/src/components/Search/Search.css`
- Minor spacing tweak for the folder footer button group if needed (reuse
  existing `.filelist` styles; no new layout).

---

## Testing

### Unit (Vitest + Testing Library) — required

- `src/web/src/lib/transferGrouping.test.js`
  - groups by peer then folder; folder/file ordering; aggregate size + counts;
  - `buildGroupedDisplayRows` includes/excludes folder+file rows per collapse
    set; stable keys.
- `src/web/src/lib/transferViewPreferences.test.js` (extend if present)
  - `groupBy` defaults to `'none'`, persists, normalizes invalid values.
- `src/web/src/components/Transfers/TransferGroupedTable.test.jsx`
  - renders peer + folder headers and file rows with all configured columns;
  - collapse/expand toggles rows; per-peer and per-folder Retry/Cancel/Remove
    call handlers with exactly that group's files; Info popup renders summary;
  - select-all per group selects that group's files.
- `src/web/src/components/Transfers/TransferTable.test.jsx`
  - unchanged; must still pass (flat-view regression guard).
- `src/web/src/components/Search/Response.test.jsx` (extend)
  - folder Download button calls `transfers.download` with the folder's
    non-locked files; excludes locked files; disabled while a download is in
    progress and when the folder has no downloadable files.

### E2E (Playwright) — recommended, minimal

- `src/web/e2e/search.spec.ts`: after loading a completed search, click a
  folder's Download button and assert a download is enqueued (network/queue
  assertion consistent with existing search e2e patterns).
- Optional new `e2e/downloads-grouping.spec.ts`: toggle "Group by peer/folder",
  assert peer and folder sections render and collapse.

### Commands

```
cd src/web
pnpm install            # node_modules not currently present
pnpm test               # vitest run
pnpm run build          # type/build check
pnpm test:e2e           # playwright (optional)
```

---

## Risks & mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| `react-window` v2 function `rowHeight` behaves differently than expected | Grouped rows mis-measure | Verify v2 API first; fallback to `VariableSizeList` or a precomputed heights array; collapse remount via `key`. |
| Refactor of shared header/row regresses flat table | Existing Downloads view breaks | Keep flat props/behavior identical; rely on unchanged `TransferTable.test.jsx`; land refactor as its own commit. |
| Large grouped lists (many peers/files) | Render jank | Flatten + virtualize; loaded rows are bounded by existing paging (100 active / 250 history). |
| New strings missing localization | Inconsistent i18n | Route all new labels/tooltips through `interfaceText` / `t` like neighboring code. |
| RTL layout for group bands | Misalignment in Arabic | Use logical properties + existing `dir` helpers. |
| Folder download includes locked files | Failed/queued locked items | Filter `!f.locked`; disable when none remain. |

---

## Sequencing (each step ships standalone)

1. **A1 + A2** — preference + pure grouping utils (+ unit tests). No UI change.
2. **A3** — extract shared row/header; flat view unchanged (green tests).
3. **A4 + A5 + A6** — grouped table + Manager wiring + CSS (+ unit tests).
4. **B1 + B3** — Search folder download button (+ tests).
5. **B2/e2e** — optional e2e coverage.

No backend, API, or schema changes. Feature A defaults to `groupBy: 'none'` and
Feature B is purely additive, so existing users see no behavior change until they
opt in.
import { interfaceText, interfaceTextProps, useInterfaceLanguage } from "../../lib/interfaceLocale";
import {
  isStateCancellable,
  isStateRemovable,
  isStateRetryable,
} from '../../lib/transfers';
import { transferKey } from '../../lib/transferStore';
import { sortTransfers } from '../../lib/transferSort';
import { formatBytes } from '../../lib/util';
import { visibleColumnDefinitions } from '../../lib/transferColumns';
import {
  buildGroupedDisplayRows,
  groupTransfersByPeerFolder,
  peerGroupKey,
} from '../../lib/transferGrouping';
import TransferRow from './TransferRow';
import TransferTableHeader from './TransferTableHeader';
import { useTransferColumnState } from './useTransferColumnState';
import React, { useLayoutEffect, useMemo, useRef, useState, useEffect } from 'react';
import { Button, Checkbox, Icon, Popup } from 'semantic-ui-react';
import { List } from 'react-window';

const filterByState = (files, predicate) => files.filter((file) => predicate(file.state));

const TransferGroupHeader = ({
  level,
  title,
  files,
  collapsed,
  onToggle,
  selectedKeys,
  onSelectAll,
  direction,
  onRetryFiles,
  onCancelFiles,
  onRemoveFiles,
  pinned,
  onPinGroup,
}) => {
  const { t, languageFor, directionFor } = useInterfaceLanguage();
  const localized = (source, parameters) => (
    <span lang={languageFor(source)} dir={directionFor(source)}>
      {t(source, parameters)}
    </span>
  );

  const totalSize = files.reduce((total, file) => total + (Number(file.size) || 0), 0);
  const retryable = direction === 'download' ? filterByState(files, isStateRetryable) : [];
  const cancellable = filterByState(files, isStateCancellable);
  const removable = filterByState(files, isStateRemovable);
  const allSelected = files.length > 0 && files.every((file) => selectedKeys.has(transferKey(file)));
  const someSelected = files.some((file) => selectedKeys.has(transferKey(file)));

  const summary = [
    localized('{count} files', { count: files.length }),
    formatBytes(totalSize),
  ];

  return (
    <div
      className={`transfer-group-header is-${level}${collapsed ? ' is-collapsed' : ''}`}
      role="row"
    >
      <div className="transfer-group-main">
        <Button
          aria-expanded={!collapsed}
          aria-label={collapsed ? localized('Expand {title}', { title }) : localized('Collapse {title}', { title })}
          basic
          className="transfer-group-toggle"
          compact
          icon
          onClick={onToggle}
          type="button"
        >
          <Icon name={collapsed ? 'chevron right' : 'chevron down'} />
        </Button>
        <Button
          aria-pressed={pinned}
          aria-label={pinned ? interfaceText('Unpin group') : interfaceText('Pin group')}
          basic
          className="transfer-group-toggle"
          compact
          icon
          onClick={onPinGroup}
          type="button"
        >
          <Icon name={pinned ? 'lock' : 'lock open'} />
        </Button>
        <Checkbox
          aria-label={localized('Select all files in {title}', { title })}
          checked={allSelected}
          fitted
          indeterminate={someSelected && !allSelected}
          onChange={(_, data) => onSelectAll(files, data.checked)}
          style={{ transform: 'scale(0.85)' }}
        />
        <span className="transfer-group-title">{title}</span>
        <span className="transfer-group-summary">{summary.join(' · ')}</span>
      </div>
      <div className="transfer-group-actions">
        {direction === 'download' && retryable.length > 0 && (
          <Popup
            content={interfaceText("Retry all failed downloads in this group.")}
            position="top center"
            trigger={
              <Button
                aria-label={interfaceText("Retry group")}
                color="green"
                icon="redo"
                onClick={() => onRetryFiles(retryable)}
                size="mini"
                {...interfaceTextProps("Retry group")}/>
            }
           {...interfaceTextProps("Retry all failed downloads in this group.")}/>
        )}
        {cancellable.length > 0 && (
          <Popup
            content={interfaceText("Cancel all active or queued transfers in this group.")}
            position="top center"
            trigger={
              <Button
                aria-label={interfaceText("Cancel group")}
                color="red"
                icon="x"
                onClick={() => onCancelFiles(cancellable)}
                size="mini"
                {...interfaceTextProps("Cancel group")}/>
            }
           {...interfaceTextProps("Cancel all active or queued transfers in this group.")}/>
        )}
        {removable.length > 0 && (
          <Popup
            content={interfaceText("Remove all completed transfers in this group from the list.")}
            position="top center"
            trigger={
              <Button
                aria-label={interfaceText("Remove group")}
                icon="trash alternate"
                onClick={() => onRemoveFiles(removable)}
                size="mini"
                {...interfaceTextProps("Remove group")}/>
            }
           {...interfaceTextProps("Remove all completed transfers in this group from the list.")}/>
          )}
        <Popup
          content={interfaceText("Show aggregate details for this group.")}
          position="top center"
          trigger={
            <Button
              aria-label={interfaceText("Group info")}
              icon="info"
              size="mini"
              {...interfaceTextProps("Group info")}/>
          }
          {...interfaceTextProps("Show aggregate details for this group.")}>
          <Popup.Content>
            <div className="transfer-group-info">
              <div>{localized('Files: {count}', { count: files.length })}</div>
              <div>{localized('Total size: {size}', { size: formatBytes(totalSize) })}</div>
              <div>{localized('Active: {count}', { count: retryable.length + cancellable.filter((f) => f.state === 'InProgress').length })}</div>
              <div>{localized('Completed: {count}', { count: files.filter((f) => f.state === 'Completed, Succeeded').length })}</div>
              <div>{localized('Failed: {count}', { count: retryable.length })}</div>
            </div>
          </Popup.Content>
        </Popup>
      </div>
    </div>
  );
};

// Dispatcher between react-window's row contract and the grouped row types.
const GroupedListRow = React.memo(({ index, style, ...data }) => {
  const row = data.rows[index];
  if (!row) return null;

  if (row.type === 'file') {
    return (
      <TransferRow
        transfer={row.transfer}
        selected={data.selectedKeys.has(transferKey(row.transfer))}
        index={index}
        style={style}
        cols={data.cols}
        widths={data.widths}
        direction={data.direction}
        onCancel={data.onCancel}
        onRemove={data.onRemove}
        onRetry={data.onRetry}
        onOpenRequest={data.onOpenRequest}
        onSelectionChange={data.onSelectionChange}
      />
    );
  }

  const isPeer = row.type === 'peer';
  const files = isPeer ? row.group.files : row.folder.files;
  const title = isPeer ? row.group.username : row.folder.directory;
  const groupKey = peerGroupKey(row.group.username);
  const pinned = data.pinnedGroupKeys.has(groupKey);

  return (
    <div style={style}>
      <TransferGroupHeader
        level={row.type}
        title={title}
        files={files}
        collapsed={data.collapsedKeys.has(row.key)}
        onToggle={() => data.onToggleCollapse(row.key)}
        selectedKeys={data.selectedKeys}
        onSelectAll={data.onSelectAll}
        direction={data.direction}
        onRetryFiles={data.onRetryFiles}
        onCancelFiles={data.onCancelFiles}
        onRemoveFiles={data.onRemoveFiles}
        pinned={pinned}
        onPinGroup={() => data.onPinGroup?.(groupKey)}
      />
    </div>
  );
});
GroupedListRow.displayName = 'TransferGroupedListRow';

const TransferGroupedTable = ({
  direction,
  onCancel,
  onCancelSelected,
  onRemove,
  onRemoveSelected,
  onRetry,
  onRetrySelected,
  onRetryFiles,
  onCancelFiles,
  onRemoveFiles,
  onOpenRequest,
  onSelectAll,
  onSelectionChange,
  selectedFiles,
  selectedKeys,
  transfers,
  sort: controlledSort,
  onSortChange,
  collapsedKeys,
  onToggleCollapse,
  pinnedGroupKeys = new Set(),
  onPinGroup,
}) => {
  useInterfaceLanguage();
  const [localSort, setLocalSort] = useState({ direction: 'descending', key: 'requested' });

  const {
    colState,
    toggleVisible,
    resetWidths,
    handleDragStart,
    handleDragOver,
    handleDrop,
    handleResizeMouseDown,
  } = useTransferColumnState(direction);

  const toggleSort = (key) => {
    const current = controlledSort ?? localSort;
    const nextSort = current.key === key
      ? { ...current, direction: current.direction === 'ascending' ? 'descending' : 'ascending' }
      : { direction: 'ascending', key };
    if (onSortChange) {
      onSortChange(nextSort);
    } else {
      setLocalSort(nextSort);
    }
  };

  const sort = controlledSort ?? localSort;
  const keys = useMemo(() => visibleColumnDefinitions(colState).map((column) => column.key), [colState]);

  const sorted = useMemo(() => sortTransfers(transfers, sort), [transfers, sort]);
  const groups = useMemo(() => groupTransfersByPeerFolder(sorted), [sorted]);
  const allSelected = sorted.length > 0 && sorted.every((t) => selectedKeys.has(transferKey(t)));

  // Separate pinned groups from non-pinned groups (memoized so the row useMemo below
  // is not defeated by fresh array identities on every render).
  const { pinnedGroups, nonPinnedGroups } = useMemo(() => {
    const pinned = [];
    const rest = [];
    for (const group of groups) {
      (pinnedGroupKeys.has(peerGroupKey(group.username)) ? pinned : rest).push(group);
    }
    return { pinnedGroups: pinned, nonPinnedGroups: rest };
  }, [groups, pinnedGroupKeys]);

  // Build pinned groups with a cumulative offset (DOM order) and total height.
  // Each pinned group is rendered as a fixed bar at the top; a flow spacer of
  // the same height keeps the content below from being covered.
  // Only peer and folder headers are pinned; file rows stay in the scrollable
  // list below so the spacer height matches the rendered pinned content.
  // Heights are measured from the actual DOM (via refs) so the spacer always
  // matches the rendered pinned panel, regardless of CSS/font differences.
  const pinnedPanelEls = useRef(new Map());
  const [pinnedHeights, setPinnedHeights] = useState({});
  const pinnedSignature = pinnedGroups.map((g) => peerGroupKey(g.username)).join('|');

  useLayoutEffect(() => {
    const measure = () => {
      const next = {};
      pinnedPanelEls.current.forEach((el, key) => {
        if (el) next[key] = el.offsetHeight;
      });
      setPinnedHeights((prev) => {
        if (Object.keys(next).length === 0) return prev;
        const changed = Object.keys(next).some((k) => prev[k] !== next[k])
          || Object.keys(prev).length !== Object.keys(next).length;
        return changed ? next : prev;
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    pinnedPanelEls.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [pinnedSignature]);

  const pinnedGroupsWithLayout = useMemo(() => {
    let pinnedOffset = 0;
    return pinnedGroups.map((group) => {
      const allRows = buildGroupedDisplayRows([group], collapsedKeys ?? new Set());
      const pinnedRows = allRows.filter((row) => row.type !== 'file');
      const groupKey = peerGroupKey(group.username);
      const calcHeight = pinnedRows.reduce((sum, row) => sum + row.height, 0);
      const height = pinnedHeights[groupKey] ?? calcHeight;
      const layout = { group, rows: pinnedRows, height, offset: pinnedOffset, groupKey };
      pinnedOffset += height;
      return layout;
    });
  }, [pinnedGroups, collapsedKeys, pinnedHeights]);

  // Combine pinned rows (with offsets) and non-pinned rows
  const rows = useMemo(
    () => buildGroupedDisplayRows(nonPinnedGroups, collapsedKeys ?? new Set()),
    [nonPinnedGroups, collapsedKeys],
  );

  const itemData = useMemo(() => ({
    rows,
    collapsedKeys: collapsedKeys ?? new Set(),
    pinnedGroupKeys: pinnedGroupKeys ?? new Set(),
    onPinGroup,
    onToggleCollapse,
    onCancel, onRemove, onRetry, onOpenRequest,
    onRetryFiles, onCancelFiles, onRemoveFiles,
    onSelectAll, onSelectionChange, selectedKeys,
    direction,
    cols: keys, widths: colState.widths,
  }), [rows, collapsedKeys, pinnedGroupKeys, onPinGroup, onToggleCollapse, onCancel, onRemove, onRetry, onOpenRequest, onRetryFiles, onCancelFiles, onRemoveFiles, onSelectAll, onSelectionChange, selectedKeys, direction, keys, colState.widths]);

  const gridRef = useRef(null);
  const [gridHeight, setGridHeight] = useState(400);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => {
      const gridRect = grid.getBoundingClientRect();
      const header = grid.querySelector('.transfer-header-row');
      const headerHeight = header ? header.getBoundingClientRect().height : 30;
      const available = gridRect.height - headerHeight;
      if (available > 0) setGridHeight(available);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);

  const totalHeight = rows.reduce((sum, row) => sum + row.height, 0);
  const listHeight = Math.max(28, Math.min(gridHeight, totalHeight));

  // react-window v2 may call rowHeight with an index or an { index } object.
  const getRowHeight = (arg) => {
    const index = typeof arg === 'number' ? arg : arg?.index;
    return rows[index]?.height ?? 28;
  };

  const hasSelection = selectedFiles.length > 0;
  // Remount the list when the collapse structure changes so a function rowHeight
  // is re-measured cleanly.
  const collapseSignature = Array.from(itemData.collapsedKeys).sort().join('|');

  return (
    <div
      aria-label={interfaceText("Grouped transfer table. Use the Left and Right Arrow keys to view all columns.")}
      className="transfer-table-wrapper"
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const dir = event.key === 'ArrowRight' ? 1 : -1;
        event.currentTarget.scrollLeft += dir * Math.max(
          80,
          Math.floor(event.currentTarget.clientWidth * 0.8),
        );
      }}
      role="region"
      tabIndex={0}
     {...interfaceTextProps("Grouped transfer table. Use the Left and Right Arrow keys to view all columns.")}>
      {hasSelection && (
        <div className="transfer-bulk-bar">
          <span>{interfaceText("{length} selected", { "length": (selectedFiles.length) })}</span>
          <Button.Group size="small">
            {direction === 'download' && (
              <Popup
                content={interfaceText("Retry all {length} selected transfers.", { "length": (selectedFiles.length) })}
                position="top center"
                trigger={<Button color="green" content={interfaceText("Retry")} icon="redo" onClick={onRetrySelected}  {...interfaceTextProps("Retry")}/>}
               {...interfaceTextProps("Retry all {length} selected transfers.")}/>
            )}
            <Popup
              content={interfaceText("Cancel all {length} selected transfers.", { "length": (selectedFiles.length) })}
              position="top center"
              trigger={<Button color="red" content={interfaceText("Cancel")} icon="x" onClick={onCancelSelected}  {...interfaceTextProps("Cancel")}/>}
             {...interfaceTextProps("Cancel all {length} selected transfers.")}/>
            <Popup
              content={interfaceText("Remove all {length} selected transfers from the list.", { "length": (selectedFiles.length) })}
              position="top center"
              trigger={<Button content={interfaceText("Remove")} icon="trash alternate" onClick={onRemoveSelected}  {...interfaceTextProps("Remove")}/>}
             {...interfaceTextProps("Remove all {length} selected transfers from the list.")}/>
          </Button.Group>
        </div>
      )}
      {pinnedGroupsWithLayout.map(({ group, rows: groupRows, height, offset, groupKey }) => (
        <React.Fragment key={group.username}>
          <div
            ref={(el) => {
              if (el) pinnedPanelEls.current.set(groupKey, el);
              else pinnedPanelEls.current.delete(groupKey);
            }}
            className="lockable-panel is-pinned"
            style={{
              position: 'fixed',
              top: `calc(var(--slskdn-nav-height, 58px) + ${offset}px)`,
              left: 0,
              width: '100%',
              zIndex: 60,
            }}
          >
            {groupRows.map((row) => (
              <TransferGroupHeader
                key={row.key}
                level={row.type}
                title={row.type === 'peer' ? group.username : row.folder.directory}
                files={row.type === 'peer' ? group.files : row.folder.files}
                collapsed={collapsedKeys.has(row.key)}
                onToggle={() => onToggleCollapse(row.key)}
                selectedKeys={selectedKeys}
                direction={direction}
                onRetryFiles={onRetryFiles}
                onCancelFiles={onCancelFiles}
                onRemoveFiles={onRemoveFiles}
                pinned
                onPinGroup={() => onPinGroup?.(peerGroupKey(group.username))}
              />
            ))}
          </div>
          <div className="lockable-panel-spacer" style={{ height }} />
        </React.Fragment>
      ))}
      <div aria-label={interfaceText("Grouped transfers")} aria-rowcount={rows.length} className="transfer-grid" ref={gridRef} role="grid" {...interfaceTextProps("Grouped transfers")}>
        <TransferTableHeader
          colState={colState}
          sort={sort}
          allSelected={allSelected}
          selectAllFiles={sorted}
          onSelectAll={onSelectAll}
          onSortChange={toggleSort}
          onToggleVisible={toggleVisible}
          onResetWidths={resetWidths}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onResizeMouseDown={handleResizeMouseDown}
        />
        <List
          key={collapseSignature}
          overscanCount={8}
          rowComponent={GroupedListRow}
          rowCount={rows.length}
          rowHeight={getRowHeight}
          rowProps={itemData}
          style={{ height: listHeight, width: '100%' }}
        />
      </div>
    </div>
  );
};

export default TransferGroupedTable;
import { interfaceText, interfaceTextProps, useInterfaceLanguage } from "../../lib/interfaceLocale";
import { transferKey } from '../../lib/transferStore';
import { sortTransfers } from '../../lib/transferSort';
import { visibleColumnDefinitions } from '../../lib/transferColumns';
import TransferRow, { ROW_HEIGHT } from './TransferRow';
import TransferTableHeader from './TransferTableHeader';
import { useTransferColumnState } from './useTransferColumnState';
import React, { useCallback, useMemo, useRef, useState, useEffect } from 'react';
import { Button, Popup } from 'semantic-ui-react';
import { List } from 'react-window';

// Adapter between react-window's row contract and the shared TransferRow.
const ListRow = React.memo(({ index, style, ...data }) => {
  const transfer = data.transfers[index];
  return (
    <TransferRow
      transfer={transfer}
      selected={data.selectedKeys.has(transferKey(transfer))}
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
});
ListRow.displayName = 'TransferTableListRow';

const TransferTable = ({
  direction,
  onCancel, onCancelSelected,
  onRemove, onRemoveSelected,
  onRetry, onRetrySelected,
  onOpenRequest,
  onSelectAll,
  onSelectionChange,
  selectedFiles, selectedKeys,
  transfers,
  sort: controlledSort,
  onSortChange,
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

  const toggleSort = useCallback((key) => {
    const nextSort = (controlledSort ?? localSort).key === key
      ? {
        ...(controlledSort ?? localSort),
        direction: (controlledSort ?? localSort).direction === 'ascending' ? 'descending' : 'ascending',
      }
      : { direction: 'ascending', key };
    if (onSortChange) {
      onSortChange(nextSort);
    } else {
      setLocalSort(nextSort);
    }
  }, [controlledSort, localSort, onSortChange]);

  const sort = controlledSort ?? localSort;

  const keys = visibleColumnDefinitions(colState).map((column) => column.key);

  const sorted = useMemo(
    () => sortTransfers(transfers, sort),
    [transfers, sort],
  );

  const allSelected = sorted.length > 0 && sorted.every((t) => selectedKeys.has(transferKey(t)));

  const itemData = useMemo(() => ({
    onCancel, onRemove, onRetry, onOpenRequest,
    onSelectionChange, selectedKeys,
    transfers: sorted,
    direction,
    cols: keys, widths: colState.widths,
  }), [onCancel, onRemove, onRetry, onOpenRequest, onSelectionChange, selectedKeys, sorted, direction, keys, colState.widths]);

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

  const listHeight = Math.max(ROW_HEIGHT, Math.min(gridHeight, sorted.length * ROW_HEIGHT));

  const hasSelection = selectedFiles.length > 0;

  return (
    <div
      aria-label={interfaceText("Transfer table. Use the Left and Right Arrow keys to view all columns.")}
      className="transfer-table-wrapper"
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        event.currentTarget.scrollLeft += direction * Math.max(
          80,
          Math.floor(event.currentTarget.clientWidth * 0.8),
        );
      }}
      role="region"
      tabIndex={0}
     {...interfaceTextProps("Transfer table. Use the Left and Right Arrow keys to view all columns.")}>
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
      <div aria-label={interfaceText("Transfers")} aria-rowcount={sorted.length} className="transfer-grid" ref={gridRef} role="grid" {...interfaceTextProps("Transfers")}>
        {/* Same .transfer-row spacing (column-gap/padding) as the data rows, or every column drifts 6px further right */}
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
          overscanCount={8}
          rowComponent={ListRow}
          rowCount={sorted.length}
          rowHeight={ROW_HEIGHT}
          rowProps={itemData}
          style={{ height: listHeight, width: '100%' }}
        />
      </div>
    </div>
  );
};

export default TransferTable;
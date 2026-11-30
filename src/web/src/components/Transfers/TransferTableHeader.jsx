import LocalizedText from "../Shared/LocalizedText";
import { interfaceText, interfaceTextProps } from "../../lib/interfaceLocale";
import {
  ALL_COLUMNS,
  isNumericColumn,
  visibleColumnDefinitions,
} from '../../lib/transferColumns';
import { CHECKBOX_WIDTH } from './TransferRow';
import React from 'react';
import { Button, Checkbox, Dropdown, Icon, Popup } from 'semantic-ui-react';

const RESIZE_HANDLE = 6;

/**
 * Column header row shared by the flat and grouped transfer tables. Renders the
 * select-all checkbox, sortable/resizable/reorderable column headers, and the
 * column chooser + reset-widths tools.
 */
const TransferTableHeader = ({
  colState,
  sort,
  allSelected,
  selectAllFiles,
  onSelectAll,
  onSortChange,
  onToggleVisible,
  onResetWidths,
  onDragStart,
  onDragOver,
  onDrop,
  onResizeMouseDown,
}) => {
  const visibleCols = visibleColumnDefinitions(colState);
  const keys = visibleCols.map((column) => column.key);
  const headerTemplate = `${CHECKBOX_WIDTH}px ${keys.map((k) => `${colState.widths[k] || 60}px`).join(' ')} 100px`;

  const chooserOptions = ALL_COLUMNS
    .filter((c) => !c.fixed)
    .map((c) => ({
      key: c.key,
      text: interfaceText(c.label),
      icon: colState.visible[c.key] ? 'checkmark' : undefined,
      onClick: () => onToggleVisible(c.key),
    }));

  return (
    <div className="transfer-row transfer-header-row" role="row" style={{ gridTemplateColumns: headerTemplate, display: 'grid' }}>
      <div className="transfer-cell transfer-cell-check" role="columnheader">
        <Checkbox
          aria-label={interfaceText("Select all transfers")}
          checked={allSelected}
          fitted
          onChange={(_, d) => onSelectAll(selectAllFiles, d.checked)}
          style={{ transform: 'scale(0.85)' }}
         {...interfaceTextProps("Select all transfers")}/>
      </div>
      {visibleCols.map((col) => {
        const isSorted = sort.key === col.key;
        return (
          <div
            aria-sort={col.sortable ? (isSorted ? sort.direction : 'none') : undefined}
            className={`transfer-cell transfer-header-cell${col.sortable ? ' is-sortable' : ''}${isNumericColumn(col.key) ? ' transfer-cell-num' : ''}`}
            key={col.key}
            data-colkey={col.key}
            draggable
            role="columnheader"
            style={{ position: 'relative' }}
            onClick={() => col.sortable && onSortChange(col.key)}
            onDragStart={(e) => onDragStart(e, col.key)}
            onDragOver={onDragOver}
            onDrop={onDrop}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <LocalizedText source={col.label} />
              {isSorted && <Icon name={sort.direction === 'ascending' ? 'caret up' : 'caret down'} />}
            </span>
            <div
              aria-label={interfaceText("Resize {label} column", { "label": interfaceText(col.label || col.key) })}
              className="resize-handle"
              role="separator"
              style={{
                position: 'absolute', top: 0, right: -3, bottom: 0, width: RESIZE_HANDLE,
                cursor: 'col-resize', zIndex: 10,
              }}
              tabIndex={0}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => onResizeMouseDown(e, col.key)}
            />
          </div>
        );
      })}
      <div className="transfer-cell transfer-column-tools" role="columnheader">
        <Popup
          content={interfaceText("Reset all transfer column widths to their defaults.")}
          position="top center"
          trigger={
            <Button
              aria-label={interfaceText("Reset transfer column widths")}
              compact
              icon="undo"
              onClick={onResetWidths}
              size="mini"
              style={{ fontSize: '0.65rem', margin: 0, padding: '2px 4px' }}
              type="button"
             {...interfaceTextProps("Reset transfer column widths")}/>
          }
         {...interfaceTextProps("Reset all transfer column widths to their defaults.")}/>
        <Popup
          content={interfaceText("Choose which transfer columns are visible; your order and widths remain saved for this direction.")}
          trigger={
            <Button
              aria-label={interfaceText("Choose transfer table columns")}
              compact
              icon="columns"
              size="mini"
              style={{ fontSize: '0.65rem', margin: 0, padding: '2px 4px' }}
             {...interfaceTextProps("Choose transfer table columns")}/>
          }
          flowing
          on="click"
          pinned
         {...interfaceTextProps("Choose which transfer columns are visible; your order and widths remain saved for this direction.")}>
          <Popup.Content>
            <Dropdown.Menu style={{ maxHeight: 300, overflowY: 'auto' }}>
              {chooserOptions.map((opt) => (
                <Dropdown.Item key={opt.key} text={opt.text} icon={opt.icon} onClick={opt.onClick} />
              ))}
            </Dropdown.Menu>
          </Popup.Content>
        </Popup>
      </div>
    </div>
  );
};

export default TransferTableHeader;
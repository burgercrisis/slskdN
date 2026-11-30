import LocalizedText from "../Shared/LocalizedText";
import { interfaceText, interfaceTextProps, useInterfaceLanguage } from "../../lib/interfaceLocale";
import { getRegionalLocale } from '../../lib/regionalFormat';
import {
  formatTransferState,
  getFailureReason,
  isStateCancellable,
  isStateRemovable,
  isStateRetryable,
  isStateSucceeded,
} from '../../lib/transfers';
import { transferKey } from '../../lib/transferStore';
import {
  formatBytes,
  formatBytesAsUnit,
  formatSeconds,
  getExtension,
  getDirectoryName,
  getFileName,
} from '../../lib/util';
import { isNumericColumn } from '../../lib/transferColumns';
import React from 'react';
import { Link } from 'react-router-dom';
import { Button, Checkbox, Icon, Popup } from 'semantic-ui-react';

export const ROW_HEIGHT = 28;
export const CHECKBOX_WIDTH = 28;

const clampProgressPercent = (value) => {
  return Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0;
};

const stateColor = (state) => {
  switch (state) {
    case 'InProgress':                         return 'blue';
    case 'Completed, Succeeded':                return 'green';
    case 'Requested': case 'Queued':
    case 'Queued, Locally': case 'Queued, Remotely': return 'neutral';
    case 'Initializing':                       return 'teal';
    default:                                   return 'red';
  }
};

const formatSize = ({ bytesTransferred, size }) => {
  const [s, unit] = formatBytes(size ?? 0, 1).split(' ');
  const t = formatBytesAsUnit(bytesTransferred ?? 0, unit, 1);
  return `${t} / ${s} ${unit}`;
};

const formatEta = (transfer) => {
  if (transfer.state !== 'InProgress') return '-';
  const ms = transfer.remainingTime;
  if (ms === null || ms === undefined || ms <= 0) return '-';
  return formatSeconds(Math.round(ms / 1_000));
};

const formatClock = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleTimeString(getRegionalLocale());
};

const formatElapsed = (ms) => {
  if (!ms || ms <= 0) return '-';
  return formatSeconds(Math.round(ms / 1000));
};

const getRemoteDirectory = (filename) => getDirectoryName(filename || '') || '-';

const INTERACTIVE_SELECTOR = 'button, a, input, label, .ui.checkbox, .ui.dropdown';

function cellContent(transfer, key) {
  switch (key) {
    case 'extension':
      return (
        <span className="transfer-state-pill" style={{ fontSize: '0.78em', textTransform: 'uppercase' }}>
          {getExtension(transfer.filename) || '-'}
        </span>
      );
    case 'directory':
      return (
        <span style={{ fontSize: '0.85em', opacity: 0.8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              title={transfer.filename}>
          {getRemoteDirectory(transfer.filename)}
        </span>
      );
    case 'local':
      return (
        <span style={{ fontSize: '0.85em', opacity: 0.8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              title={transfer.localFilename || transfer.destinationDirectory || ''}>
          {transfer.localFilename || transfer.destinationDirectory || '-'}
        </span>
      );
    case 'artist':
      return <span title={transfer.artist || ''}>{transfer.artist || '-'}</span>;
    case 'album':
      return <span title={transfer.album || ''}>{transfer.album || '-'}</span>;
    case 'title':
      return <span title={transfer.title || ''}>{transfer.title || '-'}</span>;
    case 'track':
      return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{transfer.trackNumber || '-'}</span>;
    case 'year':
      return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{transfer.year || '-'}</span>;
    case 'elapsed':
      return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatElapsed(transfer.elapsedTime)}</span>;
    case 'remaining':
      return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{transfer.bytesRemaining != null ? formatBytes(transfer.bytesRemaining) : '-'}</span>;
    case 'requested': {
      const requestedAt = transfer.requestedAt || transfer.enqueuedAt || transfer.startTime || transfer.endTime;
      return <span>{requestedAt ? new Date(requestedAt).toLocaleString(getRegionalLocale()) : '-'}</span>;
    }
    case 'started':
      return <span style={{ fontSize: '0.85em' }}>{transfer.startTime ? new Date(transfer.startTime).toLocaleString(getRegionalLocale()) : '-'}</span>;
    case 'completed':
      return <span style={{ fontSize: '0.85em' }}>{transfer.endTime ? new Date(transfer.endTime).toLocaleString(getRegionalLocale()) : '-'}</span>;
    case 'bitrate':
      return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{transfer.bitRate ? <LocalizedText source={"{bitRate} kbps"} values={{ "bitRate": (transfer.bitRate) }} /> : '-'}</span>;
    case 'samplerate':
      return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{transfer.sampleRate ? `${(transfer.sampleRate / 1000).toFixed(1)} kHz` : '-'}</span>;
    case 'length':
      return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{transfer.length ? formatSeconds(transfer.length) : '-'}</span>;
    default:
      return null;
  }
}

const LocalizedTransferState = ({ state, exception }) => {
  const source = formatTransferState(state, exception);
  const rejectedMatch = source.match(/^Rejected \((.*)\)$/);
  if (rejectedMatch) return <LocalizedText source="Rejected ({reason})" values={{ reason: rejectedMatch[1] }} />;
  return <LocalizedText source={source} />;
};

const TransferRow = React.memo(({
  transfer,
  selected,
  index = 0,
  style,
  cols: columnOrder,
  widths,
  direction,
  onCancel,
  onRemove,
  onRetry,
  onOpenRequest,
  onSelectionChange,
}) => {
  useInterfaceLanguage();
  const key = transferKey(transfer);
  const inProgress = transfer.state === 'InProgress';
  const succeeded = isStateSucceeded(transfer.state);
  const progressPercent = succeeded ? 100 : clampProgressPercent(transfer.percentComplete);
  const averageSpeed = transfer.averageSpeed;
  const hasAverageSpeed = (inProgress || succeeded)
    && Number.isFinite(averageSpeed)
    && (succeeded ? averageSpeed >= 0 : averageSpeed > 0);
  const speedText = hasAverageSpeed ? `${formatBytes(averageSpeed)}/s` : '-';
  const color = stateColor(transfer.state);
  const retryable = direction === 'download' && isStateRetryable(transfer.state);
  const cancellable = Boolean(isStateCancellable(transfer.state));
  const removable = isStateRemovable(transfer.state);
  const attempts = transfer.attempts ?? 1;
  const nextAttempt = formatClock(transfer.nextAttemptAt);

  const toggleSelection = () => onSelectionChange(transfer, !selected);
  const handleRowClick = (event) => {
    if (event.target.closest(INTERACTIVE_SELECTOR)) return;
    toggleSelection();
  };
  const handleRowKeyDown = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      toggleSelection();
    }
  };

  const cols = columnOrder.map((k) => `${widths[k] || 60}px`);
  const template = `${CHECKBOX_WIDTH}px ${cols.join(' ')} 100px`;

  return (
    <div
      aria-selected={selected}
      className={`transfer-row ${index % 2 === 0 ? 'is-even' : 'is-odd'}${selected ? ' is-selected' : ''}`}
      onClick={handleRowClick}
      onKeyDown={handleRowKeyDown}
      role="row"
      style={{ ...style, gridTemplateColumns: template }}
      tabIndex={0}
    >
      <div className="transfer-cell transfer-cell-check" role="gridcell">
        <Checkbox
          aria-label={`Select ${getFileName(transfer.filename)}`}
          checked={selected}
          fitted
          onChange={(_, d) => onSelectionChange(transfer, d.checked)}
          style={{ transform: 'scale(0.85)' }}
        />
      </div>
      {columnOrder.map((k) => (
        <div key={k}
          className={`transfer-cell ${k === 'name' ? 'transfer-cell-name' : ''} ${isNumericColumn(k) ? 'transfer-cell-num' : ''}`}
          data-colkey={k}
          role="gridcell"
          title={transfer.filename}
        >
          {k === 'name' && (
            <div className="transfer-cell-name-stack">
              <span className="transfer-cell-name-primary">{getFileName(transfer.filename)}</span>
              {(transfer.artist || transfer.title) && (
                <span className="transfer-cell-name-secondary" title={[transfer.artist, transfer.album, transfer.title].filter(Boolean).join(' — ')}>
                  {[transfer.artist, transfer.title].filter(Boolean).join(' — ')}
                </span>
              )}
            </div>
          )}
          {k === 'peer' && (
            <div className="transfer-cell-peer">
              <span className="transfer-peer-name">{transfer.username}</span>
              <Popup
                content={interfaceText("Open this peer's shared files in the Browse view.")}
                position="top center"
                trigger={
                  <Button
                    aria-label={interfaceText("Browse {username} files", { "username": (transfer.username) })}
                    as={Link} compact icon="folder open" size="mini"
                    state={{ user: transfer.username }}
                    style={{ fontSize: '0.65rem', padding: '2px 4px' }}
                    to={`/browse?user=${encodeURIComponent(transfer.username)}`}
                   {...interfaceTextProps("Browse {username} files")}/>
                }
               {...interfaceTextProps("Open this peer's shared files in the Browse view.")}/>
            </div>
          )}
          {k === 'size' && <span>{formatSize(transfer)}</span>}
          {k === 'progress' && (inProgress || succeeded) && (
            <div className="transfer-progress">
              <div className="transfer-progress-track">
                <div className="transfer-progress-fill" style={{ width: `${progressPercent}%` }} />
              </div>
              <span className="transfer-progress-label">{`${progressPercent}%`}</span>
            </div>
          )}
          {/* Other states keep the pill here: it carries the queue position and, on hover, the failure reason */}
          {k === 'progress' && !inProgress && !succeeded && (
            <Popup
              content={transfer.exception ? getFailureReason(transfer.exception) || transfer.exception : null}
              disabled={!transfer.exception}
              inverted position="top left"
              trigger={
                <span className={`transfer-state-pill transfer-state-${color}`}>
                  <LocalizedTransferState state={transfer.state} exception={transfer.exception} />
                  {transfer.placeInQueue ? <LocalizedText source={"(#{placeInQueue})"} values={{ "placeInQueue": (transfer.placeInQueue) }} /> : ''}
                </span>
              }
            />
          )}
          {k === 'speed' && (
            succeeded && hasAverageSpeed
              ? (
                <span
                  className="transfer-speed-final"
                  title={interfaceText("Avg Speed")}
                  {...interfaceTextProps("Avg Speed")}
                >
                  {speedText}
                </span>
              )
              : <span>{speedText}</span>
          )}
          {k === 'eta' && <span>{formatEta(transfer)}</span>}
          {k === 'state' && (
            <div className="transfer-cell-state">
              <span className={`transfer-state-pill transfer-state-${color}`}>
                <LocalizedTransferState state={transfer.state} exception={transfer.exception} />
              </span>
              {attempts > 1 && (
                <span className="transfer-retry-badge">
                  <Icon name="redo" />{attempts}
                </span>
              )}
              {nextAttempt && transfer.nextAttemptAt && !retryable && (
                <span className="transfer-next-attempt">{interfaceText("↻ {nextAttempt}", { "nextAttempt": (nextAttempt) })}</span>
              )}
            </div>
          )}
          {cellContent(transfer, k)}
        </div>
      ))}
      <div className="transfer-cell transfer-cell-actions" role="gridcell">
        {transfer.requestId && onOpenRequest && (
          <Popup
            content={interfaceText("Open the originating request to review its name and history.")}
            position="top center"
            trigger={
              <Button aria-label={interfaceText("Open originating request")} icon="info" onClick={() => onOpenRequest(transfer.requestId)} size="mini" style={{ fontSize: '0.65rem', padding: '2px 6px' }}  {...interfaceTextProps("Open originating request")}/>
            }
           {...interfaceTextProps("Open the originating request to review its name and history.")}/>
        )}
        {retryable && (
          <Popup
            content={interfaceText("Retry this failed transfer.")}
            position="top center"
            trigger={
              <Button aria-label={interfaceText("Retry transfer")} color="green" icon="redo" onClick={() => onRetry(transfer)} size="mini" style={{ fontSize: '0.65rem', padding: '2px 6px' }}  {...interfaceTextProps("Retry transfer")}/>
            }
           {...interfaceTextProps("Retry this failed transfer.")}/>
        )}
        {cancellable && (
          <Popup
            content={interfaceText("Cancel this transfer while it is in progress or queued.")}
            position="top center"
            trigger={
              <Button aria-label={interfaceText("Cancel transfer")} color="red" icon="x" onClick={() => onCancel(transfer)} size="mini" style={{ fontSize: '0.65rem', padding: '2px 6px' }}  {...interfaceTextProps("Cancel transfer")}/>
            }
           {...interfaceTextProps("Cancel this transfer while it is in progress or queued.")}/>
        )}
        {removable && (
          <Popup
            content={interfaceText("Remove this transfer from the list without changing the source file.")}
            position="top center"
            trigger={
              <Button aria-label={interfaceText("Remove transfer")} icon="trash alternate" onClick={() => onRemove(transfer)} size="mini" style={{ fontSize: '0.65rem', padding: '2px 6px' }}  {...interfaceTextProps("Remove transfer")}/>
            }
           {...interfaceTextProps("Remove this transfer from the list without changing the source file.")}/>
        )}
      </div>
    </div>
  );
});
TransferRow.displayName = 'TransferRow';

export default TransferRow;
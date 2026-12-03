import { interfaceText, interfaceTextProps, useInterfaceLanguage } from "../../lib/interfaceLocale";
import {
  isStateCancellable,
  isStateRetryable,
  isStateSucceeded,
} from '../../lib/transfers';
import {
  applyHumanChallengeAutoResponse,
  canApplyHumanChallengeAutoResponse,
  getHumanChallengeAutoResponseEnabled,
  readStoredHumanChallengeAutoResponse,
  writeStoredHumanChallengeAutoResponse,
} from '../../lib/humanChallengeAutoResponse';
import { getDownloadExclusions } from '../../lib/downloadFilters';
import AppContext from '../AppContext';
import { Div, Nbsp, TooltipButton } from '../Shared';
import DownloadExclusionsModal from './DownloadExclusionsModal';
import ShrinkableDropdownButton from '../Shared/ShrinkableDropdownButton';
import React, { useContext, useEffect, useMemo, useState } from 'react';

import { Icon, Popup, Segment } from 'semantic-ui-react';

const getRetryableFiles = ({ files, retryOption }) => {
  switch (retryOption) {
    case 'Errored':
      return files.filter((file) =>
        [
          'Completed, TimedOut',
          'Completed, Errored',
          'Completed, Rejected',
          'Completed, Aborted',
        ].includes(file.state),
      );
    case 'Cancelled':
      return files.filter((file) => file.state === 'Completed, Cancelled');
    case 'All':
      return files.filter((file) => isStateRetryable(file.state));
    default:
      return [];
  }
};

const getCancellableFiles = ({ cancelOption, files }) => {
  switch (cancelOption) {
    case 'All':
      return files.filter((file) => isStateCancellable(file.state));
    case 'Queued':
      return files.filter((file) =>
        ['Queued, Locally', 'Queued, Remotely'].includes(file.state),
      );
    case 'In Progress':
      return files.filter((file) => file.state === 'InProgress');
    default:
      return [];
  }
};

const getRemovableFiles = ({ files, removeOption }) => {
  switch (removeOption) {
    case 'Succeeded':
      return files.filter((file) => isStateSucceeded(file.state));
    case 'Errored':
      return files.filter((file) =>
        [
          'Completed, TimedOut',
          'Completed, Errored',
          'Completed, Rejected',
          'Completed, Aborted',
        ].includes(file.state),
      );
    case 'Cancelled':
      return files.filter((file) => file.state === 'Completed, Cancelled');
    case 'Completed':
      return files.filter((file) => isStateSucceeded(file.state));
    default:
      return [];
  }
};

const TransfersHeader = ({
  acceleratedEnabled = false,
  autoReplaceEnabled = false,
  autoReplaceThreshold = 5,
  cancelling = false,
  direction,
  hideCompleted = true,
  onAcceleratedChange,
  onAutoReplaceChange,
  onCancelAll,
  onHideCompletedChange,
  onRemoveAll,
  onRetryAll,
  onRetryOnPeerOnlineChange,
  removing = false,
  retrying = false,
  retryOnPeerOnlineEnabled = false,
  server = { isConnected: true },
  totalCount = null,
  transfers,
}) => {
  const { t, languageFor, directionFor } = useInterfaceLanguage();
  const localizedText = (source) => (
    <span lang={languageFor(source)} dir={directionFor(source)}>{t(source)}</span>
  );
  const appContext = useContext(AppContext) || {};
  const options = appContext.options || {};
  const [removeOption, setRemoveOption] = useState('Succeeded');
  const [cancelOption, setCancelOption] = useState('All');
  const [retryOption, setRetryOption] = useState('Errored');
  const [humanCheckAutoResponseEnabled, setHumanCheckAutoResponseEnabled] =
    useState(() =>
      getHumanChallengeAutoResponseEnabled(options) ||
      readStoredHumanChallengeAutoResponse(),
    );
  const [humanCheckSaving, setHumanCheckSaving] = useState(false);
  const [humanCheckError, setHumanCheckError] = useState(false);
  const [downloadFilterOpen, setDownloadFilterOpen] = useState(false);
  const [downloadExclusions, setDownloadExclusions] = useState(() =>
    getDownloadExclusions(options),
  );
  const canApplyHumanCheck = canApplyHumanChallengeAutoResponse(options);

  useEffect(() => {
    setDownloadExclusions(getDownloadExclusions(options));
  }, [options]);

  useEffect(() => {
    setHumanCheckAutoResponseEnabled(
      getHumanChallengeAutoResponseEnabled(options) ||
        readStoredHumanChallengeAutoResponse(),
    );
  }, [options]);

  const files = useMemo(() => {
    return transfers
      .reduce((accumulator, username) => {
        const allUserFiles = username.directories.reduce(
          (directoryAccumulator, directory) => {
            return directoryAccumulator.concat(directory.files);
          },
          [],
        );

        return accumulator.concat(allUserFiles);
      }, [])
      .filter((file) => file.direction.toLowerCase() === direction);
  }, [direction, transfers]);

  const empty = (totalCount ?? files.length) === 0;
  const retryableFiles = getRetryableFiles({ files, retryOption });
  const cancellableFiles = getCancellableFiles({ cancelOption, files });
  const removableFiles = getRemovableFiles({ files, removeOption });
  const useBulkClear =
    removeOption === 'Completed' || removeOption === 'Succeeded';
  const hasRemovableFiles = useBulkClear ? !empty : removableFiles.length > 0;
  const downloadFilterCount = downloadExclusions.filter((term) =>
    String(term).trim(),
  ).length;

  const setHumanCheckAutoResponse = async (enabled) => {
    setHumanCheckAutoResponseEnabled(enabled);
    writeStoredHumanChallengeAutoResponse(enabled);
    setHumanCheckError(false);

    if (!canApplyHumanCheck) {
      setHumanCheckError(true);
      return;
    }

    setHumanCheckSaving(true);
    try {
      await applyHumanChallengeAutoResponse(enabled);
    } catch {
      setHumanCheckError(true);
    } finally {
      setHumanCheckSaving(false);
    }
  };

  return (
    <>
      <Segment
        className="transfers-header-segment"
      >
        <div className="transfers-segment-icon">
          <Icon
            name={direction}
            size="large"
          />
        </div>
        <div className="transfers-header-actions">
          {direction === 'download' && (
            <TooltipButton
              aria-label={interfaceText("Open download filters")}
              className="download-filter-button"
              icon="filter"
              onClick={() => setDownloadFilterOpen(true)}
              size="small"
              title={interfaceText("Download filters")}
              tooltip="Block unwanted downloads by matching literal terms anywhere in remote filenames or folder paths."
             {...interfaceTextProps("Open download filters")}>
              <span
                dir={directionFor('Download filters')}
                lang={languageFor('Download filters')}
              >
                {t('Download filters')}{downloadFilterCount > 0 ? ` (${downloadFilterCount})` : ''}
              </span>
            </TooltipButton>
          )}
          <Div
            className="transfers-header-buttons"
            hidden={empty}
          >
        <ShrinkableDropdownButton
          color="green"
          disabled={retrying || retryableFiles.length === 0 || !server.isConnected}
          hidden={direction === 'upload'}
          icon="redo"
          loading={retrying}
          mediaQuery="(max-width: 715px)"
          onChange={(_, data) => setRetryOption(data.value)}
          onClick={() => onRetryAll(retryableFiles)}
          menuLabel="Choose downloads to retry"
          options={[
            { key: 'errored', text: localizedText('Errored'), value: 'Errored' },
            { key: 'cancelled', text: localizedText('Cancelled'), value: 'Cancelled' },
            { key: 'all', text: localizedText('All'), value: 'All' },
          ]}
          tooltip="Retry every eligible loaded download in the chosen status group. Load more transfers first to include older rows. This sends new requests to Soulseek peers; use the arrow menu to choose Errored, Cancelled, or All."
        >
          {localizedText('Retry')}{' '}
          {retryOption === 'All'
            ? localizedText('All')
            : <>{localizedText('All')}{' '}{localizedText(retryOption)}</>}
        </ShrinkableDropdownButton>
        <Nbsp />
        <ShrinkableDropdownButton
          color="red"
          disabled={cancelling || cancellableFiles.length === 0}
          icon="x"
          loading={cancelling}
          mediaQuery="(max-width: 715px)"
          onChange={(_, data) => setCancelOption(data.value)}
          onClick={() =>
            onCancelAll(cancellableFiles)
          }
          menuLabel="Choose transfers to cancel"
          options={[
            { key: 'all', text: localizedText('All'), value: 'All' },
            { key: 'queued', text: localizedText('Queued'), value: 'Queued' },
            { key: 'inProgress', text: localizedText('In Progress'), value: 'In Progress' },
          ]}
          tooltip="Cancel loaded transfers in the chosen state group to stop queued or active peer traffic. Load more transfers first to include older rows. Use the arrow menu to choose All, Queued, or In Progress."
        >
          {localizedText('Cancel')}{' '}
          {cancelOption === 'All'
            ? localizedText('All')
            : <>{localizedText('All')}{' '}{localizedText(cancelOption)}</>}
        </ShrinkableDropdownButton>
        <Nbsp />
        <ShrinkableDropdownButton
          disabled={removing || !hasRemovableFiles}
          icon="trash alternate"
          loading={removing}
          mediaQuery="(max-width: 715px)"
          onChange={(_, data) => setRemoveOption(data.value)}
          onClick={() =>
            onRemoveAll(
              removableFiles,
              false,
              { useBulkClear },
            )
          }
          menuLabel="Choose transfer rows to remove"
          options={[
            { key: 'succeeded', text: localizedText('Succeeded'), value: 'Succeeded' },
            { key: 'errored', text: localizedText('Errored'), value: 'Errored' },
            { key: 'cancelled', text: localizedText('Cancelled'), value: 'Cancelled' },
            { key: 'completed', text: localizedText('Completed'), value: 'Completed' },
          ]}
          tooltip={useBulkClear
            ? interfaceText('Remove all matching completed rows from the server list; completed files remain on disk.')
            : interfaceText('Remove matching loaded transfer rows from this list; completed files remain on disk. Load more transfers first to include older rows.')}
        >
          {localizedText('Remove')}{' '}{localizedText('All')}{' '}{localizedText(removeOption)}
        </ShrinkableDropdownButton>
        <Nbsp />
        <Popup
          content={interfaceText("Allow slow or stalled downloads to use verified alternate sources. Soulseek peers use sequential failover; true multipart chunking is reserved for trusted slskdN mesh peers.")}
          position="bottom right"
          trigger={
            <button
              aria-pressed={acceleratedEnabled}
              className={`transfer-chip${acceleratedEnabled ? ' is-active' : ''}`}
              disabled={!server.isConnected}
              hidden={direction === 'upload'}
              onClick={() => onAcceleratedChange?.(!acceleratedEnabled)}
              type="button"
            >
              {localizedText('Accelerated')}
            </button>
          }
         {...interfaceTextProps("Allow slow or stalled downloads to use verified alternate sources. Soulseek peers use sequential failover; true multipart chunking is reserved for trusted slskdN mesh peers.")}/>
        <Nbsp />
        <Popup
          content={interfaceText("Automatically find and replace stuck downloads with alternative sources. Replacements must be within {autoReplaceThreshold}% file size. This is separate from automatic retry of failed downloads; disable transfers.download.auto_retry.enabled to stop those retries.", { "autoReplaceThreshold": (autoReplaceThreshold) })}
          position="bottom right"
          trigger={
            <button
              aria-pressed={autoReplaceEnabled}
              className={`transfer-chip${autoReplaceEnabled ? ' is-active' : ''}`}
              disabled={!server.isConnected}
              hidden={direction === 'upload'}
              onClick={() => onAutoReplaceChange?.(!autoReplaceEnabled)}
              type="button"
            >
              {localizedText('Auto-Replace')}
            </button>
          }
         {...interfaceTextProps("Automatically find and replace stuck downloads with alternative sources. Replacements must be within {autoReplaceThreshold}% file size. This is separate from automatic retry of failed downloads; disable transfers.download.auto_retry.enabled to stop those retries.")}/>
        <Nbsp />
        <Popup
          content={interfaceText("Automatically re-queue a peer's failed downloads when that peer comes back online. Separate from the periodic auto-retry of failed downloads.")}
          position="bottom right"
          trigger={
            <button
              aria-pressed={retryOnPeerOnlineEnabled}
              className={`transfer-chip${retryOnPeerOnlineEnabled ? ' is-active' : ''}`}
              disabled={!server.isConnected}
              hidden={direction === 'upload'}
              onClick={() => onRetryOnPeerOnlineChange?.(!retryOnPeerOnlineEnabled)}
              type="button"
            >
              {localizedText('Retry on Login')}
            </button>
          }
         {...interfaceTextProps("Automatically re-queue a peer's failed downloads when that peer comes back online. Separate from the periodic auto-retry of failed downloads.")}/>
        <Nbsp />
        <Popup
          content={localizedText(canApplyHumanCheck
            ? 'Automatically answer private messages that look like human-check or share-gate prompts. This helps with peer gates before or during downloads.'
            : 'Remember this preference in the browser. Enable remote configuration to apply it to the daemon so replies are sent even when you are not on this pane.')}
          position="bottom right"
          trigger={
            <button
              aria-pressed={humanCheckAutoResponseEnabled}
              className={`transfer-chip${humanCheckAutoResponseEnabled ? ' is-active' : ''}`}
              disabled={humanCheckSaving}
              hidden={direction === 'upload'}
              onClick={() => setHumanCheckAutoResponse(!humanCheckAutoResponseEnabled)}
              type="button"
            >
              {localizedText(humanCheckError ? 'Auto Reply (local)' : 'Auto Reply')}
            </button>
          }
        />
        <Nbsp />
        <Popup
          content={interfaceText("Hide successful 100% transfers from the list. Failed, aborted, timed-out, and rejected downloads stay visible for retry or review.")}
          position="bottom right"
          trigger={
            <button
            aria-pressed={hideCompleted}
            className={`transfer-chip${hideCompleted ? ' is-active' : ''}`}
            onClick={() => onHideCompletedChange?.(!hideCompleted)}
            type="button"
          >
            {localizedText('Hide Complete')}
          </button>
          }
         {...interfaceTextProps("Hide successful 100% transfers from the list. Failed, aborted, timed-out, and rejected downloads stay visible for retry or review.")}/>
          </Div>
        </div>
      </Segment>
      <DownloadExclusionsModal
        onClose={() => setDownloadFilterOpen(false)}
        onSaved={setDownloadExclusions}
        open={downloadFilterOpen}
        options={options}
      />
    </>
  );
};

export default TransfersHeader;

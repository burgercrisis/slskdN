// <copyright file="TransferManager.test.jsx" company="slskdN Team">
// Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import '@testing-library/jest-dom';
import TransferManager from './TransferManager';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { toast } from 'react-toastify';

const mocks = vi.hoisted(() => {
  const callbacks = {};
  return {
    callbacks,
    disableRetryOnPeerOnline: vi.fn(),
    enableRetryOnPeerOnline: vi.fn(),
    getAcceleratedMode: vi.fn(),
    getAutoReplaceStatus: vi.fn(),
    getChanges: vi.fn(),
    getHistory: vi.fn(),
    getRetryOnPeerOnlineStatus: vi.fn(),
    hub: {
      on: vi.fn((name, callback) => {
        callbacks[name] = callback;
      }),
      onclose: vi.fn((callback) => {
        callbacks.close = callback;
      }),
      onreconnected: vi.fn((callback) => {
        callbacks.reconnected = callback;
      }),
      onreconnecting: vi.fn((callback) => {
        callbacks.reconnecting = callback;
      }),
      start: vi.fn(),
      stop: vi.fn(),
    },
  };
});

vi.mock('../../lib/autoReplace', () => ({
  getAutoReplaceStatus: mocks.getAutoReplaceStatus,
}));

vi.mock('../../lib/downloadRetryOnPeerOnline', () => ({
  disableRetryOnPeerOnline: mocks.disableRetryOnPeerOnline,
  enableRetryOnPeerOnline: mocks.enableRetryOnPeerOnline,
  getRetryOnPeerOnlineStatus: mocks.getRetryOnPeerOnlineStatus,
}));

vi.mock('../../lib/hubFactory', () => ({
  createTransfersHubConnection: () => mocks.hub,
}));

vi.mock('../../lib/transfers', () => ({
  getAcceleratedMode: mocks.getAcceleratedMode,
  getChanges: mocks.getChanges,
  getHistory: mocks.getHistory,
}));

vi.mock('../Shared', () => ({
  PlaceholderSegment: ({ caption, children }) => <div>{caption}{children}</div>,
}));

vi.mock('./TransferTable', () => ({
  default: ({
    onSelectionChange,
    selectedKeys = new Set(),
    transfers = [],
  }) => (
    <div>
      <div data-testid="transfer-table">{transfers.length}</div>
      <div data-testid="selected-transfer-count">{selectedKeys.size}</div>
      {transfers[0] && (
        <button
          onClick={() => onSelectionChange(transfers[0], true)}
          type="button"
        >
          Select first transfer
        </button>
      )}
    </div>
  ),
}));

vi.mock('./TransfersHeader', () => ({
  default: ({ onHideCompletedChange, onRetryOnPeerOnlineChange }) => (
    <>
      <button onClick={() => onHideCompletedChange(false)} type="button">
        Show completed
      </button>
      <button onClick={() => onRetryOnPeerOnlineChange(true)} type="button">
        Enable retry on login
      </button>
    </>
  ),
}));

vi.mock('./RequestDetailModal', () => ({
  default: () => null,
}));

vi.mock('./TransferGroupedTable', () => ({
  default: ({
    selectedFiles = [],
    selectedKeys = new Set(),
    sort,
    transfers = [],
  }) => (
    <div>
      <div data-testid="transfer-grouped-table">{transfers.length}</div>
      <div data-testid="grouped-selected-count">{selectedKeys.size}</div>
      <div data-testid="grouped-selected-files">{selectedFiles.length}</div>
      <div data-testid="grouped-sort-key">{sort?.key ?? 'missing'}</div>
    </div>
  ),
}));

vi.mock('react-toastify', () => ({
  toast: {
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const setHidden = (hidden) => {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: hidden,
  });
};

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe('TransferManager reconciliation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    Object.keys(mocks.callbacks).forEach((key) => delete mocks.callbacks[key]);
    mocks.getAcceleratedMode.mockResolvedValue({ enabled: false });
    mocks.getAutoReplaceStatus.mockResolvedValue({ enabled: false });
    mocks.getRetryOnPeerOnlineStatus.mockResolvedValue({ enabled: false });
    mocks.enableRetryOnPeerOnline.mockResolvedValue({ enabled: true });
    mocks.disableRetryOnPeerOnline.mockResolvedValue({ enabled: false });
    mocks.getChanges.mockResolvedValue({
      counts: { download: 0, upload: 0 },
      cursor: 100,
      hasMore: false,
      nextAfterId: null,
      nextAfterRequestedAt: null,
      transfers: [],
    });
    mocks.getHistory.mockResolvedValue({
      asOf: 100,
      hasMore: false,
      nextOffset: 0,
      transfers: [],
    });
    mocks.hub.start.mockResolvedValue(undefined);
    setHidden(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    setHidden(false);
    localStorage.clear();
  });

  it('seeds bounded direction pages before advancing to overlapping cursor deltas', async () => {
    render(<TransferManager direction="download" />);
    await flush();

    expect(mocks.getChanges).toHaveBeenCalledTimes(2);
    expect(mocks.getChanges).toHaveBeenNthCalledWith(1, {
      direction: 'download',
      limit: 100,
    });
    expect(mocks.getChanges).toHaveBeenNthCalledWith(2, {
      direction: 'upload',
      limit: 100,
      snapshot: 100,
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });

    expect(mocks.getChanges).toHaveBeenCalledTimes(3);
    expect(mocks.getChanges).toHaveBeenNthCalledWith(3, { since: 99 });
  });

  it('renders empty and populated transfer states with localized metadata helpers', async () => {
    const { unmount } = render(<TransferManager direction="download" />);
    await flush();

    expect(screen.getByText('No downloads to display')).toBeInTheDocument();
    unmount();

    mocks.getChanges.mockResolvedValue({
      counts: { download: 1, upload: 0 },
      cursor: 100,
      transfers: [{
        direction: 'Download',
        filename: 'Music\\queued.flac',
        id: 'queued-1',
        state: 'Queued',
        username: 'listener',
      }],
    });
    render(<TransferManager direction="download" />);
    await flush();

    expect(screen.getByRole('button', { name: 'Queued (1)' })).toBeInTheDocument();
    expect(screen.getByTestId('transfer-table')).toHaveTextContent('1');
  });

  it('does not overlap a slow reconciliation request', async () => {
    let resolveInitial;
    mocks.getChanges.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveInitial = resolve;
      }),
    );

    render(<TransferManager direction="download" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });

    expect(mocks.getChanges).toHaveBeenCalledTimes(1);

    resolveInitial({ counts: { download: 0, upload: 0 }, cursor: 100, transfers: [] });
    await flush();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });

    expect(mocks.getChanges).toHaveBeenCalledTimes(3);
  });

  it('replays realtime events that arrive before the initial snapshot', async () => {
    let resolveInitial;
    mocks.getChanges.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveInitial = resolve;
      }),
    );

    render(<TransferManager direction="download" />);
    await act(async () => {
      mocks.callbacks.activity({
        direction: 'Download',
        filename: 'Music\\new.flac',
        id: 'transfer-1',
        state: 'Queued',
        username: 'listener',
      });
      resolveInitial({ cursor: 100, transfers: [] });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('transfer-table')).toHaveTextContent('1');
  });

  it('explains the transfer status filters without changing the queue on hover', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    mocks.getChanges.mockResolvedValue({
      counts: { download: 1, upload: 0 },
      cursor: 100,
      transfers: [
        {
          direction: 'Download',
          filename: 'Music\\queued.flac',
          id: 'queued-1',
          state: 'Queued',
          username: 'listener',
        },
      ],
    });

    render(<TransferManager direction="download" />);
    await flush();
    expect(mocks.getChanges).toHaveBeenCalledTimes(2);
    const filter = screen.getByRole('button', { name: 'Queued (1)' });
    await user.hover(filter);

    expect(await screen.findByText(/Show only queued transfers/)).toBeInTheDocument();
    expect(mocks.getChanges).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('transfer-table')).toHaveTextContent('1');
  });

  it('waits for the initial seed before loading completed history', async () => {
    let resolveInitial;
    mocks.getChanges.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveInitial = resolve;
      }),
    );

    render(<TransferManager direction="download" />);
    fireEvent.click(screen.getByRole('button', { name: 'Show completed' }));
    await flush();
    expect(mocks.getHistory).not.toHaveBeenCalled();

    resolveInitial({
      counts: { download: 1, upload: 0 },
      cursor: 100,
      transfers: [],
    });
    await flush();

    expect(mocks.getHistory).toHaveBeenCalledTimes(1);
  });

  it('suspends hidden polling and catches up immediately when visible', async () => {
    setHidden(true);
    render(<TransferManager direction="download" />);
    await flush();
    expect(mocks.getChanges).not.toHaveBeenCalled();

    setHidden(false);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(mocks.getChanges).toHaveBeenCalledTimes(2);

    setHidden(true);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(mocks.getChanges).toHaveBeenCalledTimes(2);

    setHidden(false);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
    });
    expect(mocks.getChanges).toHaveBeenCalledTimes(3);
    expect(mocks.getChanges).toHaveBeenLastCalledWith({ since: 99 });
  });

  it('loads another active page by snapshot cursor and preserves selected rows', async () => {
    const first = {
      direction: 'Download',
      filename: 'Music\\first.flac',
      id: 'first',
      requestedAt: '2026-10-13T12:00:00Z',
      state: 'InProgress',
      username: 'listener',
    };
    const next = {
      direction: 'Download',
      filename: 'Music\\next.flac',
      id: 'next',
      requestedAt: '2026-10-13T11:00:00Z',
      state: 'Queued',
      username: 'listener',
    };
    mocks.getChanges
      .mockResolvedValueOnce({
        counts: { download: 101, upload: 0 },
        cursor: 100,
        hasMore: true,
        nextAfterId: 'first',
        nextAfterRequestedAt: first.requestedAt,
        transfers: [first],
      })
      .mockResolvedValueOnce({
        counts: { download: 101, upload: 0 },
        cursor: 100,
        hasMore: false,
        transfers: [],
      })
      .mockResolvedValueOnce({
        counts: { download: 101, upload: 0 },
        cursor: 100,
        hasMore: false,
        transfers: [next],
      });

    render(<TransferManager direction="download" />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Select first transfer' }));
    expect(screen.getByTestId('selected-transfer-count')).toHaveTextContent('1');

    fireEvent.click(screen.getByRole('button', { name: 'Load more transfers' }));
    await flush();

    expect(mocks.getChanges).toHaveBeenNthCalledWith(3, {
      afterId: 'first',
      afterRequestedAt: first.requestedAt,
      direction: 'download',
      limit: 100,
      snapshot: 100,
    });
    expect(screen.getByTestId('transfer-table')).toHaveTextContent('2');
    expect(screen.getByTestId('selected-transfer-count')).toHaveTextContent('1');
    expect(screen.queryByRole('button', { name: 'Load more transfers' })).not.toBeInTheDocument();
  });

  it('loads successful history only on request and advances the stable page', async () => {
    mocks.getChanges.mockResolvedValue({
      counts: { download: 3, upload: 0 },
      cursor: 100,
      transfers: [
        {
          direction: 'Download',
          filename: 'Music\\failed.flac',
          id: 'failed-1',
          state: 'Completed, Errored',
          username: 'listener',
        },
      ],
    });
    mocks.getHistory
      .mockResolvedValueOnce({
        asOf: 2_000,
        hasMore: true,
        nextOffset: 1,
        transfers: [
          {
            direction: 'Download',
            filename: 'Music\\completed-1.flac',
            id: 'completed-1',
            state: 'Completed, Succeeded',
            username: 'listener',
          },
        ],
      })
      .mockResolvedValueOnce({
        asOf: 2_000,
        hasMore: false,
        nextOffset: 2,
        transfers: [
          {
            direction: 'Download',
            filename: 'Music\\completed-2.flac',
            id: 'completed-2',
            state: 'Completed, Succeeded',
            username: 'listener',
          },
        ],
      });

    render(<TransferManager direction="download" />);
    await flush();
    expect(mocks.getHistory).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Show completed' }));
    await flush();

    expect(mocks.getHistory).toHaveBeenCalledTimes(1);
    expect(mocks.getHistory).toHaveBeenNthCalledWith(1, {
      asOf: null,
      direction: 'download',
      limit: 250,
      offset: 0,
    });
    expect(screen.getByTestId('transfer-table')).toHaveTextContent('2');

    fireEvent.click(
      screen.getByRole('button', { name: 'Load older completed' }),
    );
    await flush();

    expect(mocks.getHistory).toHaveBeenNthCalledWith(2, {
      asOf: 2_000,
      direction: 'download',
      limit: 250,
      offset: 1,
    });
    expect(screen.getByTestId('transfer-table')).toHaveTextContent('3');
  });

  it('loads retry-on-login status on mount and toggles it from the header', async () => {
    render(<TransferManager direction="download" />);
    await flush();

    expect(mocks.getRetryOnPeerOnlineStatus).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole('button', { name: 'Enable retry on login' }),
    );
    await flush();

    expect(mocks.enableRetryOnPeerOnline).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalled();
  });

  it('renders the grouped table with the required selection and sort props', async () => {
    mocks.getChanges.mockResolvedValue({
      counts: { download: 1, upload: 0 },
      cursor: 100,
      hasMore: false,
      nextAfterId: null,
      nextAfterRequestedAt: null,
      transfers: [{
        direction: 'Download',
        filename: 'Music\\grouped.flac',
        id: 'grouped-1',
        state: 'Queued',
        username: 'listener',
      }],
    });

    render(<TransferManager direction="download" />);
    await flush();

    fireEvent.click(
      screen.getByRole('button', { name: 'Group by peer/folder' }),
    );
    await flush();

    expect(screen.getByTestId('transfer-grouped-table')).toHaveTextContent('1');
    // These three props were dropped by the pinning commit and broke the grouped view.
    expect(screen.getByTestId('grouped-selected-count')).toHaveTextContent('0');
    expect(screen.getByTestId('grouped-selected-files')).toHaveTextContent('0');
    expect(screen.getByTestId('grouped-sort-key')).not.toHaveTextContent('missing');
  });
});

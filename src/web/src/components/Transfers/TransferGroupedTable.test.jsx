// <copyright file="TransferGroupedTable.test.jsx" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import TransferGroupedTable from './TransferGroupedTable';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const makeTransfer = (overrides) => ({
  direction: 'Download',
  filename: 'Dir/song.flac',
  id: 'id',
  size: 100,
  state: 'Completed, Errored',
  username: 'adam',
  ...overrides,
});

describe('TransferGroupedTable', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      'ResizeObserver',
      class ResizeObserver {
        disconnect() {}

        observe() {}
      },
    );
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  const renderGrouped = (transfers, overrides = {}) => render(
    <MemoryRouter>
      <TransferGroupedTable
        collapsedKeys={new Set()}
        direction="download"
        onCancel={vi.fn()}
        onCancelFiles={vi.fn()}
        onCancelSelected={vi.fn()}
        onOpenRequest={vi.fn()}
        onRemove={vi.fn()}
        onRemoveFiles={vi.fn()}
        onRemoveSelected={vi.fn()}
        onRetry={vi.fn()}
        onRetryFiles={vi.fn()}
        onRetrySelected={vi.fn()}
        onSelectAll={vi.fn()}
        onSelectionChange={vi.fn()}
        onToggleCollapse={vi.fn()}
        selectedFiles={[]}
        selectedKeys={new Set()}
        sort={{ direction: 'descending', key: 'requested' }}
        transfers={transfers}
        {...overrides}
      />
    </MemoryRouter>,
  );

  it('renders a peer section, a folder section, and file rows', () => {
    renderGrouped([makeTransfer()]);

    expect(screen.getAllByText('adam').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Dir').length).toBeGreaterThan(0);
    expect(screen.getByText('song.flac')).toBeInTheDocument();
  });

  it('hides folder and file rows when the peer is collapsed', () => {
    renderGrouped([makeTransfer()], { collapsedKeys: new Set(['peer:adam']) });

    expect(screen.queryByText('Dir')).not.toBeInTheDocument();
    expect(screen.queryByText('song.flac')).not.toBeInTheDocument();
    expect(screen.getByText('adam')).toBeInTheDocument();
  });

  it('routes per-peer retry to the peer files', () => {
    const onRetryFiles = vi.fn();
    renderGrouped([makeTransfer()], { onRetryFiles });

    fireEvent.click(screen.getAllByRole('button', { name: 'Retry group' })[0]);

    expect(onRetryFiles).toHaveBeenCalledTimes(1);
    expect(onRetryFiles.mock.calls[0][0]).toHaveLength(1);
    expect(onRetryFiles.mock.calls[0][0][0].filename).toBe('Dir/song.flac');
  });

  it('routes per-folder remove to the folder files', () => {
    const onRemoveFiles = vi.fn();
    renderGrouped(
      [makeTransfer({ state: 'Completed, Succeeded' })],
      { onRemoveFiles },
    );

    // Second "Remove group" button is the folder-level action.
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove group' })[1]);

    expect(onRemoveFiles).toHaveBeenCalledTimes(1);
    expect(onRemoveFiles.mock.calls[0][0][0].filename).toBe('Dir/song.flac');
  });
});
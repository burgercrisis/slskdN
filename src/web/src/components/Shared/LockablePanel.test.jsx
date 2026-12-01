// <copyright file="LockablePanel.test.jsx" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import LockablePanel from './LockablePanel';
import { PinnedPanelsProvider } from '../../lib/pinnedPanels';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('LockablePanel', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('toggles the pinned class and persists the panel id', () => {
    render(
      <PinnedPanelsProvider>
        <LockablePanel id="panel-a">
          <div>panel content</div>
        </LockablePanel>
      </PinnedPanelsProvider>,
    );

    const lockButton = screen.getByRole('button', { name: 'Lock panel' });
    expect(lockButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(lockButton);

    const unlockButton = screen.getByRole('button', { name: 'Unlock panel' });
    expect(unlockButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('panel content').closest('.lockable-panel')).toHaveClass('is-pinned');
    expect(JSON.parse(localStorage.getItem('slskdn-pinned-panels'))).toContain('panel-a');
  });

  it('renders without a provider (no-op context)', () => {
    render(
      <LockablePanel id="panel-b">
        <div>standalone</div>
      </LockablePanel>,
    );

    expect(screen.getByText('standalone')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lock panel' })).toHaveAttribute('aria-pressed', 'false');
  });
});
import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ThemeDesigner from './ThemeDesigner';
import { DEFAULT_CUSTOM_THEME } from '../../lib/theme/customTheme';

const renderDesigner = (props = {}) => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  const onPreview = vi.fn();
  render(
    <ThemeDesigner
      initialConfig={DEFAULT_CUSTOM_THEME}
      onClose={onClose}
      onPreview={onPreview}
      onSave={onSave}
      open
      {...props}
    />,
  );
  return { onSave, onClose, onPreview };
};

describe('ThemeDesigner', () => {
  it('renders the wheel, controls and a passing contrast report', async () => {
    renderDesigner();
    expect(await screen.findByText('Custom theme designer')).toBeInTheDocument();
    expect(screen.getByTestId('theme-designer-rule')).toBeInTheDocument();
    expect(document.querySelector('.theme-designer-inner-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('theme-designer-contrast-summary')).toHaveTextContent(
      /pass WCAG AA/u,
    );
  });

  it('previews overrides on open and clears them on cancel', async () => {
    const { onPreview, onClose } = renderDesigner();
    await waitFor(() => expect(onPreview).toHaveBeenCalled());
    const lastPreview = onPreview.mock.calls.at(-1)[0];
    expect(lastPreview).toHaveProperty('--slskdn-accent-primary');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(onPreview).toHaveBeenLastCalledWith(null);
  });

  it('saves the config when every required pair passes', async () => {
    const { onSave } = renderDesigner();
    await waitFor(() =>
      expect(screen.getByTestId('theme-designer-contrast-summary')).toHaveTextContent(/pass WCAG AA/u),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject({ version: DEFAULT_CUSTOM_THEME.version });
  });

  it('resets the draft back to the initial config', async () => {
    renderDesigner();
    await waitFor(() => expect(screen.getByTestId('theme-designer-angle')).toBeInTheDocument());
    fireEvent.change(screen.getByTestId('theme-designer-angle'), { target: { value: '120' } });
    expect(screen.getByTestId('theme-designer-angle')).toHaveValue('120');
    fireEvent.click(screen.getByTestId('theme-designer-reset'));
    expect(screen.getByTestId('theme-designer-angle')).toHaveValue(
      String(DEFAULT_CUSTOM_THEME.angle),
    );
  });

  it('exposes the themed randomizer, per-parameter randomize and base-colour locks', async () => {
    renderDesigner();
    await waitFor(() => expect(screen.getByTestId('theme-designer-randomizer')).toBeInTheDocument());
    expect(screen.getByTestId('theme-designer-lock-hue')).toBeInTheDocument();
    expect(screen.getByTestId('theme-designer-lock-saturation')).toBeInTheDocument();
    expect(screen.getByTestId('theme-designer-lock-lightness')).toBeInTheDocument();
    // Global Randomize + one per-parameter button per control.
    expect(screen.getAllByRole('button', { name: /Randomize/u }).length).toBeGreaterThan(1);
  });

  it('renders base-colour lock checkboxes', async () => {
    renderDesigner();
    await waitFor(() => expect(screen.getByTestId('theme-designer-lock-hue')).toBeInTheDocument());
    const input = screen
      .getByTestId('theme-designer-lock-hue')
      .querySelector('input[type="checkbox"]');
    expect(input).toBeTruthy();
  });
});
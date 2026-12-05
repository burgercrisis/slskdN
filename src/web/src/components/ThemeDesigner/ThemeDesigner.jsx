import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Header, Icon, Modal } from 'semantic-ui-react';
import { interfaceText } from '../../lib/interfaceLocale';
import {
  buildCustomThemeFromGroups,
  buildGuardedScales,
  buildHarmonyGroups,
  DEFAULT_CUSTOM_THEME,
  validateCustomTheme,
} from '../../lib/theme/customTheme';
import { NO_LOCKS, randomizeFull, randomizeParameter, randomizeThemed } from '../../lib/theme/randomizers';
import { scaleToHex } from '../../lib/color';
import ColorWheel from './ColorWheel';
import DesignerControls from './DesignerControls';
import ContrastReport from './ContrastReport';
import './ThemeDesigner.css';

const PreviewStrip = ({ scales }) => (
  <div className="theme-designer-preview">
    <div className="theme-designer-preview-label">{interfaceText("Live preview")}</div>
    {[
      { key: 'surface', label: interfaceText("Surface"), values: scales.surface },
      { key: 'primary', label: interfaceText("Primary"), values: scales.primary },
      { key: 'secondary', label: interfaceText("Secondary"), values: scales.secondary },
    ].map((row) => (
      <div className="theme-designer-preview-row" key={row.key}>
        <span className="theme-designer-preview-row-label">{row.label}</span>
        <span className="theme-designer-preview-swatches">
          {row.values.map((value, index) => (
            <span
              className="theme-designer-preview-swatch"
              key={`${row.key}-${index}`}
              style={{ backgroundColor: scaleToHex(value) }}
              title={scaleToHex(value)}
            />
          ))}
        </span>
      </div>
    ))}
  </div>
);

/**
 * Theme designer modal: colour wheel + controls + live preview + WCAG report.
 * Emits preview overrides on every change and a final config on Save.
 */
const ThemeDesigner = ({
  open,
  initialConfig,
  onSave,
  onClose,
  onPreview,
}) => {
  const [config, setConfig] = useState(() => validateCustomTheme(initialConfig));
  const [locks, setLocks] = useState(NO_LOCKS);
  // The expensive pipeline (harmony -> WCAG guard -> CSS overrides) runs from a
  // config that is coalesced to one update per animation frame. A pointer drag
  // can fire 100+ change events per second; without this the guard, the 34
  // :root CSS-variable writes and the report re-render all run per event and
  // visibly lag. The wheel handle still tracks `config` at full speed.
  const [pipelineConfig, setPipelineConfig] = useState(config);

  useEffect(() => {
    if (open) {
      setConfig(validateCustomTheme(initialConfig));
    }
  }, [open, initialConfig]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setPipelineConfig(config));
    return () => cancelAnimationFrame(frame);
  }, [config]);

  // Build the harmony groups once and derive both the wheel handles and the
  // guarded theme from them (buildCustomTheme would regenerate them internally).
  const paletteGroups = useMemo(() => buildHarmonyGroups(pipelineConfig), [pipelineConfig]);
  const { overrides, guard } = useMemo(
    () => buildCustomThemeFromGroups(paletteGroups, pipelineConfig.contrast),
    [paletteGroups, pipelineConfig.contrast],
  );
  const scales = guard.scales;

  useEffect(() => {
    if (open && onPreview) {
      onPreview(overrides);
    }
  }, [open, overrides, onPreview]);

  const handleBaseColorChange = useCallback(
    (baseColor) => setConfig((current) => ({ ...current, baseColor })),
    [],
  );
  const handleContrastChange = useCallback(
    (contrast) => setConfig((current) => ({ ...current, contrast })),
    [],
  );
  const handleRandomize = useCallback(
    () => setConfig((current) => randomizeFull(current, locks)),
    [locks],
  );
  const handleRandomizeParameter = useCallback(
    (param) => setConfig((current) => randomizeParameter(current, param, locks)),
    [locks],
  );
  const handleRandomizeTheme = useCallback(
    (id) => setConfig((current) => randomizeThemed(current, id, locks)),
    [locks],
  );
  const handleReset = useCallback(
    () => setConfig(validateCustomTheme(DEFAULT_CUSTOM_THEME)),
    [],
  );

  const handleClose = () => {
    if (onPreview) onPreview(null);
    if (onClose) onClose();
  };

  const handleSave = () => {
    // Re-check against the live config: the displayed guard is coalesced to one
    // update per frame, so it can briefly lag a just-made change.
    if (!buildGuardedScales(config).guard.allPass) return;
    if (onSave) onSave(config);
  };

  const handleExport = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(config, null, 2));
    } catch {
      // Clipboard access can be denied; exporting is best-effort.
    }
  };

  const handleImport = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setConfig(validateCustomTheme(JSON.parse(text)));
    } catch {
      // Ignore malformed clipboard payloads.
    }
  };

  return (
    <Modal
      className="theme-designer-modal"
      closeOnDimmerClick={false}
      onClose={handleClose}
      open={open}
      size="large"
    >
      <Header>
        <Icon name="paint brush" />
        <Modal.Content><span>{interfaceText("Custom theme designer")}</span></Modal.Content>
      </Header>
      <Modal.Content className="theme-designer-body" data-testid="theme-designer-modal">
        <div className="theme-designer-column">
          <ColorWheel
            baseColor={config.baseColor}
            contrast={config.contrast}
            colorSpace={config.colorSpace}
            onChange={handleBaseColorChange}
            onContrastChange={handleContrastChange}
            paletteGroups={paletteGroups}
          />
          <DesignerControls
            config={config}
            locks={locks}
            onChange={setConfig}
            onLocksChange={setLocks}
            onRandomize={handleRandomize}
            onRandomizeParameter={handleRandomizeParameter}
            onRandomizeTheme={handleRandomizeTheme}
            onReset={handleReset}
          />
        </div>
        <div className="theme-designer-column">
          <PreviewStrip scales={scales} />
          <ContrastReport report={guard.report} />
        </div>
      </Modal.Content>
      <Modal.Actions>
        <Button onClick={handleClose}>{interfaceText("Cancel")}</Button>
        <Button onClick={handleExport}><Icon name="copy" />{interfaceText("Export")}</Button>
        <Button onClick={handleImport}><Icon name="paste" />{interfaceText("Import")}</Button>
        <Button
          data-testid="theme-designer-save"
          disabled={!guard.allPass}
          onClick={handleSave}
          positive
        >
          <Icon name="check" />
          {interfaceText("Save")}
        </Button>
      </Modal.Actions>
    </Modal>
  );
};

export default ThemeDesigner;
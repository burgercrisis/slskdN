import React, { useEffect, useMemo, useState } from 'react';
import { Button, Header, Icon, Modal } from 'semantic-ui-react';
import { interfaceText } from '../../lib/interfaceLocale';
import { buildCustomTheme, buildHarmonyGroups, DEFAULT_CUSTOM_THEME, validateCustomTheme } from '../../lib/theme/customTheme';
import { scaleToHex, HarmonyRule, VariantStrategy } from '../../lib/color';
import ColorWheel from './ColorWheel';
import DesignerControls from './DesignerControls';
import ContrastReport from './ContrastReport';
import './ThemeDesigner.css';

const RULES = Object.values(HarmonyRule);
const STRATEGIES = Object.values(VariantStrategy);

const randomizeConfig = (config) => {
  const baseColor = {
    h: Math.round(Math.random() * 360),
    s: 40 + Math.round(Math.random() * 50),
    l: 40 + Math.round(Math.random() * 25),
  };
  return {
    ...config,
    baseColor,
    harmonyRule: RULES[Math.floor(Math.random() * RULES.length)],
    angle: 15 + Math.round(Math.random() * 60),
    contrast: 30 + Math.round(Math.random() * 50),
    variantStrategy: STRATEGIES[Math.floor(Math.random() * STRATEGIES.length)],
  };
};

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

  useEffect(() => {
    if (open) {
      setConfig(validateCustomTheme(initialConfig));
    }
  }, [open, initialConfig]);

  const { overrides, guard, scales } = useMemo(() => {
    const result = buildCustomTheme(config);
    return { overrides: result.overrides, guard: result.guard, scales: result.guard.scales };
  }, [config]);

  const paletteGroups = useMemo(() => buildHarmonyGroups(config), [config]);

  useEffect(() => {
    if (open && onPreview) {
      onPreview(overrides);
    }
  }, [open, overrides, onPreview]);

  const handleClose = () => {
    if (onPreview) onPreview(null);
    if (onClose) onClose();
  };

  const handleSave = () => {
    if (!guard.allPass) return;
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
            onChange={(baseColor) => setConfig((current) => ({ ...current, baseColor }))}
            onContrastChange={(contrast) => setConfig((current) => ({ ...current, contrast }))}
            paletteGroups={paletteGroups}
          />
          <DesignerControls
            config={config}
            onChange={setConfig}
            onRandomize={() => setConfig((current) => randomizeConfig(current))}
            onReset={() => setConfig(validateCustomTheme(DEFAULT_CUSTOM_THEME))}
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
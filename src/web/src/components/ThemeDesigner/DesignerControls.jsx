import React from 'react';
import { Dropdown, Form, Icon } from 'semantic-ui-react';
import { interfaceText } from '../../lib/interfaceLocale';
import { HarmonyRule, VariantStrategy } from '../../lib/color';

const RULE_OPTIONS = Object.values(HarmonyRule).map((rule) => ({ key: rule, text: rule, value: rule }));
const STRATEGY_OPTIONS = Object.values(VariantStrategy).map((strategy) => ({ key: strategy, text: strategy, value: strategy }));
const SPACE_OPTIONS = [
  { key: 'HSL', text: 'HSL', value: 'HSL' },
  { key: 'OkLCh', text: 'OkLCh', value: 'OkLCh' },
];

const SliderField = ({ label, value, min, max, step = 1, onChange, testId }) => (
  <Form.Field>
    <label className="theme-designer-control-label" htmlFor={testId}>
      {interfaceText(label)}
      <span className="theme-designer-control-value">{value}</span>
    </label>
    <input
      data-testid={testId}
      id={testId}
      max={max}
      min={min}
      onChange={(event) => onChange(Number(event.target.value))}
      step={step}
      type="range"
      value={value}
    />
  </Form.Field>
);

/** Designer controls: harmony rule, spread, variants, contrast, strategy, space. */
const DesignerControls = ({
  config,
  onChange,
  onRandomize,
  onReset,
}) => {
  const update = (patch) => onChange({ ...config, ...patch });

  return (
    <Form className="theme-designer-controls">
      <Form.Field>
        <label className="theme-designer-control-label" htmlFor="theme-designer-rule">
          {interfaceText("Harmony rule")}
        </label>
        <Dropdown
          aria-label={interfaceText("Harmony rule")}
          data-testid="theme-designer-rule"
          fluid
          id="theme-designer-rule"
          onChange={(_event, data) => update({ harmonyRule: data.value })}
          options={RULE_OPTIONS}
          selection
          value={config.harmonyRule}
        />
      </Form.Field>

      <SliderField
        label="Spread"
        max={180}
        min={0}
        onChange={(angle) => update({ angle })}
        testId="theme-designer-angle"
        value={config.angle}
      />

      <SliderField
        label="Contrast"
        max={100}
        min={10}
        onChange={(contrast) => update({ contrast })}
        testId="theme-designer-contrast"
        value={config.contrast}
      />

      <Form.Field>
        <label className="theme-designer-control-label" htmlFor="theme-designer-strategy">
          {interfaceText("Variant strategy")}
        </label>
        <Dropdown
          aria-label={interfaceText("Variant strategy")}
          data-testid="theme-designer-strategy"
          fluid
          id="theme-designer-strategy"
          onChange={(_event, data) => update({ variantStrategy: data.value })}
          options={STRATEGY_OPTIONS}
          selection
          value={config.variantStrategy}
        />
      </Form.Field>

      <Form.Field>
        <label className="theme-designer-control-label" htmlFor="theme-designer-space">
          {interfaceText("Colour space")}
        </label>
        <Dropdown
          aria-label={interfaceText("Colour space")}
          data-testid="theme-designer-space"
          fluid
          id="theme-designer-space"
          onChange={(_event, data) => update({ colorSpace: data.value })}
          options={SPACE_OPTIONS}
          selection
          value={config.colorSpace}
        />
      </Form.Field>

      <div className="theme-designer-actions-row">
        <button
          className="theme-designer-action-button"
          data-testid="theme-designer-randomize"
          onClick={onRandomize}
          type="button"
        >
          <Icon name="random" />
          {interfaceText("Randomize")}
        </button>
        <button
          className="theme-designer-action-button"
          data-testid="theme-designer-reset"
          onClick={onReset}
          type="button"
        >
          <Icon name="undo" />
          {interfaceText("Reset to default")}
        </button>
      </div>
    </Form>
  );
};

export default DesignerControls;
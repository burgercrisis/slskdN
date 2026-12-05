import React from 'react';
import { Dropdown, Form, Icon } from 'semantic-ui-react';
import { interfaceText } from '../../lib/interfaceLocale';
import { HarmonyRule, VariantStrategy } from '../../lib/color';
import { THEMED_RANDOMIZERS } from '../../lib/theme/randomizers';

const RULE_OPTIONS = Object.values(HarmonyRule).map((rule) => ({ key: rule, text: rule, value: rule }));
const STRATEGY_OPTIONS = Object.values(VariantStrategy).map((strategy) => ({ key: strategy, text: strategy, value: strategy }));
const SPACE_OPTIONS = [
  { key: 'HSL', text: 'HSL', value: 'HSL' },
  { key: 'OkLCh', text: 'OkLCh', value: 'OkLCh' },
];

/** Small per-parameter "randomize this" button (ported from ChromaHarmony RandBtn). */
const RandBtn = ({ label, onClick }) => (
  <button
    aria-label={label}
    className="theme-designer-rand-button"
    onClick={onClick}
    title={label}
    type="button"
  >
    <Icon name="random" />
  </button>
);

const SliderField = ({ label, value, min, max, step = 1, onChange, testId, onRandomize }) => (
  <Form.Field>
    <label className="theme-designer-control-label" htmlFor={testId}>
      <span className="theme-designer-control-label-text">
        {interfaceText(label)}
        {onRandomize && <RandBtn label={interfaceText('Randomize {name}', { name: label })} onClick={onRandomize} />}
      </span>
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

/**
 * The dropdown-heavy fields, memoized on their own values. A wheel/slider drag
 * re-renders the designer every frame but leaves these values untouched, so the
 * (relatively expensive) Semantic UI dropdowns are not reconciled per move.
 * `onChange` is the stable state setter and receives a functional updater.
 */
const SelectFields = React.memo(
  ({ harmonyRule, variantStrategy, colorSpace, onChange, onRandomize, onRandomizeTheme, onRandomizeParameter }) => {
    // Rebuilt only when this memoized subtree actually re-renders (its values
    // changed), so labels still re-translate in that case.
    const randomizerOptions = [
      { key: 'full', text: interfaceText('Full random'), value: 'full' },
      ...THEMED_RANDOMIZERS.map((meta) => ({ key: meta.id, text: interfaceText(meta.label), value: meta.id })),
    ];

    return (
      <>
        <Form.Field>
          <label className="theme-designer-control-label" htmlFor="theme-designer-randomizer">
            {interfaceText("Randomizer")}
          </label>
          <Dropdown
            aria-label={interfaceText("Randomizer")}
            data-testid="theme-designer-randomizer"
            fluid
            id="theme-designer-randomizer"
            onChange={(_event, data) => (data.value === 'full' ? onRandomize() : onRandomizeTheme(data.value))}
            options={randomizerOptions}
            selection
            value=""
          />
        </Form.Field>

        <Form.Field>
          <label className="theme-designer-control-label" htmlFor="theme-designer-rule">
            <span className="theme-designer-control-label-text">
              {interfaceText("Harmony rule")}
              <RandBtn
                label={interfaceText('Randomize {name}', { name: "Harmony rule" })}
                onClick={() => onRandomizeParameter('harmony')}
              />
            </span>
          </label>
          <Dropdown
            aria-label={interfaceText("Harmony rule")}
            data-testid="theme-designer-rule"
            fluid
            id="theme-designer-rule"
            onChange={(_event, data) => onChange((current) => ({ ...current, harmonyRule: data.value }))}
            options={RULE_OPTIONS}
            selection
            value={harmonyRule}
          />
        </Form.Field>

        <Form.Field>
          <label className="theme-designer-control-label" htmlFor="theme-designer-strategy">
            <span className="theme-designer-control-label-text">
              {interfaceText("Variant strategy")}
              <RandBtn
                label={interfaceText('Randomize {name}', { name: "Variant strategy" })}
                onClick={() => onRandomizeParameter('strategy')}
              />
            </span>
          </label>
          <Dropdown
            aria-label={interfaceText("Variant strategy")}
            data-testid="theme-designer-strategy"
            fluid
            id="theme-designer-strategy"
            onChange={(_event, data) => onChange((current) => ({ ...current, variantStrategy: data.value }))}
            options={STRATEGY_OPTIONS}
            selection
            value={variantStrategy}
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
            onChange={(_event, data) => onChange((current) => ({ ...current, colorSpace: data.value }))}
            options={SPACE_OPTIONS}
            selection
            value={colorSpace}
          />
        </Form.Field>
      </>
    );
  },
);

SelectFields.displayName = 'SelectFields';

/**
 * Designer controls: themed randomizer, harmony rule, spread, contrast, variant
 * strategy, colour space, per-parameter randomize buttons and base-colour locks.
 */
const DesignerControls = ({
  config,
  onChange,
  onRandomize,
  onRandomizeTheme,
  onRandomizeParameter,
  onReset,
  locks,
  onLocksChange,
}) => {
  // Functional update so memoized children never merge a stale config snapshot.
  const update = (patch) => onChange((current) => ({ ...current, ...patch }));
  const toggleLock = (channel) => onLocksChange({ ...locks, [channel]: !locks[channel] });

  return (
    <Form className="theme-designer-controls">
      <SelectFields
        colorSpace={config.colorSpace}
        harmonyRule={config.harmonyRule}
        onChange={onChange}
        onRandomize={onRandomize}
        onRandomizeParameter={onRandomizeParameter}
        onRandomizeTheme={onRandomizeTheme}
        variantStrategy={config.variantStrategy}
      />

      <SliderField
        label="Spread"
        max={180}
        min={0}
        onChange={(angle) => update({ angle })}
        onRandomize={() => onRandomizeParameter('angle')}
        testId="theme-designer-angle"
        value={config.angle}
      />

      <SliderField
        label="Contrast"
        max={100}
        min={10}
        onChange={(contrast) => update({ contrast })}
        onRandomize={() => onRandomizeParameter('contrast')}
        testId="theme-designer-contrast"
        value={config.contrast}
      />

      <Form.Field>
        <label className="theme-designer-control-label">{interfaceText("Lock base colour")}</label>
        <div className="theme-designer-locks-row">
          <Form.Checkbox
            checked={locks.hue}
            data-testid="theme-designer-lock-hue"
            label={interfaceText("Hue")}
            onChange={() => toggleLock('hue')}
          />
          <Form.Checkbox
            checked={locks.saturation}
            data-testid="theme-designer-lock-saturation"
            label={interfaceText("Saturation")}
            onChange={() => toggleLock('saturation')}
          />
          <Form.Checkbox
            checked={locks.lightness}
            data-testid="theme-designer-lock-lightness"
            label={interfaceText("Lightness")}
            onChange={() => toggleLock('lightness')}
          />
        </div>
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
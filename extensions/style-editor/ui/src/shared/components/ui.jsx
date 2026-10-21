/* Origem: SuperDoc/src/components/ui.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/ui.jsx; cópia local do SuperDoc. */
import { PropertyRow } from "./PropertyRow.jsx";
import { t, useUILanguage, getUILanguage } from "../i18n/index.js";
import { StyleProperty } from "./StyleProperty.jsx";
import { useDeprecatedAlias } from "./useDeprecatedAlias.js";
import { Select, Switch, Tabs } from "@base-ui/react";
import { CheckmarkRegular, ChevronDownRegular, ChevronUpRegular } from "@fluentui/react-icons";
import { useRef, useState } from "react";

import { getPointStep, getSteppedValue } from "../lib/numeric-step.js";

export function IconButton({ label, children, className = "", ...props }) {
  useUILanguage();
  return (
    <button
      type="button"
      className={`icon-button ${className}`.trim()}
      aria-label={label}
      title={label}
      {...props}
    >
      {children}
    </button>
  );
}

export function SegmentedTabs({ value, onValueChange, tabs, label, ariaLabel, compact = false }) {
  useUILanguage();
  useDeprecatedAlias("SegmentedTabs", "ariaLabel", "label", ariaLabel);
  return (
    <Tabs.Root value={value} onValueChange={onValueChange} className="segmented-root">
      <Tabs.List className={`segmented-list ${compact ? "is-compact" : ""}`} aria-label={label ?? ariaLabel}>
        {tabs.map((tab) => (
          <Tabs.Tab key={tab.value} value={tab.value} className="segmented-tab">
            {tab.label}
          </Tabs.Tab>
        ))}
      </Tabs.List>
    </Tabs.Root>
  );
}

export function Toggle({ value, onValueChange, checked, onCheckedChange, disabled = false, label, labelText, ariaLabel, inherited = false, onInherit, variant = "compact" }) {
  useUILanguage();
  useDeprecatedAlias("Toggle", "checked", "value", checked);
  useDeprecatedAlias("Toggle", "onCheckedChange", "onValueChange", onCheckedChange);
  useDeprecatedAlias("Toggle", "ariaLabel", "label / labelText", ariaLabel);
  const accessibleLabel = labelText ?? (typeof label === "string" ? label : ariaLabel);
  if (typeof label !== "string" && typeof accessibleLabel !== "string") {
    throw new TypeError(t("Toggle exige labelText quando label é um nó React."));
  }
  // The field variant already names the switch explicitly. A wrapping label
  // would also name the switch through its own contents in Base UI.
  const Row = variant === "field" ? "div" : "label";
  return (
    <StyleProperty enabled={Boolean(onInherit) && !disabled} label={accessibleLabel} inherited={inherited} onInherit={onInherit}>
      <PropertyRow as={Row} label={label} className={`toggle-row ${variant === "field" ? "toggle-row--field" : ""} ${disabled ? "is-disabled" : ""} ${inherited ? "is-inherited" : ""}`}>
        {inherited ? <span className="inherit-placeholder">{t("Herdar")}</span> : null}
        <Switch.Root aria-label={accessibleLabel} aria-labelledby="" checked={value ?? checked ?? false} disabled={disabled}
          onCheckedChange={onValueChange ?? onCheckedChange} className={`switch-root ${variant === "field" ? "switch-root--field" : ""}`}>
          {variant === "field" && <>
            <span className="switch-field-off" aria-hidden="true">{t("Desligado")}</span>
            <span className="switch-field-on" aria-hidden="true">{t("Ligado")}</span>
          </>}
          <Switch.Thumb className="switch-thumb">{variant === "field" && <span className="switch-thumb-face" />}</Switch.Thumb>
        </Switch.Root>
      </PropertyRow>
    </StyleProperty>
  );
}

export function NumericInput({ label, value, min, max, step, snapToStep = false, disabled = false, onValueChange, onChange, onCommit, onDraftReset, placeholder, inherited = false, onInherit, onClear }) {
  useUILanguage();
  useDeprecatedAlias("NumericInput", "onChange", "onValueChange", onChange);
  useDeprecatedAlias("NumericInput", "onClear", "onInherit", onClear);
  const changeValue = onValueChange ?? onChange;
  const inheritValue = onInherit ?? onClear;
  const displayedValue = inherited ? null : value;
  const [inputState, setInputState] = useState(() => ({
    sourceValue: displayedValue,
    text: String(displayedValue ?? ""),
  }));
  const enterCommittedRef = useRef(false);
  const editedRef = useRef(false);

  if (!Object.is(inputState.sourceValue, displayedValue)) {
    setInputState({ sourceValue: displayedValue, text: String(displayedValue ?? "") });
  }

  const setInputValue = (text) => setInputState({ sourceValue: displayedValue, text });
  const inputValue = inputState.text;
  const commit = (rawValue, clamp = false, final = false, commitOptions) => {
    if (rawValue.trim() === "" || rawValue === "-" || rawValue === "." || rawValue === "-.") return null;
    const numeric = Number(rawValue);
    if (!Number.isFinite(numeric)) return null;
    if (clamp && !editedRef.current) return numeric;
    if (!clamp && (numeric < min || numeric > max)) return null;
    const normalized = snapToStep && clamp && step > 0
      ? Number((Math.ceil(numeric / step - 1e-10) * step).toFixed(6)) : numeric;
    const nextValue = Math.min(max, Math.max(min, normalized));
    changeValue?.(nextValue);
    if (final) onCommit?.(nextValue, commitOptions);
    if (clamp) setInputValue(String(nextValue));
    return nextValue;
  };

  return (
    <input
      type="number"
      aria-label={label}
      value={inputValue}
      placeholder={inherited ? t("Herdar") : placeholder}
      className={inherited ? "is-inherited" : undefined}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onFocus={() => { editedRef.current = false; }}
      onChange={(event) => {
        editedRef.current = true;
        enterCommittedRef.current = false;
        setInputValue(event.target.value);
        commit(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          editedRef.current = true;
          event.preventDefault();
          event.stopPropagation();
          const numeric = inputValue.trim() === "" ? (Number.isFinite(Number(value)) ? Number(value) : min) : Number(inputValue);
          if (!Number.isFinite(numeric)) return;
          const nextValue = getSteppedValue({ value: numeric, direction: event.key === "ArrowUp" ? 1 : -1, step, min, max, snapToStep });
          enterCommittedRef.current = snapToStep;
          setInputValue(String(nextValue));
          commit(String(nextValue), false, snapToStep, { keepFocus: true });
          return;
        }
        if (event.key !== "Enter") return;
        event.preventDefault();
        event.stopPropagation();
        const committedValue = commit(inputValue, true, true, { keepFocus: true });
        enterCommittedRef.current = committedValue !== null;
        if (committedValue === null) {
          setInputValue(String(displayedValue ?? ""));
          onDraftReset?.();
        }
      }}
      onBlur={() => {
        onDraftReset?.();
        if (inputValue.trim() === "" && inheritValue) { inheritValue(); return; }
        if (inputValue.trim() === "" || !Number.isFinite(Number(inputValue))) {
          enterCommittedRef.current = false;
          setInputValue(String(displayedValue ?? ""));
          return;
        }
        if (enterCommittedRef.current) {
          enterCommittedRef.current = false;
          return;
        }
        commit(inputValue, true, true, { keepFocus: false });
      }}
    />
  );
}

export function NumericStepper({
  label,
  value,
  unit = "pt",
  min = 0,
  max = 720,
  step = 1,
  snapToStep = false,
  disabled = false,
  className = "",
  onValueChange,
  onChange,
  onCommit,
  inherited = false,
  onInherit,
}) {
  useUILanguage();
  useDeprecatedAlias("NumericStepper", "onChange", "onValueChange", onChange);
  const effectiveStep = Number.isFinite(step) ? Number(step) : getPointStep();
  const [inputDraft, setInputDraft] = useState(null);
  if (inputDraft && (!Object.is(inputDraft.sourceValue, value) || inputDraft.inherited !== inherited)) {
    setInputDraft(null);
  }
  const numericValue = inputDraft && Object.is(inputDraft.sourceValue, value) && inputDraft.inherited === inherited
    ? inputDraft.value
    : Number.isFinite(Number(value)) ? Number(value) : min;
  // Commit-only fields still need their buttons to follow the number being edited.
  const changeValue = (nextValue) => {
    setInputDraft({ sourceValue: value, inherited, value: nextValue });
    (onValueChange ?? onChange)?.(nextValue);
  };
  const stepLabel = unit ? t("{0} {1}", [effectiveStep, unit]) : String(effectiveStep);
  const changeBy = (direction) => {
    const nextValue = getSteppedValue({
      value: numericValue,
      direction,
      step: effectiveStep,
      snapToStep,
      min,
      max,
    });
    if (nextValue === numericValue) return;
    changeValue?.(nextValue);
    onCommit?.(nextValue, { keepFocus: false });
  };

  return (
    <div
      className={`numeric-stepper ${unit && !inherited ? "has-unit" : "has-no-unit"} ${className}`.trim()}
      role="group"
      aria-label={label}
    >
      <span className="numeric-stepper-value">
        <NumericInput
          label={label}
          value={value}
          placeholder={inherited ? t("Herdar") : undefined}
          onInherit={onInherit}
          inherited={inherited}
          min={min}
          max={max}
          step={effectiveStep}
          snapToStep={snapToStep}
          disabled={disabled}
          onValueChange={changeValue}
          onCommit={onCommit}
          onDraftReset={() => setInputDraft(null)}
        />
        {unit && !inherited ? <span aria-hidden="true">{unit}</span> : null}
      </span>
      <span className="numeric-stepper-actions">
        <button
          type="button"
          aria-label={t("Aumentar {0} em {1}", [label.toLocaleLowerCase(getUILanguage()), stepLabel])}
          title={t("Aumentar em {0}", [stepLabel])}
          tabIndex={-1}
          disabled={disabled || numericValue >= max}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => changeBy(1)}
        ><ChevronUpRegular aria-hidden="true" /></button>
        <button
          type="button"
          aria-label={t("Diminuir {0} em {1}", [label.toLocaleLowerCase(getUILanguage()), stepLabel])}
          title={t("Diminuir em {0}", [stepLabel])}
          tabIndex={-1}
          disabled={disabled || numericValue <= min}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => changeBy(-1)}
        ><ChevronDownRegular aria-hidden="true" /></button>
      </span>
    </div>
  );
}

export function Field({ label, children, inline = false }) {
  useUILanguage();
  return (
    <label className={`field ${inline ? "field-inline" : ""}`}>
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

const INHERIT_VALUE = { inherit: true };

export function AppSelect({
  value,
  onValueChange,
  options,
  label,
  ariaLabel,
  inherited = false,
  onInherit,
  className = "",
  disabled = false,
  defaultOpen = false,
  itemClassName = "",
  showChevron = true,
  renderOption,
  portalContainer,
}) {
  useUILanguage();
  useDeprecatedAlias("AppSelect", "ariaLabel", "label", ariaLabel);
  const items = onInherit ? [{ value: INHERIT_VALUE, label: t("Herdar") }, ...options] : options;
  const selectedValue = inherited && onInherit ? INHERIT_VALUE : value;

  return (
    <Select.Root
      items={items}
      value={selectedValue}
      disabled={disabled}
      defaultOpen={defaultOpen}
      modal={false}
      onValueChange={(nextValue) => {
        if (nextValue === INHERIT_VALUE) onInherit?.();
        else if (nextValue !== null) onValueChange?.(nextValue);
      }}
    >
      <Select.Trigger
        className={`app-select-trigger ${inherited ? "is-inherited" : ""} ${className}`.trim()}
        aria-label={label ?? ariaLabel}
      >
        {inherited ? <span>{t("Herdar")}</span> : renderOption ? renderOption(options.find((option) => Object.is(option.value, value)) || { value, label: "" }, true) : <Select.Value />}
        {showChevron ? <Select.Icon className="app-select-icon"><ChevronDownRegular /></Select.Icon> : null}
      </Select.Trigger>
      <Select.Portal container={portalContainer}>
        <Select.Positioner
          className="app-select-positioner"
          side="bottom"
          align="end"
          sideOffset={4}
          collisionPadding={12}
          alignItemWithTrigger={false}
        >
          <Select.Popup className="app-select-popup">
            <Select.List className="app-select-list">
              {items.map((option) => (
                <Select.Item
                  key={option.value === INHERIT_VALUE ? "inherit" : `${typeof option.value}:${option.value}`}
                  className={`app-select-item ${itemClassName}`.trim()}
                  value={option.value}
                  label={String(option.label)}
                  disabled={option.disabled}
                >
                  <Select.ItemIndicator className="app-select-item-indicator"><CheckmarkRegular /></Select.ItemIndicator>
                  <Select.ItemText className="app-select-item-text">{renderOption && option.value !== INHERIT_VALUE ? renderOption(option, false) : option.label}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

export { Button } from "./Button.jsx";

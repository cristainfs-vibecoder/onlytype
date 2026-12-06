import { Menu } from '@base-ui/react/menu';
import { Tooltip } from '@base-ui/react/tooltip';
import { InheritanceMark, InheritanceTooltip, inheritedProperty, inheritanceLabel, useInheritance, useControlInheritance } from './InheritanceContext.jsx';
import { formatMeasure, originValueLabel } from '../../inheritance-presentation.js';
import { inheritedStep } from '../../inheritance-controls.js';
/* Origem: SuperDoc/src/components/ui.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/ui.jsx; cópia local do SuperDoc. */
import { PropertyRow } from "./PropertyRow.jsx";
import { t, useUILanguage, getUILanguage } from "../i18n/index.js";
import { StyleProperty } from "./StyleProperty.jsx";
import { useDeprecatedAlias } from "./useDeprecatedAlias.js";
import { Select, Switch, Tabs } from "@base-ui/react";
import { CheckmarkRegular, ChevronDownRegular, ChevronUpRegular } from "@fluentui/react-icons";
import { useEffect, useRef, useState } from "react";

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
  const property = useInheritance();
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
        {inherited ? <span className="inherit-placeholder">{t("Herdado")}</span> : null}
        <InheritanceTooltip property={property}><Switch.Root aria-label={accessibleLabel} checked={value ?? checked ?? false} disabled={disabled}
          onCheckedChange={onValueChange ?? onCheckedChange} className={`switch-root ${variant === "field" ? "switch-root--field" : ""}`}>
          {variant === "field" && <>
            <span className="switch-field-off" aria-hidden="true">{t("Desligado")}</span>
            <span className="switch-field-on" aria-hidden="true">{t("Ligado")}</span>
          </>}
          <InheritanceMark property={property} /><Switch.Thumb className="switch-thumb">{variant === "field" && <span className="switch-thumb-face" />}</Switch.Thumb>
        </Switch.Root></InheritanceTooltip>
      </PropertyRow>
    </StyleProperty>
  );
}

export function NumericInput({ label, value, min, max, step, snapToStep = false, disabled = false, invalid, describedBy, onValueChange, onChange, onCommit, onDraftReset, onStep, placeholder, inherited = false, onInherit, onClear, emptyValue = min, inputRef, hidden, onFocus, onBlur }) {
  useUILanguage();
  useDeprecatedAlias("NumericInput", "onChange", "onValueChange", onChange);
  useDeprecatedAlias("NumericInput", "onClear", "onInherit", onClear);
  const changeValue = onValueChange ?? onChange;
  const inheritValue = onInherit ?? onClear;
  const displayedValue = value;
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
      ref={inputRef}
      hidden={hidden}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      value={inputValue}
      placeholder={placeholder}
      className={inherited ? "is-inherited" : undefined}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onFocus={() => { editedRef.current = false; onFocus?.(); }}
      onChange={() => {}}
      onInput={(event) => {
        editedRef.current = true;
        enterCommittedRef.current = false;
        setInputValue(event.target.value);
        commit(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          if (onStep) { event.preventDefault(); event.stopPropagation(); onStep(event.key === "ArrowUp" ? 1 : -1); return; }
          editedRef.current = true;
          event.preventDefault();
          event.stopPropagation();
          const numeric = inputValue.trim() === "" ? (Number.isFinite(Number(value)) ? Number(value) : emptyValue) : Number(inputValue);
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
        onBlur?.();
        onDraftReset?.();
        if (inputValue.trim() === "" && inheritValue) { if (editedRef.current) inheritValue(); return; }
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
  invalid,
  describedBy,
  className = "",
  onValueChange,
  onChange,
  onCommit,
  inherited = false,
  onInherit,
  placeholder,
  emptyValue = min,
  inheritance: explicitInheritance,
}) {
  useUILanguage();
  const inheritedContext = useInheritance();
  const property = useControlInheritance(explicitInheritance, inheritedContext);
  const originPresentation = ['character', 'marker', 'level'].includes(property?.presentation);
  // Origin fields re-inherit only through the menu or an empty field, never through ↓ at the minimum.
  const canInherit = Boolean(property && !property.disabled && !originPresentation);
  const [inputFocused, setInputFocused] = useState(false);
  if (disabled && inputFocused) setInputFocused(false);
  const inputRef = useRef(null);
  useEffect(() => { if (inputFocused) inputRef.current?.focus(); }, [inputFocused]);
  inherited = property ? inheritedProperty(property) : inherited;
  useDeprecatedAlias("NumericStepper", "onChange", "onValueChange", onChange);
  const effectiveStep = Number.isFinite(step) ? Number(step) : getPointStep();
  const [inputDraft, setInputDraft] = useState(null);
  if (inputDraft && (!Object.is(inputDraft.sourceValue, value) || inputDraft.inherited !== inherited)) {
    setInputDraft(null);
  }
  const numericValue = inputDraft && Object.is(inputDraft.sourceValue, value) && inputDraft.inherited === inherited
    ? inputDraft.value
    : Number.isFinite(Number(value)) ? Number(value) : emptyValue;
  // Commit-only fields still need their buttons to follow the number being edited.
  const changeValue = (nextValue) => {
    setInputDraft({ sourceValue: value, inherited, value: nextValue });
    (onValueChange ?? onChange)?.(nextValue);
  };
  const stepLabel = unit ? t("{0} {1}", [effectiveStep, unit]) : String(effectiveStep);
  const changeBy = (direction) => {
    const nextValue = inheritedStep({
      inherited, canInherit,
      value: numericValue,
      direction,
      step: effectiveStep,
      snapToStep,
      min,
      max,
    });
    if (nextValue === null) { inheritValue(); return; }
    if (nextValue === numericValue) return;
    changeValue?.(nextValue);
    onCommit?.(nextValue, { keepFocus: false });
  };

  const originLabel = originValueLabel(property, value, unit);
  const originInherited = originPresentation && inherited;
  const showOrigin = originInherited && !inputFocused;
  const menuLabel = originValueLabel(property, inherited ? value : property?.inheritedValue, unit, true);
  const inheritValue = () => { setInputDraft(null); property.onInherit(); };

  return (
    <InheritanceTooltip property={property} value={originInherited ? formatMeasure(value, unit) : undefined}><div
      className={`numeric-stepper ${originPresentation ? 'sd-origin-field' : ''} ${property ? "has-inheritance" : ""} ${unit ? "has-unit" : "has-no-unit"} ${className}`.trim()}
      role="group"
      aria-label={label}
      aria-description={originInherited ? originLabel : undefined}
    >
      {property && !originPresentation && <Menu.Root><Menu.Trigger className="sd-stepper-inheritance" aria-label={"Herança de " + label.toLocaleLowerCase("pt-BR")} disabled={disabled || property.disabled}>{!inherited ? <ChevronDownRegular aria-hidden="true" /> : <InheritanceMark property={property} />}</Menu.Trigger><Menu.Portal><Menu.Positioner className="font-menu-positioner" align={property.presentation === 'marker' ? 'end' : undefined} sideOffset={4} collisionPadding={property.presentation === 'marker' ? 8 : 12}><Menu.Popup className="font-menu-popup"><Menu.Item className="style-item-context-action" disabled={property.disabled || inherited} onClick={inheritValue}>{inheritanceLabel(property)}</Menu.Item></Menu.Popup></Menu.Positioner></Menu.Portal></Menu.Root>}
      <span className="numeric-stepper-value">
        {showOrigin && <span className="sd-origin-field-label" tabIndex={disabled ? undefined : 0} onFocus={() => setInputFocused(true)} onClick={() => { if (!disabled) setInputFocused(true); }}>{inheritanceLabel(property)}</span>}
        <NumericInput
          inputRef={originPresentation ? inputRef : undefined}
          hidden={originPresentation ? showOrigin : undefined}
          onFocus={originPresentation ? () => setInputFocused(true) : undefined}
          // Leaving the window keeps the field visible, so focus returns to it.
          onBlur={originPresentation ? () => { if (document.hasFocus()) setInputFocused(false); } : undefined}
          label={label}
          invalid={invalid}
          describedBy={describedBy}
          value={value}
          placeholder={placeholder}
          emptyValue={emptyValue}
          onInherit={property ? property.onInherit : onInherit}
          onStep={changeBy}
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
        {unit && !showOrigin ? <span aria-hidden="true">{unit}</span> : null}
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
          disabled={disabled || numericValue <= min && (!canInherit || inherited)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => changeBy(-1)}
        ><ChevronDownRegular aria-hidden="true" /></button>
      </span>
      {originPresentation && <Select.Root items={[{ value: 'inherit', label: menuLabel }]} value={inherited ? 'inherit' : null} disabled={disabled || property.disabled} modal={false} onValueChange={next => { if (next === 'inherit' && !inherited) inheritValue(); }}>
        <Select.Trigger className="sd-stepper-inheritance" aria-label={"Herança de " + label.toLocaleLowerCase("pt-BR")}><ChevronDownRegular aria-hidden="true" /></Select.Trigger>
        <Select.Portal><Select.Positioner className="app-select-positioner" side="bottom" align="end" sideOffset={4} collisionPadding={12} alignItemWithTrigger={false}><Select.Popup className="app-select-popup sd-stepper-origin-popup"><Select.List className="app-select-list">
          <Select.Item className="app-select-item" value="inherit" label={menuLabel}><Select.ItemIndicator className="app-select-item-indicator"><CheckmarkRegular /></Select.ItemIndicator><Select.ItemText className="app-select-item-text">{menuLabel}</Select.ItemText></Select.Item>
        </Select.List></Select.Popup></Select.Positioner></Select.Portal>
      </Select.Root>}
    </div></InheritanceTooltip>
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
  onOpenChange,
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
  side = "bottom",
  popupClassName = "",
  preservedValueLabel,
  triggerTooltip,
  inheritance: explicitInheritance,
}) {
  useUILanguage();
  useDeprecatedAlias("AppSelect", "ariaLabel", "label", ariaLabel);
  const context = useInheritance();
  const property = useControlInheritance(explicitInheritance, context);
  const inheritAction = property ? property.onInherit : onInherit;
  inherited = property ? inheritedProperty(property) : inherited;
  const items = inheritAction ? [{ value: INHERIT_VALUE, label: property ? inheritanceLabel(property) : t("Herdar"), disabled: property?.disabled || inherited }, ...options] : options;
  const selectedValue = ['character', 'marker', 'level'].includes(property?.presentation) && inherited ? INHERIT_VALUE : value;

  const hasBadge = Boolean(items.find(option => Object.is(option.value, selectedValue))?.badge);
  const trigger = <Select.Trigger
        className={`app-select-trigger ${hasBadge ? "has-badge" : ""} ${inherited ? "is-inherited" : ""} ${className}`.trim()}
        aria-label={label ?? ariaLabel}
      >
        <InheritanceMark property={property} />
        {hasBadge && <span className="app-select-badge-dot" aria-hidden="true" />}
        {['character', 'marker', 'level'].includes(property?.presentation) && inherited ? inheritanceLabel(property) : renderOption ? renderOption(options.find((option) => Object.is(option.value, value)) || { value, label: "" }, true) : <Select.Value className="app-select-value">{selected => items.find(option => Object.is(option.value, selected))?.label ?? preservedValueLabel}</Select.Value>}
        {showChevron ? <Select.Icon className="app-select-icon"><ChevronDownRegular /></Select.Icon> : null}
      </Select.Trigger>;

  return (
    <Select.Root
      items={items}
      value={selectedValue}
      disabled={disabled}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      modal={false}
      onValueChange={(nextValue) => {
        if (nextValue === INHERIT_VALUE) inheritAction?.();
        else if (nextValue !== null) onValueChange?.(nextValue);
      }}
    >
      {triggerTooltip ? <Tooltip.Root><Tooltip.Trigger render={trigger} /><Tooltip.Portal container={document.getElementById('root')}><Tooltip.Positioner sideOffset={6}><Tooltip.Popup role="tooltip" className="sd-origin-tooltip">{triggerTooltip}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root> : <InheritanceTooltip property={property}>{trigger}</InheritanceTooltip>}
      <Select.Portal container={portalContainer}>
        <Select.Positioner
          className="app-select-positioner"
          side={side}
          align="end"
          sideOffset={4}
          collisionPadding={12}
          alignItemWithTrigger={false}
        >
          <Select.Popup className={`app-select-popup ${popupClassName}`.trim()}>
            <Select.List className="app-select-list">
              {items.map((option) => (
                <Select.Item
                  key={option.value === INHERIT_VALUE ? "inherit" : `${typeof option.value}:${option.value}`}
                  className={`app-select-item ${option.badge ? "has-badge" : ""} ${itemClassName}`.trim()}
                  value={option.value}
                  label={String(option.label)}
                  disabled={option.disabled}
                >
                  <Select.ItemIndicator className="app-select-item-indicator"><CheckmarkRegular /></Select.ItemIndicator>
                  <Select.ItemText className="app-select-item-text">{renderOption && option.value !== INHERIT_VALUE ? renderOption(option, false) : option.label}</Select.ItemText>
                  {option.badge && <span className="app-select-badge"><span className="app-select-badge-dot" aria-hidden="true" />{option.badge}</span>}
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

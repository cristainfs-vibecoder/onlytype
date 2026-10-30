import { useInheritance } from './InheritanceContext.jsx';
import { OriginTooltip } from './OriginTooltip.jsx';
/* Origem: SuperDoc/src/components/IconChoiceGroup.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/IconChoiceGroup.jsx; cópia local do SuperDoc. */
/** Exclusive property values, separate from navigation tabs and formatting toggles. */
export function IconChoiceGroup({ label, value, onValueChange, options, className = "", preserveFocus = false, tooltip = false }) {
  const property = useInheritance();
  return <div className={`alignment-controls icon-choice-group ${className}`.trim()} role="group" aria-label={label}
    style={{ "--choice-count": options.length }}>
    {options.map(({ value: optionValue, label: optionLabel, icon: Icon, disabled }) => { const button = <button
      key={optionValue} type="button" aria-label={optionLabel} title={tooltip ? undefined : optionLabel}
      aria-pressed={value === optionValue} disabled={disabled}
      className={value === optionValue ? "is-active" : ""}
      onMouseDown={preserveFocus ? (event) => event.preventDefault() : undefined}
      onClick={() => onValueChange(optionValue)}><Icon aria-hidden="true" /></button>; return tooltip || property ? <OriginTooltip key={optionValue} label={optionLabel} source={value === optionValue ? property?.source : undefined} description={property && value === optionValue ? undefined : optionLabel}>{button}</OriginTooltip> : button; })}
  </div>;
}

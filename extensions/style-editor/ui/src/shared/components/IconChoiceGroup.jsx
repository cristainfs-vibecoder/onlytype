/* Origem: SuperDoc/src/components/IconChoiceGroup.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/IconChoiceGroup.jsx; cópia local do SuperDoc. */
/** Exclusive property values, separate from navigation tabs and formatting toggles. */
export function IconChoiceGroup({ label, value, onValueChange, options, className = "", preserveFocus = false }) {
  return <div className={`alignment-controls icon-choice-group ${className}`.trim()} role="group" aria-label={label}
    style={{ "--choice-count": options.length }}>
    {options.map(({ value: optionValue, label: optionLabel, icon: Icon, disabled }) => <button
      key={optionValue} type="button" aria-label={optionLabel} title={optionLabel}
      aria-pressed={value === optionValue} disabled={disabled}
      className={value === optionValue ? "is-active" : ""}
      onMouseDown={preserveFocus ? (event) => event.preventDefault() : undefined}
      onClick={() => onValueChange(optionValue)}><Icon aria-hidden="true" /></button>)}
  </div>;
}

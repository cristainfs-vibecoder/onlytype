/* Origem: SuperDoc/src/components/InspectorFields.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/InspectorFields.jsx; cópia local do SuperDoc. */
import { useDeprecatedAlias } from "./useDeprecatedAlias.js";
import { useId } from "react";
import { DisclosureTrigger } from "./DisclosureTrigger.jsx";
import { PropertyRow } from "./PropertyRow.jsx";
import { NumericStepper } from "./ui.jsx";

export function AccordionSection({ title, icon: Icon, open, onToggle, children, className = "" }) {
  const contentId = useId();
  return (
    <section className={`inspector-accordion ${open ? "is-open" : "is-collapsed"} ${className}`.trim()}>
      <DisclosureTrigger className="accordion-trigger" open={open} onToggle={onToggle} controlsId={open ? contentId : undefined}>
        <span className="accordion-title">
          {Icon ? <Icon className="accordion-icon" filled={open} aria-hidden="true" /> : null}
          <span>{title}</span>
        </span>
      </DisclosureTrigger>
      {open ? <div id={contentId} className="accordion-content">{children}</div> : null}
    </section>
  );
}

export function NumberField({ label, value, unit = "pt", min = 0, max = 720, step = 1, disabled = false, onValueChange, onChange, onCommit, inherited = false, onInherit, inheritance, icon }) {
  useDeprecatedAlias("NumberField", "onChange", "onValueChange", onChange);
  return (
    <PropertyRow className="compact-field" label={label} icon={icon}>
      <NumericStepper inheritance={inheritance} label={label} value={value} unit={unit} min={min} max={max} step={step} disabled={disabled} onValueChange={onValueChange ?? onChange} onCommit={onCommit} inherited={inherited} onInherit={onInherit} />
    </PropertyRow>
  );
}

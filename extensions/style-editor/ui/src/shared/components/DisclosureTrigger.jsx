/* Origem: SuperDoc/src/components/DisclosureTrigger.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/DisclosureTrigger.jsx; cópia local do SuperDoc. */
import { ChevronRightRegular } from "@fluentui/react-icons";

/** Shared trigger only: each composition owns the lifetime of its content. */
export function DisclosureTrigger({ open, onToggle, controlsId, className = "", children, ...props }) {
  return <button {...props} type="button" className={`disclosure-trigger ${className}`.trim()}
    aria-expanded={open} aria-controls={controlsId} onClick={onToggle}>
    {children}
    <ChevronRightRegular className="disclosure-chevron" aria-hidden="true" />
  </button>;
}

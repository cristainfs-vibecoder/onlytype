/* Origem: SuperDoc/src/components/PropertyRow.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/PropertyRow.jsx; cópia local do SuperDoc. */
/** Shared label/control layout. Controls retain their own accessible names. */
export function PropertyRow({ label, children, className = "", stacked = false, as: Row = "div", icon: Icon, ...props }) {
  return <Row {...props} className={`property-row ${stacked ? "property-row--stacked" : ""} ${Icon ? "has-icon" : ""} ${className}`.trim()}>
    <span className="property-row-label">{Icon && <Icon className="property-row-icon" aria-hidden="true" />}{label}</span>
    {children}
  </Row>;
}

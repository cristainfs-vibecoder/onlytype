/* Origem: SuperDoc/src/components/Button.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/Button.jsx; cópia local do SuperDoc. */
export function Button({ variant = "secondary", type = "button", disabled = false, loading = false, icon, className = "", children, ...props }) {
  return (
    <button {...props} type={type} disabled={disabled || loading} aria-busy={loading || props["aria-busy"] || undefined}
      className={`ui-button ui-button--${variant} ${className}`.trim()}>
      <span className="ui-button-content" style={loading ? { opacity: 0 } : undefined}>
        {icon ? <span className="ui-button-icon" aria-hidden="true">{icon}</span> : null}
        {children}
      </span>
      {loading ? <span className="ui-button-spinner" aria-hidden="true" /> : null}
    </button>
  );
}

/* Origem: SuperDoc/src/components/StyleProperty.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/StyleProperty.jsx; cópia local do SuperDoc. */
import { t, useUILanguage } from "../i18n/index.js";
import { PropertyOptions } from './PropertyOptions.jsx';

// Reuses the inspector controls and its menu. Inheritance is an operation on a
// property, including explicit false/zero, rather than a second editing form.
export function StyleProperty({ enabled, label, inherited, onInherit, children, originLabel }) {
  useUILanguage();
  if (!enabled) return children;
  const state = originLabel || (inherited ? t("Herdado") : t("Definido neste estilo"));
  return <PropertyOptions label={label} source={{ kind: inherited ? 'base' : 'self' }} originLabel={state} onInherit={onInherit}>{children}</PropertyOptions>;
}

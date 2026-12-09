import { t } from '../i18n/index.js';
/* Origem: SuperDoc/src/components/useDeprecatedAlias.js; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/useDeprecatedAlias.js; cópia local do SuperDoc. */
import { useEffect } from "react";

const reported = new Set();

// Compatibility for one release. Internal callers use the canonical props.
export function useDeprecatedAlias(component, oldName, newName, value) {
  const supplied = value !== undefined;
  useEffect(() => {
    if (!import.meta.env?.DEV || !supplied) return;
    const key = `${component}.${oldName}`;
    if (reported.has(key)) return;
    reported.add(key);
    console.warn(t('errors.deprecated', [key, newName]));
  }, [component, oldName, newName, supplied]);
}

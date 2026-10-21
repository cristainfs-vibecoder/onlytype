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
    console.warn(`${key} está depreciado; use ${newName}. O alias será removido na próxima versão.`);
  }, [component, oldName, newName, supplied]);
}

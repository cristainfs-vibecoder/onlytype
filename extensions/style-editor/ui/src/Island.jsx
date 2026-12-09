import { t, getUILanguage } from './shared/i18n/index.js';
/* Origem: SuperDoc/prototypes/editor-de-estilos/src/Island.jsx; cópia local para o ONLYOFFICE. */
import { useInheritanceScope } from './shared/components/InheritanceContext.jsx';
import { ArrowResetRegular } from '@fluentui/react-icons';
import { IconButton } from './shared/components/ui.jsx';

/** Ilha estática do inspetor do Quill: mesma superfície, cabeçalho de 38 px. */
export function Island({ title, onReset, resetLabel, actions, children, className = '' }) {
  const { presentation, enabled } = useInheritanceScope();
  if (!enabled || presentation === 'paragraph') onReset = undefined;
  return <section className={`inspector-accordion is-open sd-island ${className}`.trim()}>
    {(title || onReset) && <header className="sd-island-head">
      <h3>{title}</h3>
      {actions && <div className="sd-island-actions">{actions}</div>}
      {onReset && <IconButton label={resetLabel || t('common.inheritProperty', [title.toLocaleLowerCase(getUILanguage())])} onClick={onReset}><ArrowResetRegular /></IconButton>}
    </header>}
    <div className="accordion-content">{children}</div>
  </section>;
}

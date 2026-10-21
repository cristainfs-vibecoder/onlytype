/* Origem: SuperDoc/prototypes/editor-de-estilos/src/Island.jsx; cópia local para o ONLYOFFICE. */
import { ArrowResetRegular } from '@fluentui/react-icons';
import { IconButton } from './shared/components/ui.jsx';

/** Ilha estática do inspetor do Quill: mesma superfície, cabeçalho de 38 px. */
export function Island({ title, onReset, children, className = '' }) {
  return <section className={`inspector-accordion is-open sd-island ${className}`.trim()}>
    <header className="sd-island-head">
      <h3>{title}</h3>
      {onReset && <IconButton label={'Herdar ' + title.toLocaleLowerCase('pt-BR')} onClick={onReset}><ArrowResetRegular /></IconButton>}
    </header>
    <div className="accordion-content">{children}</div>
  </section>;
}

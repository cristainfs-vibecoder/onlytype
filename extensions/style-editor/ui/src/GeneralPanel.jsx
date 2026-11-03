import { AppSelect, Button, NumericStepper } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { Island } from './Island.jsx';
import { baseChoices, styleTypes } from './general.js';

export function GeneralPanel({ snapshot, draft, error, onChange, creating = false, copying = false, disabled = false, onTypeChange, onNewStyle, onStyleChange }) {
  const base = snapshot.catalog.find(item => item.id === snapshot.base);
  const meta = { ...snapshot.general, ...draft.styleMeta };
  const next = meta.next && typeof meta.next === 'object' ? meta.next.self ? snapshot.id : meta.next.id : meta.next;
  const nextValue = !next || next === snapshot.id ? 'self' : 'id:' + next;
  const paragraphs = snapshot.catalog.filter(item => item.type === 'paragraph');
  const nextOptions = [{ value: 'self', label: 'Mesmo estilo' }, ...paragraphs.filter(item => item.id !== snapshot.id).map(item => ({ value: 'id:' + item.id, label: item.name }))];
  if (nextValue !== 'self' && !nextOptions.some(option => option.value === nextValue)) nextOptions.push({ value: nextValue, label: 'Estilo indisponível · vínculo preservado', disabled: true });
  const changeMeta = patch => onChange({ styleMeta: patch });
  const gallery = meta.forcedGallery || meta.qFormat === true;
  return <div className="sd-general-groups">
    <Island title="Identificação" className="sd-general-identification">
      <PropertyRow label="Nome" className="sd-style-field"><input className="sd-text-input" aria-label="Nome do estilo" aria-invalid={error ? true : undefined} aria-describedby={error ? 'style-name-error' : undefined} value={draft.name ?? snapshot.name} maxLength={128} disabled={disabled || !creating && !snapshot.canRename} onChange={event => onChange({ name: event.target.value })} /></PropertyRow>
      {error && <p id="style-name-error" className="sd-field-error" role="alert">{error}</p>}
      <PropertyRow label="Tipo"><AppSelect label="Tipo do estilo" value={draft.type || snapshot.type} options={styleTypes} onValueChange={onTypeChange} /></PropertyRow>
      <div className="sd-section-actions"><Button disabled={disabled} onClick={onNewStyle}>Novo estilo</Button></div>
      {snapshot.linked && <p className="sd-info">Este estilo faz parte de um par vinculado. As alterações de fonte e idioma também serão aplicadas ao estilo vinculado.</p>}
      {creating && <p className="sd-info">{copying ? 'Será criado outro estilo com as propriedades compatíveis do original. Os trechos atuais continuarão usando o original.' : 'Será criado um estilo vazio, sem copiar o estilo consultado.'}</p>}
    </Island>
    <Island title="Relacionamentos">
      <PropertyRow label="Baseado em"><AppSelect label="Baseado em" value={'base' in draft ? draft.base ?? '' : base?.name ?? ''} options={[{ value: '', label: 'Sem estilo base' }, ...baseChoices(snapshot)]} onValueChange={next => onChange({ base: next || null })} /></PropertyRow>
      {snapshot.type === 'paragraph' && <PropertyRow label="Próximo parágrafo"><AppSelect label="Próximo parágrafo" disabled={!meta.capabilities?.next} value={nextValue} options={nextOptions} onValueChange={value => changeMeta({ next: value === 'self' ? { self: true } : { id: value.slice(3) } })} /></PropertyRow>}
    </Island>
    <Island title="Galeria e organização" className="sd-general-gallery">
      <PropertyRow label="Mostrar na galeria"><input type="checkbox" aria-label="Mostrar na galeria" checked={Boolean(gallery)} disabled={meta.forcedGallery || !meta.capabilities?.gallery} onChange={event => changeMeta({ qFormat: event.target.checked })} /></PropertyRow>
      <PropertyRow label="Prioridade"><NumericStepper label="Prioridade na galeria" value={meta.uiPriority ?? undefined} inherited={meta.uiPriority == null} placeholder="—" emptyValue={0} min={-2147483648} max={2147483647} step={1} unit="" disabled={!meta.capabilities?.priority} onValueChange={uiPriority => changeMeta({ uiPriority })} onInherit={() => changeMeta({ uiPriority: null })} /></PropertyRow>
      <div className="sd-section-actions"><Button disabled={meta.forcedGallery || !meta.capabilities?.gallery || meta.qFormat == null} onClick={() => changeMeta({ qFormat: null })}>Usar padrão da galeria</Button><Button disabled={meta.uiPriority == null || !meta.capabilities?.priority} onClick={() => changeMeta({ uiPriority: null })}>Usar prioridade padrão</Button></div>
      {meta.forcedGallery && <p className="sd-info">O editor mantém este estilo na galeria.</p>}
    </Island>
  </div>;
}

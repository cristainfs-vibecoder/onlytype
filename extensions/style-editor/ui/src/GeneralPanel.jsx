import { AppSelect, Button, NumericStepper } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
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
    <Island title="Identificação" className="sd-general-panel">
      <PropertyRow label="Estilo" stacked className="sd-general-style-select"><div><AppSelect label="Estilo em edição" value={snapshot.name} disabled={disabled || creating} options={snapshot.catalog.map(item=>({value:item.name,label:item.name}))} onValueChange={onStyleChange} /><Button disabled={disabled} onClick={onNewStyle}>Novo estilo</Button></div></PropertyRow>
      <PropertyRow label="Nome" stacked className="sd-style-field">
        <input className="sd-text-input" aria-label="Nome do estilo" aria-invalid={error ? true : undefined} aria-describedby={error ? 'style-name-error' : undefined} value={draft.name ?? snapshot.name} maxLength={128} disabled={disabled || !creating && !snapshot.canRename} onChange={event => onChange({ name: event.target.value })} />
      </PropertyRow>
      {error && <p id="style-name-error" className="sd-field-error" role="alert">{error}</p>}
      <div className="sd-general-type-base">
        <PropertyRow label="Tipo" stacked className="sd-style-field"><AppSelect label="Tipo do estilo" value={snapshot.type} options={styleTypes} onValueChange={onTypeChange} /></PropertyRow>
        <PropertyRow label="Baseado em" stacked className="sd-style-field"><AppSelect label="Baseado em" disabled={snapshot.linked} value={'base' in draft ? draft.base ?? '' : base?.name ?? ''} options={[{ value: '', label: 'Sem estilo base' }, ...baseChoices(snapshot)]} onValueChange={next => onChange({ base: next || null })} /></PropertyRow>
      </div>
      {snapshot.type === 'paragraph' && <PropertyRow label="Próximo parágrafo" stacked className="sd-style-field"><AppSelect label="Próximo parágrafo" disabled={!meta.capabilities?.next} value={nextValue} options={nextOptions} onValueChange={value => changeMeta({ next: value === 'self' ? { self: true } : { id: value.slice(3) } })} /></PropertyRow>}
      {snapshot.linked && <p className="sd-info">Este estilo faz parte de um par vinculado. Crie outro estilo para editar suas propriedades de caractere ou sua base.</p>}
      {creating && <p className="sd-info">{copying ? 'Será criado outro estilo com as propriedades compatíveis do original. Os trechos atuais continuarão usando o original.' : 'Será criado um estilo vazio, sem copiar o estilo consultado.'}</p>}
    </Island>
    <Island title="Galeria e organização" className="sd-general-gallery">
      <div className="sd-general-gallery-row">
        <PropertyRow label="Galeria" stacked className="sd-style-field"><PropertyOptions label="Galeria e organização" source={{ kind: meta.qFormat == null ? 'document' : 'self' }} originLabel={'Galeria: ' + (meta.forcedGallery ? 'Mantida pelo editor' : meta.qFormat == null ? 'Padrão do documento' : 'Definida neste estilo') + '; Prioridade: ' + (meta.uiPriority == null ? 'Padrão do documento' : 'Definida neste estilo')} inheritDisabled={meta.forcedGallery || !meta.capabilities?.gallery} resetLabel="Usar padrão da galeria" onInherit={() => changeMeta({ qFormat: null })} menuChildren={<Menu.Item className="style-item-context-action" disabled={meta.uiPriority == null || !meta.capabilities?.priority} onClick={() => changeMeta({ uiPriority: null })}>Usar prioridade padrão</Menu.Item>}>
          <label className="sd-gallery-checkbox"><input type="checkbox" checked={Boolean(gallery)} disabled={meta.forcedGallery || !meta.capabilities?.gallery} onChange={event => changeMeta({ qFormat: event.target.checked })} />Mostrar na galeria</label>
        </PropertyOptions></PropertyRow>
        <PropertyRow label="Prioridade" stacked className="sd-style-field"><NumericStepper label="Prioridade na galeria" value={meta.uiPriority ?? undefined} inherited={meta.uiPriority == null} placeholder="—" emptyValue={0} min={-2147483648} max={2147483647} step={1} unit="" disabled={!meta.capabilities?.priority} onValueChange={uiPriority => changeMeta({ uiPriority })} onInherit={() => changeMeta({ uiPriority: null })} /></PropertyRow>
      </div>
      {meta.forcedGallery && <p className="sd-info">O editor mantém este estilo na galeria.</p>}
    </Island>
  </div>;
}
import { Menu } from '@base-ui/react/menu';

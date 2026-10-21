import { AppSelect } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { Island } from './Island.jsx';
import { baseChoices } from './general.js';

export function GeneralPanel({ snapshot, draft, error, onChange }) {
  const base = snapshot.catalog.find(item => item.id === snapshot.base);
  return <Island title="Estilo" className="sd-general-panel">
    <PropertyRow label="Nome do estilo" stacked className="sd-style-field">
      <input className="sd-text-input" aria-label="Nome do estilo" aria-invalid={error ? true : undefined} aria-describedby={error ? 'style-name-error' : undefined} value={draft.name ?? snapshot.name} maxLength={128} disabled={!snapshot.canRename} onChange={event => onChange({ name: event.target.value })} />
    </PropertyRow>
    {error && <p id="style-name-error" className="sd-field-error" role="alert">{error}</p>}
    <PropertyRow label="Baseado em" stacked className="sd-style-field">
      <AppSelect label="Baseado em" value={draft.base ?? base?.name ?? ''} options={[...(!base ? [{ value: '', label: 'Sem estilo base', disabled: true }] : []), ...baseChoices(snapshot)]} onValueChange={next => onChange({ base: next })} />
    </PropertyRow>
    <p className="sd-info">As alterações atualizam os trechos que usam este estilo.</p>
  </Island>;
}

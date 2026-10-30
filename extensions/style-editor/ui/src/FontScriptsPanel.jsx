import { useMemo } from 'react';
import { Island } from './Island.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { CatalogPicker } from './shared/components/CatalogPicker.jsx';

const slots = [['Ascii', 'Latina básica', 'Ascii'], ['HAnsi', 'Latina estendida', 'HAnsi']];

export function FontScriptsPanel({ state, fonts, onChange }) {
  const families = useMemo(() => [...new Set([...fonts, ...slots.map(([slot]) => state?.values['RFonts.' + slot]?.name).filter(Boolean)])].sort((a, b) => a.localeCompare(b)), [fonts, state]);
  if (!state) return <p className="sd-info">As propriedades por escrita não estão disponíveis nesta versão.</p>;
  const update = (path, value) => onChange({ textNative: { [path]: value } });
  const field = (path, label, children) => <PropertyOptions label={label} source={state.sources[path]} inheritedSource={state.inheritedSources[path]} onInherit={() => update(path, null)} resetLabel="Usar valor herdado">{children}</PropertyOptions>;
  return <div className="sd-script-editor">
    <Island title="Fontes por escrita"><div className="sd-script-fonts">
      {slots.map(([slot, label, themeSlot]) => {
        const path = 'RFonts.' + slot, current = state.values[path];
        const options = [
          ...['major', 'minor'].map(group => ({ value: 'theme:' + group + themeSlot, label: (group === 'major' ? 'Cabeçalhos' : 'Corpo') + ' · ' + (state.themeFonts[group + themeSlot] || 'Tema do documento') })),
          ...families.map(name => ({ value: 'font:' + name, label: name })),
        ];
        return <PropertyRow label={label} stacked key={slot}>{field(path, label, <CatalogPicker label={'Fonte ' + label.toLocaleLowerCase('pt-BR')} options={options}
          value={current?.theme ? 'theme:' + current.theme : current?.name ? 'font:' + current.name : null}
          onValueChange={next => update(path, next.startsWith('theme:') ? { theme: next.slice(6) } : { name: next.slice(5) })} />)}</PropertyRow>;
      })}
    </div></Island>
  </div>;
}

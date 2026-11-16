import { useMemo } from 'react';
import { Island } from './Island.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { AppSelect, NumericStepper, Toggle } from './shared/components/ui.jsx';
import { PropertyContext } from './shared/components/PropertyContext.jsx';
import { FontPicker } from './shared/components/FontPicker.jsx';

const slots = [['Ascii', 'Latina básica', 'Ascii'], ['HAnsi', 'Latina estendida', 'HAnsi'], ['EastAsia', 'Asiática', 'EastAsia'], ['CS', 'Complexa', 'Bidi']];

export function FontScriptsPanel({ state, fonts, onChange }) {
  const families = useMemo(() => [...new Set([...fonts, ...slots.map(([slot]) => state?.values['RFonts.' + slot]?.name).filter(Boolean)])].sort((a, b) => a.localeCompare(b)), [fonts, state]);
  if (!state) return <p className="sd-info">As propriedades por escrita não estão disponíveis nesta versão.</p>;
  const update = (path, value) => onChange({ textNative: { [path]: value } });
  const field = (path, label, children) => <PropertyContext allowParagraph label={label} source={state.sources[path]} inheritedSource={state.inheritedSources[path]} onInherit={() => update(path, null)}><PropertyOptions label={label} source={state.sources[path]} inheritedSource={state.inheritedSources[path]} onInherit={() => update(path, null)} resetLabel="Usar valor herdado">{children}</PropertyOptions></PropertyContext>;
  return <div className="sd-script-editor">
    <Island title="Fontes por escrita"><div className="sd-script-fonts">
      {slots.map(([slot, label, themeSlot]) => {
        const path = 'RFonts.' + slot, current = state.values[path];
        const options = [
          ...['major', 'minor'].map(group => ({ value: 'theme:' + group + themeSlot, nonFont: true, label: (group === 'major' ? 'Cabeçalhos' : 'Corpo') + ' · ' + (state.themeFonts[group + themeSlot] || 'Tema do documento') })),
          ...families.map(name => ({ value: 'font:' + name, label: name })),
        ];
        return <PropertyRow label={label} stacked key={slot}>{field(path, label, <FontPicker label={'Fonte ' + label.toLocaleLowerCase('pt-BR')} options={options}
          value={current?.theme ? 'theme:' + current.theme : current?.name ? 'font:' + current.name : null}
          onValueChange={next => update(path, next.startsWith('theme:') ? { theme: next.slice(6) } : { name: next.slice(5) })} />)}</PropertyRow>;
      })}
    </div></Island>
    <Island title="Escrita complexa"><div className="sd-script-complex">
      <PropertyRow label="Tamanho" stacked>{field('FontSizeCS', 'Tamanho complexo', <NumericStepper label="Tamanho complexo" value={state.values.FontSizeCS} unit="pt" min={.5} max={1638} step={.5} onValueChange={next => update('FontSizeCS', next)} />)}</PropertyRow>
      {[['BoldCS', 'Negrito complexo'], ['ItalicCS', 'Itálico complexo']].map(([path, label]) => <PropertyRow key={path} label={label} stacked>{field(path, label, <Toggle label="" labelText={label} value={Boolean(state.values[path])} onValueChange={next => update(path, next)} />)}</PropertyRow>)}
    </div></Island>
    <Island title="Preferência de escrita">
      <PropertyRow label="Escrita preferida">{field('RFonts.Hint', 'Escrita preferida', <AppSelect label="Escrita preferida" value={state.values['RFonts.Hint'] ?? 0} options={[{value:0,label:'Automática'}, {value:1,label:'Complexa'}, {value:2,label:'Asiática'}]} onValueChange={next => update('RFonts.Hint', next)} />)}</PropertyRow>
      {[["CS", "Usar escrita complexa"], ["RTL", "Da direita para a esquerda"]].map(([path, label]) => <div key={path}>{field(path, label, <Toggle label={label} value={Boolean(state.values[path])} onValueChange={next => update(path, next)} />)}</div>)}
    </Island>
  </div>;
}

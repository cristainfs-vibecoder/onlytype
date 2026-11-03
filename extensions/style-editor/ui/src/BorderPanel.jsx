import { InheritanceProperty } from './shared/components/InheritanceContext.jsx';
import { useLayoutEffect, useRef, useState } from 'react';
import { Island } from './Island.jsx';
import { ShadingPanel } from './ShadingPanel.jsx';
import { AppSelect, Button, Toggle } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { borderSides } from './border-state.js';
import { mmToPoints } from './paragraph-properties.js';

function BorderGlyph({ name, large = false }) {
  return <span aria-hidden="true" className={'sd-border-glyph' + (large ? ' is-large' : '')} style={{ maskImage: 'url(/sdkjs-plugins/local-style-editor/border-glyphs/' + name + '.svg)' }} />;
}

export function BorderPanel({ state, themeColors, onChange, section: controlledSection, onSectionChange, hideTabs = false, page = 'all', side: controlledSide, onSideChange }) {
  const progressive = !hideTabs && controlledSection === undefined;
  const section = controlledSection ?? 'borders';
  const [expanded, setExpanded] = useState(false);
  const advanced = useRef(null), disclosure = useRef(null), borders = useRef(null);
  const previousExpanded = useRef(false);
  useLayoutEffect(() => {
    if (expanded) advanced.current?.scrollIntoView({ block: 'nearest' });
    else if (previousExpanded.current) {
      borders.current?.scrollIntoView({ block: 'start' });
      disclosure.current?.focus({ preventScroll: true });
    }
    previousExpanded.current = expanded;
  }, [expanded]);
  const [localSide, setLocalSide] = useState('Bottom');
  const side = controlledSide ?? localSide;
  const setSide = onSideChange || setLocalSide;
  if (!state) return <p className="sd-info">As bordas nativas não estão disponíveis.</p>;
  const current = state.values['Brd.' + side], active = value => value?.type === 'single';
  const change = delta => onChange({ borderChanges: { [side]: delta } });
  if (page === 'color') return <Island title={'Borda do parágrafo · ' + borderSides.find(([key]) => key === side)[1]}><PropertyRow label="Cor da borda"><NativeColorPicker label="Cor da borda" allowAutomatic value={current?.paint || { kind: 'auto', hex: '#000000' }} themeColors={themeColors} onChange={paint => change({ paint })} /></PropertyRow></Island>;
  return <div className={'sd-border-editor' + (progressive ? ' sd-border-progressive' : '')}>
    <div role="group" id="border-subpanel" aria-label={hideTabs ? section === 'background' ? 'Fundo do nível' : 'Bordas do nível' : 'Bordas e fundo'}>{section === 'background' ? <ShadingPanel state={state} themeColors={themeColors} onChange={onChange} /> : <div className="sd-border-columns" ref={borders}>
      <Island title="Lados" className="sd-border-chooser">{borderSides.map(([key, label]) => <Toggle key={key} label={label} value={active(state.values['Brd.' + key])} onValueChange={value => { setSide(key); onChange({ borderChanges: { [key]: { type: value ? 'single' : 'none' } } }); }} />)}
        <div className="sd-border-presets"><Button onClick={() => onChange({ borderChanges: Object.fromEntries(borderSides.map(([key]) => [key, { type: 'none' }])) })}><BorderGlyph name="None" />Sem bordas</Button><Button onClick={() => onChange({ borderChanges: Object.fromEntries(['Top', 'Bottom', 'Left', 'Right'].map(key => [key, { type: 'single' }])) })}><BorderGlyph name="Outside" />Externas</Button></div>
      </Island>
      <div className="sd-border-details"><InheritanceProperty label={'Borda ' + borderSides.find(([key]) => key === side)[1].toLocaleLowerCase('pt-BR')} scopeLabel={'Borda ' + borderSides.find(([key]) => key === side)[1].toLocaleLowerCase('pt-BR')} source={state.sources['Brd.' + side]} inheritedSource={state.inheritedSources['Brd.' + side]} onInherit={() => change(null)}><Island title="Detalhes da borda" className="sd-border-property"><PropertyRow label="Lado em edição"><PropertyOptions label={'Borda ' + borderSides.find(([key]) => key === side)[1].toLocaleLowerCase('pt-BR')} source={state.sources['Brd.' + side]} onInherit={() => change(null)} resetLabel="Usar borda herdada"><AppSelect inheritance={false} label="Lado em edição" value={side} options={borderSides.map(([value, label]) => ({ value, label: label === 'Entre parágrafos' ? label : 'Borda ' + label.toLocaleLowerCase('pt-BR') }))} onValueChange={setSide} /></PropertyOptions></PropertyRow>
        <PropertyRow label="Traço"><AppSelect label="Traço da borda" value={current?.type || 'none'} options={[{value:'none',label:'Nenhum'},{value:'single',label:'Contínuo'},...(current?.type==='imported'?[{value:'imported',label:'Importado',disabled:true}]:[])]} onValueChange={type => change({type})} /></PropertyRow>
        {current?.type === 'imported' && <p className="sd-info">Traço importado preservado.</p>}
        <NumberField label="Espessura" value={mmToPoints(current?.size ?? .5 * 25.4 / 72)} min={.25} max={6} step={.25} onValueChange={size => change({ size })} />
        <NumberField label="Distância" value={mmToPoints(current?.space ?? 0)} min={0} max={31} step={.5} onValueChange={space => change({ space })} />
        {page !== 'borders' && <PropertyRow label="Cor"><NativeColorPicker label="Cor da borda" allowAutomatic value={current?.paint || { kind: 'auto', hex: '#000000' }} themeColors={themeColors} onChange={paint => change({ paint })} /></PropertyRow>}
      </Island></InheritanceProperty>{page !== 'borders' && !(progressive && expanded) && <Island title="Fundo" className="sd-border-summary"><PropertyRow label="Cor base"><NativeColorPicker label="Cor base do parágrafo" value={state.values.Shd?.base} none={!state.values.Shd || state.values.Shd.none} onNone={() => onChange({ paragraphShading: { none: true } })} themeColors={themeColors} onChange={base => onChange({ paragraphShading: { base } })} /></PropertyRow><Button ref={disclosure} variant="ghost" aria-expanded={progressive ? expanded : undefined} aria-controls={progressive ? 'paragraph-background-options' : undefined} onClick={() => progressive ? setExpanded(true) : onSectionChange?.('background')}>Opções de fundo</Button></Island>}</div>
    </div>}
    {page !== 'borders' && progressive && expanded && <section id="paragraph-background-options" ref={advanced} className="sd-background-options" aria-label="Opções de fundo">
      <Button variant="ghost" aria-expanded="true" aria-controls="paragraph-background-options" onClick={() => setExpanded(false)}>Recolher opções de fundo</Button>
      <ShadingPanel state={state} themeColors={themeColors} onChange={onChange} showOrigin={false} />
    </section>}</div>
  </div>;
}

import { InheritanceProperty } from './shared/components/InheritanceContext.jsx';
import { useState } from 'react';
import { Island } from './Island.jsx';
import { ShadingPanel } from './ShadingPanel.jsx';
import { AppSelect, Button, IconButton } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { borderSides } from './border-state.js';
import { mmToPoints } from './paragraph-properties.js';

function BorderGlyph({ name, large = false }) {
  return <span aria-hidden="true" className={'sd-border-glyph' + (large ? ' is-large' : '')} style={{ maskImage: 'url(/sdkjs-plugins/local-style-editor/border-glyphs/' + name + '.svg)' }} />;
}

export function BorderPanel({ state, themeColors, onChange, section: controlledSection, onSectionChange, hideTabs = false }) {
  const [localSection, setLocalSection] = useState('borders');
  const section = controlledSection ?? localSection;
  const setSection = next => { if (controlledSection === undefined) setLocalSection(next); onSectionChange?.(next); };
  const [side, setSide] = useState('Bottom');
  if (!state) return <p className="sd-info">As bordas nativas não estão disponíveis.</p>;
  const current = state.values['Brd.' + side], active = value => value?.type === 'single';
  const change = delta => onChange({ borderChanges: { [side]: delta } });
  const tabs = [['borders', 'Bordas'], ['background', 'Fundo']];
  return <div className="sd-border-editor">{!hideTabs && <div className="sd-font-tabs" role="tablist" aria-label="Bordas e fundo" onKeyDown={event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); const index = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : section === 'borders' ? 1 : 0;
    setSection(tabs[index][0]); event.currentTarget.querySelectorAll('[role=tab]')[index].focus();
  }}>{tabs.map(([key, label]) => <button key={key} type="button" role="tab" id={'border-tab-' + key} aria-controls="border-subpanel" aria-selected={section === key} tabIndex={section === key ? 0 : -1} onClick={() => setSection(key)}>{label}</button>)}</div>}
    <div role={hideTabs ? 'group' : 'tabpanel'} id="border-subpanel" aria-label={hideTabs ? section === 'background' ? 'Fundo do nível' : 'Bordas do nível' : undefined} aria-labelledby={hideTabs ? undefined : 'border-tab-' + section}>{section === 'background' ? <ShadingPanel state={state} themeColors={themeColors} onChange={onChange} /> : <div className="sd-border-columns">
      <Island title="Lados" className="sd-border-chooser"><div className="sd-border-sides">{borderSides.map(([key, label]) => <div key={key} className={'sd-border-side side-' + key}><span>{label}</span><button type="button" aria-label={'Borda ' + label.toLocaleLowerCase('pt-BR')} aria-pressed={active(state.values['Brd.' + key])} title={active(state.values['Brd.' + key]) ? 'Selecionar e retirar esta borda' : 'Selecionar e ativar esta borda'} onClick={() => { setSide(key); onChange({ borderChanges: { [key]: { type: active(state.values['Brd.' + key]) ? 'none' : 'single' } } }); }}><BorderGlyph name={key} large />{active(state.values['Brd.' + key]) && <span className="sd-border-check" aria-hidden="true">✓</span>}</button></div>)}</div>
        <div className="sd-border-presets"><Button onClick={() => onChange({ borderChanges: Object.fromEntries(borderSides.map(([key]) => [key, { type: 'none' }])) })}><BorderGlyph name="None" />Sem bordas</Button><Button onClick={() => onChange({ borderChanges: Object.fromEntries(['Top', 'Bottom', 'Left', 'Right'].map(key => [key, { type: 'single' }])) })}><BorderGlyph name="Outside" />Externas</Button></div>
      </Island>
      <div className="sd-border-details"><InheritanceProperty label={'Borda ' + borderSides.find(([key]) => key === side)[1].toLocaleLowerCase('pt-BR')} scopeLabel={'Borda ' + borderSides.find(([key]) => key === side)[1].toLocaleLowerCase('pt-BR')} source={state.sources['Brd.' + side]} inheritedSource={state.inheritedSources['Brd.' + side]} onInherit={() => change(null)}><Island title="" className="sd-border-property"><PropertyOptions label={'Borda ' + borderSides.find(([key]) => key === side)[1].toLocaleLowerCase('pt-BR')} source={state.sources['Brd.' + side]} onInherit={() => change(null)} resetLabel="Usar borda herdada"><AppSelect inheritance={false} label="Lado em edição" value={side} options={borderSides.map(([value, label]) => ({ value, label: label === 'Entre parágrafos' ? label : 'Borda ' + label.toLocaleLowerCase('pt-BR') }))} onValueChange={setSide} /></PropertyOptions>
        <PropertyRow label="Traço"><div className="sd-border-strokes" role="group" aria-label="Traço da borda"><IconButton label="Nenhum" aria-pressed={!current || current.type === 'none'} onClick={() => change({ type: 'none' })}><BorderGlyph name="StrokeNone" /></IconButton><IconButton label="Contínuo" aria-pressed={current?.type === 'single'} onClick={() => change({ type: 'single' })}><BorderGlyph name="StrokeSingle" /></IconButton></div></PropertyRow>
        {current?.type === 'imported' && <p className="sd-info">Traço importado preservado.</p>}
        <NumberField label="Espessura" value={mmToPoints(current?.size ?? .5 * 25.4 / 72)} min={.25} max={6} step={.25} onValueChange={size => change({ size })} />
        <NumberField label="Distância" value={mmToPoints(current?.space ?? 0)} min={0} max={31} step={.5} onValueChange={space => change({ space })} />
        <PropertyRow label="Cor"><NativeColorPicker label="Cor da borda" allowAutomatic value={current?.paint || { kind: 'auto', hex: '#000000' }} themeColors={themeColors} onChange={paint => change({ paint })} /></PropertyRow>
      </Island></InheritanceProperty><Island title="Fundo" className="sd-border-summary"><PropertyRow label="Cor base"><NativeColorPicker label="Cor base do parágrafo" value={state.values.Shd?.base} none={!state.values.Shd || state.values.Shd.none} onNone={() => onChange({ paragraphShading: { none: true } })} themeColors={themeColors} onChange={base => onChange({ paragraphShading: { base } })} /></PropertyRow><Button variant="ghost" onClick={() => setSection('background')}>Opções de fundo</Button></Island></div>
    </div>}</div>
  </div>;
}

import { TextBoldRegular, TextItalicRegular, TextUnderlineRegular } from '@fluentui/react-icons';
import { IconButton, Button, NumericStepper } from './shared/components/ui.jsx';
import { InheritanceScope } from './shared/components/InheritanceContext.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { FontPicker } from './shared/components/FontPicker.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { OriginTooltip } from './shared/components/OriginTooltip.jsx';
import { Island } from './Island.jsx';
import { markerPatch, markerValues, markerSources, inheritMarkerFormatting } from './numbering-draft-state.js';

export function MarkerFontBasic({ state, fonts, themeColors, onChange, advanced, onAdvancedChange }) {
  const values = markerValues(state.values), sources = markerSources(state.sources);
  const families = [...new Set([...fonts, ...(values.fontFamily ? [values.fontFamily] : [])])].sort((a, b) => a.localeCompare(b)).map(name => ({ value: name, label: name }));
  const inheritedSources = markerSources(state.inheritedSources);
  const inheritanceFor = (key, label) => ({ label, source: sources[key], inheritedSource: inheritedSources[key], inheritedValue: key === 'fontSize' ? state.inherited?.FontSize : undefined, onInherit: () => onChange(markerPatch({ [key]: null })) });
  const effects = [['bold', 'Negrito', TextBoldRegular], ['italic', 'Itálico', TextItalicRegular], ['underline', 'Sublinhado', TextUnderlineRegular]];
  const ownFormat = effects.some(([key]) => sources[key]?.kind === 'self');
  const actions = effects.map(([key, label]) => ({
    name: label, label, source: sources[key],
    state: sources[key]?.kind === 'self' ? String(Boolean(values[key])) : 'inherit',
    choices: [{value:'inherit',label:'Do texto'},{value:'false',label:'Desligado'},{value:'true',label:'Ligado'}],
    onStateChange: next => onChange(markerPatch({[key]:next === 'inherit' ? null : next === 'true'})),
  }));
  return <InheritanceScope presentation="marker"><Island title="Fonte do marcador" className="sd-marker-basic">
    <div className="sd-marker-family-row">
      <PropertyRow label="Família" stacked><FontPicker inheritance={inheritanceFor('fontFamily', 'Família do marcador')} label="Família do marcador" value={values.fontFamily || ''} options={families} onValueChange={next => onChange(markerPatch({ fontFamily: next }))} /></PropertyRow>
      <PropertyRow label="Tamanho" stacked><NumericStepper inheritance={inheritanceFor('fontSize', 'Tamanho do marcador')} label="Tamanho do marcador" value={state.values.FontSize} unit="pt" min={.5} max={1638} step={.5} onValueChange={next => onChange(markerPatch({ fontSize: next * 2 }))} /></PropertyRow>
    </div>
    <div className="sd-marker-format-row">
      <div className="sd-marker-effects">
        <PropertyOptions group label="Formato" originLabel={ownFormat ? 'Valores próprios' : 'Do texto'} actions={actions}><span>Formato</span></PropertyOptions>
        <div className="sd-marker-format-buttons" role="group" aria-label="Formato do marcador">{effects.map(([key, label, Icon]) => <OriginTooltip key={key} label={label} value={values[key] ? 'Ativado' : 'Desativado'} source={sources[key]}><IconButton label={label + ' do marcador'} title={undefined} aria-pressed={Boolean(values[key])} onClick={() => onChange(markerPatch({ [key]: !values[key] }))}><Icon aria-hidden="true" /></IconButton></OriginTooltip>)}</div>
        <span className="sd-marker-format-origin">{ownFormat ? 'Valores próprios' : 'Do texto'}</span>
      </div>
      <PropertyRow label="Cor" stacked className="sd-marker-color"><NativeColorPicker inheritance={{ label: 'Cor do marcador', source: state.sources.Color, inheritedSource: state.inheritedSources.Color, onInherit: () => onChange({ textPaint: null }) }} allowAutomatic label="Cor do marcador" value={state.values.Color} themeColors={themeColors} onChange={textPaint => onChange({ textPaint })} /></PropertyRow>
    </div>
    <div className="sd-marker-actions"><Button className="sd-marker-follow-text" onClick={() => onChange(inheritMarkerFormatting(state.own.FontFeatures))}>Acompanhar o texto em tudo</Button>
  <Button className="sd-marker-advanced-trigger" aria-expanded={advanced} aria-controls={advanced ? 'marker-font-advanced' : undefined} onClick={() => onAdvancedChange(!advanced)}>Fonte</Button></div></Island></InheritanceScope>;
}

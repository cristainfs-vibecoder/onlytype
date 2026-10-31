import { TextBoldRegular, TextItalicRegular, TextUnderlineRegular, TextSuperscriptRegular, TextSubscriptRegular } from '@fluentui/react-icons';
import { AppSelect, NumericStepper, IconButton } from './shared/components/ui.jsx';
import { CatalogPicker } from './shared/components/CatalogPicker.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { ShadingPicker } from './shared/components/ShadingPicker.jsx';
import { Island } from './Island.jsx';

export function MarkerFontControls({ state, values, fonts, highlights, themeColors, onChange }) {
  const families = [...new Set([...fonts, ...(values.fontFamily ? [values.fontFamily] : [])])].sort((a,b) => a.localeCompare(b)).map(name => ({value:name,label:name}));
  const toggle = (key, label, Icon) => <IconButton label={label} aria-pressed={Boolean(values[key])} onClick={() => onChange({[key]:!values[key]})}><Icon aria-hidden="true" /></IconButton>;
  const position = (value, label, Icon) => <IconButton label={label} aria-pressed={values.vertAlign === value} onClick={() => onChange({vertAlign:values.vertAlign === value ? 'baseline' : value})}><Icon aria-hidden="true" /></IconButton>;
  const glyph = (family,index) => <span aria-hidden="true" className="sd-font-glyph" style={{maskImage:'url(/sdkjs-plugins/local-style-editor/font-glyphs/'+family+'-'+index+'.svg)'}} />;
  const strike = values.doubleStrike ? 'double' : values.strike ? 'single' : 'none';
  const caseMode = values.caps ? 'caps' : values.smallCaps ? 'smallCaps' : 'normal';
  return <div className="sd-marker-font-controls">
    <Island className="sd-marker-font-family">
      <div className="sd-marker-font-family-fields">
        <PropertyRow label="Família" stacked><CatalogPicker label="Família do marcador" value={values.fontFamily || ''} options={families} onValueChange={fontFamily => onChange({fontFamily})} /></PropertyRow>
        <PropertyRow label="Tamanho" stacked><NumericStepper label="Tamanho do marcador" value={state.values.FontSize} unit="pt" min={.5} max={1638} step={.5} onValueChange={next => onChange({fontSize:next*2})} /></PropertyRow>
      </div>
      <div className="sd-marker-font-effects">
        <PropertyRow label="Formato" stacked><div className="sd-marker-font-buttons" role="group" aria-label="Formato do marcador">{toggle('bold','Negrito',TextBoldRegular)}{toggle('italic','Itálico',TextItalicRegular)}{toggle('underline','Sublinhado',TextUnderlineRegular)}</div></PropertyRow>
        <PropertyRow label="Posição" stacked><div className="sd-marker-font-buttons" role="group" aria-label="Posição do marcador">{position('superscript','Sobrescrito',TextSuperscriptRegular)}{position('subscript','Subscrito',TextSubscriptRegular)}</div></PropertyRow>
        <PropertyRow label="Tachado" stacked><div className="sd-marker-font-buttons" role="group" aria-label="Tachado do marcador">{[['none','Sem tachado'],['single','Tachado simples'],['double','Tachado duplo importado']].map(([mode,label],index) => <IconButton key={mode} label={label} disabled={mode==='double'} aria-pressed={strike===mode} onClick={() => onChange({strike:mode==='single', ...(values.doubleStrike ? {doubleStrike:false} : {})})}>{glyph('strike',index)}</IconButton>)}</div></PropertyRow>
        <PropertyRow label="Caixa" stacked><div className="sd-marker-font-buttons" role="group" aria-label="Caixa do marcador">{[['normal','Caixa normal'],['caps','Maiúsculas'],['smallCaps','Versaletes']].map(([mode,label],index) => <IconButton key={mode} label={label} aria-pressed={caseMode===mode} onClick={() => onChange({caps:mode==='caps',smallCaps:mode==='smallCaps'})}>{glyph('case',index)}</IconButton>)}</div></PropertyRow>
      </div>
    </Island>
    <Island className="sd-marker-font-colors"><div className="sd-marker-font-color-fields">
      <PropertyRow label="Cor" stacked><NativeColorPicker allowAutomatic label="Cor do marcador" value={state.values.Color} themeColors={themeColors} onChange={textPaint => onChange({textPaint})} /></PropertyRow>
      <PropertyRow label="Realce" stacked><AppSelect label="Realce" value={values.highlight || 'none'} options={highlights} onValueChange={highlight => onChange({highlight})} /></PropertyRow>
      <PropertyRow label="Fundo do marcador" stacked><ShadingPicker label="Fundo do marcador" state={state} themeColors={themeColors} onChange={onChange} /></PropertyRow>
    </div></Island>
    <Island className="sd-marker-font-spacing"><div className="sd-marker-font-measures">
      <PropertyRow label="Espaçamento"><NumericStepper label="Espaçamento" value={values.tracking/20} unit="pt" min={-20} max={100} step={.5} onValueChange={next => onChange({tracking:next*20})} /></PropertyRow>
      <PropertyRow label="Deslocamento"><NumericStepper label="Deslocamento" value={values.position/2} unit="pt" min={-100} max={100} step={.5} onValueChange={next => onChange({position:next*2})} /></PropertyRow>
    </div></Island>
  </div>;
}

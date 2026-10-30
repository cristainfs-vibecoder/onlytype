import { useState } from 'react';
import { Island } from './Island.jsx';
import { AppSelect, Button } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { LanguageField } from './LanguagePanel.jsx';
import { shadingDensities } from './paint-state.js';

export function MarkerFormatting({ state, values, highlights, themeColors, onChange }) {
  const [page, setPage] = useState(0);
  const native = patch => onChange({ textNative: patch });
  const origin = (paths, reset, label) => ({ label, source: paths.some(path => state.own[path] !== undefined) ? { kind:'self' } : { kind:'paragraph' }, onInherit: reset });
  const select = (label, value, choices, paths, onValueChange, reset) => <PropertyRow label={label.replace(' do marcador','')}><AppSelect label={label} value={value} options={choices.map(([value,label])=>({value,label}))} inheritance={origin(paths,reset,label)} onValueChange={onValueChange} /></PropertyRow>;
  const shading = state.values.Shd, shadingOrigin = origin(['Shd'], () => onChange({ textShading:null }), 'Fundo do marcador');
  const strike = values.doubleStrike ? 'double' : values.strike ? 'single' : 'none';
  const caseMode = values.caps ? 'caps' : values.smallCaps ? 'smallCaps' : 'normal';
  return <div className="sd-marker-formatting">
    <Island title="Formatação do marcador" className="sd-concept-rows sd-marker-formatting-card">
      {page === 0 ? <>
        {select('Tachado do marcador',strike,[['none','Sem tachado'],['single','Simples'],...(strike==='double'?[['double','Duplo · importado']]:[])],['Strikeout','DStrikeout'],next=>native({Strikeout:next==='single',DStrikeout:next==='double'}),()=>native({Strikeout:null,DStrikeout:null}))}
        {select('Caixa do marcador',caseMode,[['normal','Normal'],['caps','Maiúsculas'],['smallCaps','Versaletes']],['Caps','SmallCaps'],next=>native({Caps:next==='caps',SmallCaps:next==='smallCaps'}),()=>native({Caps:null,SmallCaps:null}))}
        {select('Posição do marcador',values.vertAlign,[['baseline','Normal'],['superscript','Sobrescrito'],['subscript','Subscrito']],['VertAlign'],next=>onChange({vertAlign:next}),()=>native({VertAlign:null}))}
        <PropertyRow label="Realce"><AppSelect label="Realce" value={values.highlight} options={highlights} inheritance={origin(['HighLight'],()=>onChange({highlight:null}),'Realce')} onValueChange={highlight=>onChange({highlight})} /></PropertyRow>
        <PropertyRow label="Fundo do marcador"><NativeColorPicker label="Fundo do marcador" value={shading?.base} none={!shading || shading.none} onNone={()=>onChange({textShading:{none:true}})} inheritance={shadingOrigin} themeColors={themeColors} onChange={base=>onChange({textShading:{base}})} /></PropertyRow>
        <PropertyRow label="Cor da trama"><NativeColorPicker label="Cor da trama" value={shading?.foreground} allowAutomatic inheritance={shadingOrigin} themeColors={themeColors} onChange={foreground=>onChange({textShading:{foreground}})} /></PropertyRow>
      </> : <>
        <PropertyRow label="Densidade da trama"><AppSelect label="Densidade da trama" value={shading?.none ? 'none' : shading?.density ?? 'imported'} inheritance={shadingOrigin} options={[{value:'none',label:'Sem fundo'},...shadingDensities.map(value=>({value,label:value+'%'}))]} preservedValueLabel="Trama importada" onValueChange={density=>onChange({textShading:density==='none'?{none:true}:{density}})} /></PropertyRow>
        <LanguageField state={state} catalog={typeof window==='undefined'?{}:window.parent.Asc.g_oLcidIdToNameMap} path="Lang.Val" label="Idioma" stacked={false} onChange={onChange} />
      </>}
    </Island>
    <div className="sd-concept-pagination"><Button disabled={!page} onClick={()=>setPage(0)}>Anterior</Button><span aria-live="polite">{page+1} de 2</span><Button disabled={page===1} onClick={()=>setPage(1)}>Próxima</Button></div>
  </div>;
}

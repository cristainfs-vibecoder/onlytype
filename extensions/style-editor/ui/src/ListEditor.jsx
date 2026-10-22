/* Origem visual: SuperDoc/prototypes/editor-de-estilos/src/ListEditor.jsx. */
import { useEffect, useMemo, useState } from 'react';
import { Tabs } from '@base-ui/react';
import { AppSelect, Toggle } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { ColorPicker } from './shared/components/ColorPicker.jsx';
import { Island } from './Island.jsx';
const formats = [['decimal', '1, 2, 3'], ['decimalZero', '01, 02, 03'], ['lowerLetter', 'a, b, c'], ['upperLetter', 'A, B, C'], ['lowerRoman', 'i, ii, iii'], ['upperRoman', 'I, II, III'], ['bullet', 'Marcador'], ['none', 'Sem marcador']];
const options = pairs => pairs.map(([value, label]) => ({ value, label }));
export function ListEditor({ creation, header, name, levels, initialLevel, family, fonts = [], bindings = [], counter, onChange, disabled = false }) {
  const [level, setLevel] = useState(initialLevel);
  const [section, setSection] = useState('numbering');
  useEffect(() => setLevel(initialLevel), [initialLevel]);
  const current = levels?.[level];
  const fontOptions = useMemo(() => [{ value: 'inherit', label: 'Igual ao texto' }, ...[...new Set([...fonts, ...(current?.markerFont && current.markerFont !== 'inherit' ? [current.markerFont] : [])])].sort((a,b) => a.localeCompare(b)).map(value => ({value,label:value}))], [fonts, current?.markerFont]);
  const change = (key, value) => onChange(levels.map((item, i) => i === level ? { ...item, [key]: value } : item));
  const choose = (label, key, choices, disabled = false) => <PropertyRow label={label}><AppSelect label={label} className="sd-wide" value={current[key]} disabled={disabled} options={options(choices)} onValueChange={value => change(key, value)} /></PropertyRow>;
  const markerAt = current ? current.listLeft - current.listHanging : 0;
  const marker = (index, offset = 0) => levels[index].listFormat === 'none' ? '' : levels[index].listText.replace(/%([1-9])/g, (_, n) => levels[Number(n)-1] ? counter(Number(levels[Number(n)-1].listStart) + (Number(n)-1 === index ? offset : 0), levels[Number(n)-1].listFormat) : '%' + n);
  const triState = (label, key) => <PropertyRow label={label}><AppSelect label={label} className="sd-wide" value={current[key] == null ? 'inherit' : current[key] ? 'on' : 'off'} options={options([['inherit','Igual ao texto'],['on','Sim'],['off','Não']])} onValueChange={value => change(key,value==='inherit'?null:value==='on')} /></PropertyRow>;
  const changeFormat = value => onChange(levels.map((item,i) => i !== level ? item : {...item, listFormat:value, listText: value==='bullet'?'•':value==='none'?'': ['bullet','none'].includes(item.listFormat)?'%'+(level+1)+'.':item.listText}));
  const controls = current ? <div className="sd-numbering-controls">
    {header}
    <Island title={'Nível ' + (level + 1)} className="sd-level-editor">
      <Tabs.Root className="numbering-level-tabs" value={section} onValueChange={setSection}>
        <Tabs.List className="numbering-level-tab-list typography-tab-list" aria-label="Propriedades do nível">
          <Tabs.Tab className="typography-tab" value="numbering">Numeração</Tabs.Tab>
          <Tabs.Tab className="typography-tab" value="after">Posição</Tabs.Tab>
          <Tabs.Tab className="typography-tab" value="font">Tipografia</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel className="sd-level-panel" value="numbering">
          <PropertyRow label="Formato"><AppSelect label="Formato" className="sd-wide" value={current.listFormat} disabled={!current.formatEditable} options={options(formats)} onValueChange={changeFormat} /></PropertyRow>
          <PropertyRow label={current.listFormat === 'bullet' ? 'Marcador' : 'Padrão do número'}><input className="sd-text-input sd-compact-input" aria-label="Padrão do número" disabled={!current.formatEditable || current.listFormat==='none'} maxLength={128} value={current.listText} onChange={e=>change('listText',e.target.value)} /></PropertyRow>
          {!current.formatEditable && <p className="sd-info">Formato especial preservado.</p>}
          {!['bullet','none'].includes(current.listFormat) && <>
            {choose('Reiniciar após','restart',level ? [['parent','Nível anterior'],['never','Não reiniciar']] : [['never','Não reiniciar']])}
            <NumberField label="Iniciar em" unit={null} min={1} max={9999} value={current.listStart} onValueChange={value=>change('listStart',value)} />
          </>}
        </Tabs.Panel>
        <Tabs.Panel className="sd-level-panel" value="after">
          {choose('Separação','separator',[['tab','Tabulação'],['space','Espaço'],['nothing','Nada']])}
          {choose('Alinhamento','alignment',[['left','À esquerda'],['center','Centralizado'],['right','À direita']],!current.formatEditable)}
          <NumberField label="Marcador em" min={-100} max={current.listLeft} step={.5} value={markerAt} onValueChange={value=>change('listHanging',current.listLeft-value)} />
          <NumberField label="Texto em" min={Math.max(-100,markerAt)} max={720} step={.5} value={current.listLeft} onValueChange={value=>onChange(levels.map((item,i)=>i===level?{...item,listLeft:value,listHanging:value-markerAt}:item))} />
        </Tabs.Panel>
        <Tabs.Panel className="sd-level-panel" value="font">
          <PropertyRow label="Fonte do marcador"><AppSelect label="Fonte do marcador" className="sd-wide" value={current.markerFont} options={fontOptions} onValueChange={value=>change('markerFont',value)} /></PropertyRow>
          <Toggle label="Mesmo tamanho do texto" value={current.markerSize == null} onValueChange={value=>change('markerSize',value?null:24)} />
          {current.markerSize != null && <NumberField label="Tamanho do marcador" min={.5} max={1638} step={.5} value={current.markerSize/2} onValueChange={value=>change('markerSize',Math.round(value*2))} />}
          {triState('Negrito do marcador','markerBold')}{triState('Itálico do marcador','markerItalic')}
          <Toggle label="Mesma cor do texto" value={current.markerColor == null} onValueChange={value=>change('markerColor',value?null:'#000000')} />
          {current.markerColor != null && <PropertyRow label="Cor do marcador"><ColorPicker label="Cor do marcador" value={current.markerColor} onChange={value=>change('markerColor',value)} /></PropertyRow>}
        </Tabs.Panel>
      </Tabs.Root>

    </Island>
    <Island title="Estrutura" className="sd-structure"><div className="numbering-structure-list" role="group" aria-label={'Níveis: '+name}>
      {levels.map((item,i)=><button type="button" key={i} className={`numbering-structure-row ${level===i?'is-current':''}`} aria-pressed={level===i} onClick={()=>setLevel(i)}><span className="numbering-structure-marker" aria-hidden="true">{marker(i)}</span><span>Nível {i+1}{bindings.filter(b=>b.level===i).map(b=>' · '+b.name).join('')}</span></button>)}
    </div></Island>
  </div> : <div className="sd-columns">{header}{name && <Island title="Configuração preservada"><p className="sd-info">Lista com propriedades especiais.</p></Island>}</div>;
  return <>
    <fieldset className="sd-fieldset sd-list-create" disabled={disabled} aria-label="Criar nova lista">{creation}</fieldset>
    <section className="sd-panel sd-numbering-panel" role="tabpanel" id="panel-numbering" aria-labelledby="tab-numbering"><fieldset className="sd-fieldset" disabled={disabled}>{controls}</fieldset></section>
    <aside className="sd-preview sd-numbering-preview" aria-label="Prévia"><div className="sd-preview-head"><h3>Prévia</h3></div>{current && (
      <div className="sd-list-preview sd-paper" aria-label="Prévia da lista">
        {[0,1,2].map(offset=><div key={offset} style={{paddingLeft:Math.min(current.listLeft,100)+'pt'}}><span style={{display:'inline-block',width:current.separator==='tab'?Math.max(0,current.listHanging)+'pt':undefined,whiteSpace:'pre',textAlign:current.alignment,fontFamily:current.markerFont==='inherit'?family:current.markerFont,fontSize:current.markerSize==null?undefined:current.markerSize/2+'pt',fontWeight:current.markerBold?'bold':undefined,fontStyle:current.markerItalic?'italic':undefined,color:current.markerColor||undefined}}>{marker(level,offset)}{current.separator==='space'?' ':''}</span><span>{['Primeiro item','Segundo item','Terceiro item'][offset]}</span></div>)}
      </div>
    )}</aside>
  </>;
}

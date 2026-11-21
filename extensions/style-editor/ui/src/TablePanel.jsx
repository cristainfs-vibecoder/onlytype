import { Fragment, useId, useState } from 'react';
import { Tooltip } from '@base-ui/react/tooltip';
import { Island } from './Island.jsx';
import { AppSelect, Button, Toggle, IconButton, NumericStepper } from './shared/components/ui.jsx';
import { ChevronRightRegular, TextBoldRegular, TextItalicRegular, TextUnderlineRegular } from '@fluentui/react-icons';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { InheritanceScope } from './shared/components/InheritanceContext.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { FontPicker } from './shared/components/FontPicker.jsx';
import { mmToPoints } from './paragraph-properties.js';
import { tableAreas, tableSides, rowAreas, tableOffBlocked, docxOffTooltip, pageWidthTooltip, tableLayoutPreset, tableLayoutChanges } from './table-properties.js';
export { tableAreas } from './table-properties.js';

// Each map button targets a native region, never a document selection.
const mapAreas = [
  ['topLeftCell','firstRow','firstRow','firstRow','topRightCell'],
  ['firstColumn','bandedRow','bandedColumn','bandedColumnEven','lastColumn'],
  ['firstColumn','bandedRowEven','wholeTable','bandedColumnEven','lastColumn'],
  ['firstColumn','bandedRow','bandedColumn','bandedColumnEven','lastColumn'],
  ['firstColumn','bandedRowEven','bandedColumn','bandedColumnEven','lastColumn'],
  ['bottomLeftCell','lastRow','lastRow','lastRow','bottomRightCell'],
];
function mapSelected(area, row, col) {
  return area === 'wholeTable' || ({firstRow:row===0,lastRow:row===5,firstColumn:col===0,lastColumn:col===4,bandedRow:row>0&&row<5&&row%2===1,bandedRowEven:row>0&&row<5&&row%2===0,bandedColumn:col%2===0,bandedColumnEven:col%2===1,topLeftCell:row===0&&col===0,topRightCell:row===0&&col===4,bottomLeftCell:row===5&&col===0,bottomRightCell:row===5&&col===4})[area];
}
function AreaBar({ area, onChange }) {
  const label = key => tableAreas.find(([id])=>id===key)[1];
  return <div className="sd-table-area-bar"><div className="sd-table-area-select"><span className="property-row-label">Área</span><AppSelect label="Área em edição" value={area} options={tableAreas.map(([value,label])=>({value,label}))} onValueChange={onChange} /></div><div className="sd-table-area-map" role="group" aria-label="Mapa das áreas da tabela">{mapAreas.flatMap((row,r)=>row.map((key,c)=><button type="button" key={r+'-'+c} className={mapSelected(area,r,c)?'is-selected':''} aria-pressed={area===key} aria-label={label(key)+(area===key?' · área selecionada':'')} title={label(key)} onClick={()=>onChange(key)}></button>))}</div></div>;
}

export function TablePanel({ state, fonts = [], themeColors, onChange, page = 'table', area: controlledArea, onAreaChange, onNavigate }) {
  const [localArea,setLocalArea] = useState('wholeTable');
  const [side,setSide] = useState('Bottom');
  const marginName = useId();
  const area = page === 'table' ? 'wholeTable' : controlledArea ?? localArea, setArea=onAreaChange || setLocalArea;
  if (!state?.regions?.[area]) return <p className="sd-info" role="status">As áreas nativas deste estilo de tabela não estão disponíveis.</p>;
  const {values,own,inherited} = state.regions[area], whole=area==='wholeTable';
  const sides=tableSides.slice(0,whole?6:4), editSide=sides.some(([key])=>key===side)?side:'Bottom';
  const change = patch => onChange({tableChanges:{[area]:patch}});
  // Preserve row identity without adding origin UI or changing property values.
  const field = (key,label,children) => <Fragment key={page+':'+(Array.isArray(key)?key.join(','):key)+':'+label}>{children}</Fragment>;
  const island = (title,children,collapsed=false) => collapsed ? <details key={page+':'+title} className="sd-table-disclosure"><summary><ChevronRightRegular aria-hidden="true" className="sd-table-chevron" />{title}</summary><div className="sd-table-disclosure-body">{children}</div></details> : <Island key={page+':'+title} title={title}>{children}</Island>;
  const num = (key,label,{min=0,max=558.8*72/25.4,step=.5,unit='pt',disabled=false,raw=false,value,save}={}) => field(key,label,<PropertyRow label={label}><NumericStepper label={label} value={value ?? (typeof values[key] !== 'number' ? undefined : raw?values[key]:Number(mmToPoints(values[key]).toFixed(3)))} min={min} max={max} step={step} unit={unit} disabled={disabled} onValueChange={value=>change(save?save(value):{[key]:value})} /></PropertyRow>);
  const select = (key,label,value,options,save,triggerTooltip) => field(key,label,<PropertyRow label={label}><AppSelect label={label} value={value} triggerTooltip={triggerTooltip} options={options.map(([value,label,disabled])=>({value,label,disabled}))} onValueChange={value=>change(save?save(value):{[key]:value})} /></PropertyRow>);
  const check = (key,label,{invert=false,hazard=false}={}) => {
    const blocked=hazard && tableOffBlocked(key,inherited) && Boolean(values[key]);
    const control=<Toggle label={label} value={invert?!values[key]:Boolean(values[key])} disabled={blocked} onValueChange={next=>change({[key]:invert?!next:next})} />;
    return field(key,label,blocked?<Tooltip.Root><Tooltip.Trigger render={<div tabIndex={0} aria-label={label} aria-disabled="true" />}>{control}</Tooltip.Trigger><Tooltip.Portal container={document.getElementById('root')}><Tooltip.Positioner sideOffset={6}><Tooltip.Popup role="tooltip" className="sd-origin-tooltip">{docxOffTooltip}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>:control);
  };
  const fill = (key,label,disabled=false) => field(key,label,<PropertyRow label={label}><NativeColorPicker label={label} value={values[key]?.base} none={!values[key]||values[key].none} disabled={disabled} themeColors={themeColors} onChange={base=>change({[key]:{base}})} onNone={()=>change({[key]:{none:true}})} noneDisabled={tableOffBlocked(key,inherited)} noneTooltip={tableOffBlocked(key,inherited)?docxOffTooltip:undefined} /></PropertyRow>);
  const width = (key,label) => {
    const width=values[key],type=width?.type===3?'percent':width?.type===1?'fixed':width?.type===2?'nil':'auto';
    return field(key,label,<PropertyRow label={label}><div className="sd-table-width-controls"><AppSelect label={label} value={type} options={[{value:'auto',label:'Automática'},{value:'fixed',label:'Fixa'},{value:'percent',label:'Percentual'},...(type==='nil'?[{value:'nil',label:'Importada (nil)'}]:[])]} onValueChange={type=>change({[key]:{type,value:type==='percent'?100:type==='fixed'&&width?.type===1?mmToPoints(width.value):0}})} /><NumericStepper label={'Valor de '+label.toLocaleLowerCase('pt-BR')} value={width?type==='percent'?width.value:type==='fixed'?Number(mmToPoints(width.value).toFixed(3)):0:undefined} unit={type==='percent'?'%':'pt'} min={0} max={type==='percent'?100:558.8*72/25.4} step={type==='percent'?1:.5} disabled={!['fixed','percent'].includes(type)} onValueChange={value=>change({[key]:{type,value}})} /></div></PropertyRow>);
  };
  const spacing = key => <>{field(key,'Sem espaço',<PropertyRow label="Sem espaço"><span title={tableOffBlocked(key,inherited)?docxOffTooltip:undefined}><input type="checkbox" aria-label="Sem espaço" checked={values[key]==null} disabled={tableOffBlocked(key,inherited)} onChange={event=>change({[key]:event.target.checked?'none':0})} /></span></PropertyRow>)}{num(key,'Espaço entre células',{max:21.4*72/25.4,disabled:values[key]==null,value:Number(mmToPoints(values[key] ?? 0).toFixed(3))})}</>;
  const defaults = state.regions.wholeTable.values;
  const margins = (table=false,readOnly=false) => <div className="sd-table-margin-grid">{tableSides.slice(0,4).map(([side,label])=>{
    if(table) return num('tableMargin'+side,label,{max:(['Top','Bottom'].includes(side)?558.7:93.4)*72/25.4,disabled:readOnly,value:readOnly?Number(mmToPoints(defaults['tableMargin'+side]||0).toFixed(3)):undefined});
    const effective=values.cellMargins, ownMargins=effective&&Object.keys(effective).length?effective:null;
    const marginValues=Object.fromEntries(tableSides.slice(0,4).map(([s])=>[s,mmToPoints(ownMargins?.[s]?.value ?? defaults['tableMargin'+s] ?? 0)]));
    return <PropertyRow key={side} label={label}><NumericStepper label={'Margem '+label.toLocaleLowerCase('pt-BR')} value={Number(marginValues[side].toFixed(3))} max={(['Top','Bottom'].includes(side)?558.7:93.4)*72/25.4} min={0} step={.5} disabled={!ownMargins} onValueChange={value=>change({cellMargins:{...marginValues,[side]:value}})} /></PropertyRow>;
  })}</div>;
  let content;
  if(page==='table') content=<>
    {island('Posição',<>{select('tableAlignment','Alinhamento',values.tableAlignment,[[1,'Esquerda'],[2,'Centro'],[0,'Direita']])}{num('tableIndent','Recuo à esquerda',{min:-380.9*72/25.4,max:380.9*72/25.4})}</>)}
    {island('Largura',<>{width('tableWidth','Largura preferencial')}{select('tableLayout','Ajuste',tableLayoutPreset(values),[['fixed','Fixo'],['content','Ao conteúdo'],['page','À página']],value=>tableLayoutChanges(value,own,values,inherited),tableLayoutPreset(values)==='page'?pageWidthTooltip:undefined)}</>)}
    {island('Margens padrão das células',margins(true))}
    {island('Espaçamento e faixas',<>{spacing('tableSpacing')}{fill('tableBackground','Fundo entre células',values.tableSpacing==null)}{num('rowBandSize','Linhas por faixa',{min:1,max:Number.MAX_SAFE_INTEGER,step:1,unit:'',raw:true})}{num('colBandSize','Colunas por faixa',{min:1,max:Number.MAX_SAFE_INTEGER,step:1,unit:'',raw:true})}</>)}
  </>;
  if(page==='table-text') {
    const line=values.line,rule=line?.rule===2?'exact':line?.rule===0?'atLeast':line?.value===1?'single':'multiple';
    content=<>
      {island('Texto',<>
        {field('fontFamily','Família',<PropertyRow label="Família"><FontPicker appearance="search" label="Família da área" value={values.mixedFonts?null:values.fontFamily||''} placeholder={values.mixedFonts?'Fontes distintas':'Padrão'} options={[...new Set([...fonts,...(values.fontFamily?[values.fontFamily]:[])])].sort((a,b)=>a.localeCompare(b)).map(name=>({value:name,label:name}))} onValueChange={fontFamily=>change({fontFamily})} /></PropertyRow>)}
        {num('fontSize','Tamanho',{min:.5,max:1638,raw:true})}
        {field(['bold','italic','underline'],'Formato',<PropertyRow label="Formato"><div className="sd-table-format" role="group" aria-label="Formato">{[['bold','Negrito',TextBoldRegular],['italic','Itálico',TextItalicRegular],['underline','Sublinhado',TextUnderlineRegular]].map(([key,label,Icon])=><IconButton key={key} label={label} className="sd-table-choice" aria-pressed={Boolean(values[key])} onClick={()=>change({[key]:!values[key]})}><Icon /></IconButton>)}</div></PropertyRow>)}
        {field('textColor','Cor',<PropertyRow label="Cor"><NativeColorPicker label="Cor do texto da área" value={values.textColor} allowAutomatic themeColors={themeColors} onChange={textColor=>change({textColor})} /></PropertyRow>)}
        {field(['caps','smallCaps'],'Maiúsculas',<PropertyRow label="Maiúsculas"><AppSelect label="Maiúsculas da área" value={values.caps?'caps':values.smallCaps?'smallCaps':'normal'} options={[{value:'normal',label:'Normal'},{value:'caps',label:'Maiúsculas'},{value:'smallCaps',label:'Versaletes'}]} onValueChange={value=>change({caps:value==='caps',smallCaps:value==='smallCaps'})} /></PropertyRow>)}
      </>)}
      {island('Parágrafo',<>{select('paraAlignment','Alinhamento',values.paraAlignment,[[1,'Esquerda'],[2,'Centro'],[0,'Direita'],[3,'Justificado']])}{num('before','Antes')}{num('after','Depois')}{field('line','Entrelinha',<PropertyRow label="Entrelinha"><div className="sd-table-width-controls"><AppSelect label="Entrelinha" value={rule} options={[['single','Simples'],['multiple','Múltipla'],['atLeast','Mínima'],['exact','Exata']].map(([value,label])=>({value,label}))} onValueChange={rule=>change({line:{rule,value:rule==='single'||rule==='multiple'?1:12}})} /><NumericStepper label="Valor da entrelinha" value={rule==='single'||rule==='multiple'?line?.value ?? 1:line?.value==null?undefined:Number(mmToPoints(line.value).toFixed(3))} unit={rule==='single'||rule==='multiple'?'×':'pt'} min={.01} max={rule==='multiple'?100:558.8*72/25.4} step={rule==='multiple'?.05:.5} disabled={rule==='single'} onValueChange={value=>change({line:{rule,value}})} /></div></PropertyRow>)}{num('indentLeft','Recuo à esquerda',{min:-1584})}{num('indentRight','Recuo à direita',{min:-1584})}{num('indentFirst','Primeira linha',{min:-1584})}</>)}
      {island('Fluxo do texto',<>{check('keepNext','Manter com o próximo')}{check('keepLines','Manter linhas juntas')}{check('widowControl','Controle de viúvas e órfãs')}{check('noHyphen','Não hifenizar')}</>,true)}
    </>;
  }
  if(page==='table-cells') content=<>
    {island('Alinhamento',<>{select('vAlign','Vertical',values.vAlign,[[0,'Superior'],[1,'Centro'],[2,'Inferior']])}{check('noWrap','Quebrar texto na célula',{invert:true})}</>)}
    {island('Margens internas',whole?<>{margins(true,true)}<Button onClick={()=>onNavigate?.('table')}>Editar em Estrutura</Button></>:<>{field('cellMargins','Margens internas',<><div className="sd-table-margin-mode" role="radiogroup" aria-label="Margens internas">{[['default','Usar margens padrão da tabela'],['own','Margens próprias']].map(([mode,label])=><label key={mode} title={mode==='default'&&tableOffBlocked('cellMargins',inherited)?docxOffTooltip:undefined}><input disabled={mode==='default'&&tableOffBlocked('cellMargins',inherited)} type="radio" name={marginName} value={mode} checked={mode===(values.cellMargins?'own':'default')} onChange={()=>change({cellMargins:mode==='default'?'default':Object.fromEntries(tableSides.slice(0,4).map(([s])=>[s,mmToPoints(values.cellMargins?.[s]?.value ?? defaults['tableMargin'+s] ?? 0)]))})} />{label}</label>)}</div>{margins()}</>)}</>)}
    {island('Fundo',fill('background','Cor de fundo'))}
    {island('Largura',width('cellWidth','Largura preferencial da célula'),true)}
  </>;
  if(page==='table-borders') {
    const key='border.'+editSide,border=values[key],changeSide=patch=>change({[key]:patch});
    const sizes=[.5,.75,1,1.5,2.25,3,4.5,6],size=border?.size == null ? .5 : Number(mmToPoints(border.size).toFixed(3));
    content=<>
      {island('Lados',<><div className="sd-table-border-map" role="group" aria-label="Lados da borda"><div aria-hidden="true" className={'sd-table-border-box'+(whole?' is-table':'')} />{sides.map(([key,label])=><button type="button" key={key} className={'sd-table-border-'+key+(values['border.'+key]?.type==='single'?' is-on':'')} aria-label={label} aria-pressed={values['border.'+key]?.type==='single'} data-editing={editSide===key || undefined} title={label} onClick={()=>{setSide(key);change({['border.'+key]:{type:values['border.'+key]?.type==='single'?'none':'single'}});}}><span aria-hidden="true" /></button>)}</div><div className="sd-table-border-presets">{['Sem bordas','Grade','Externas','Horizontais'].map((label,index)=><Button key={label} onClick={()=>change(Object.fromEntries(sides.map(([side])=>['border.'+side,{type:index===1||index===2&&!side.startsWith('Inside')||index===3&&['Top','Bottom','InsideH'].includes(side)?'single':'none'}])))}>{label}</Button>)}</div></>)}
      {island('Lado em edição',<><PropertyRow label="Lado"><AppSelect label="Lado em edição" value={editSide} options={sides.map(([value,label])=>({value,label}))} onValueChange={setSide} /></PropertyRow>{select(key,'Traço',border?.type||'none',[['none','Nenhum'],['single','Simples']],type=>({[key]:{type}}))}{select(key,'Espessura',size,[...(!sizes.includes(size)?[[size,size+' pt · importada']]:[]),...sizes.map(size=>[size,String(size).replace('.',',')+' pt'])],size=>({[key]:{size}}))}{field(key,'Cor',<PropertyRow label="Cor"><NativeColorPicker label="Cor da borda da tabela" allowAutomatic value={border?.paint||{kind:'auto',hex:'#000000'}} themeColors={themeColors} onChange={paint=>changeSide({paint})} /></PropertyRow>)}</>)}
    </>;
  }
  if(page==='table-rows') {
    const height=values.rowHeight,rule=height?.rule===2?'exact':height?.rule===0?'atLeast':'auto';
    content=!rowAreas.includes(area)?<div className="sd-info"><p>As opções de linha valem para tabela inteira, cabeçalho, total e faixas de linhas.</p><Button onClick={()=>setArea('wholeTable')}>Mudar para Tabela inteira</Button></div>:<>
      {island('Altura',<>{select('rowHeight','Regra',rule,[['auto','Automática',tableOffBlocked('rowHeight',inherited)],['atLeast','Mínima'],['exact','Exata']],rule=>({rowHeight:{rule,value:height?.value==null?18:mmToPoints(height.value)}}),tableOffBlocked('rowHeight',inherited)?docxOffTooltip:undefined)}{num('rowHeight','Altura',{value:height?.value==null?undefined:Number(mmToPoints(height.value).toFixed(3)),raw:true,disabled:rule==='auto',save:value=>({rowHeight:{rule,value}})})}</>)}
      {island('Paginação',<>{check('cantSplit','Não dividir a linha entre páginas')}{['wholeTable','firstRow'].includes(area)&&check('tableHeader','Repetir cabeçalho em cada página',{hazard:true})}</>)}
      {island('Espaçamento da linha',spacing('rowSpacing'),true)}
    </>;
  }
  return <InheritanceScope enabled={false}><div className="sd-table-editor">{page!=='table'&&<AreaBar area={area} onChange={setArea} />}{content}</div></InheritanceScope>;
}

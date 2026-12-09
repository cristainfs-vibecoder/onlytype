import { t, getUILanguage } from './shared/i18n/index.js';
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
  return <div className="sd-table-area-bar"><div className="sd-table-area-select"><span className="property-row-label">{t('table.area')}</span><AppSelect label={t('table.editingArea')} value={area} options={tableAreas.map(([value,label])=>({value,label}))} onValueChange={onChange} /></div><div className="sd-table-area-map" role="group" aria-label={t('table.areaMap')}>{mapAreas.flatMap((row,r)=>row.map((key,c)=><button type="button" key={r+'-'+c} className={mapSelected(area,r,c)?'is-selected':''} aria-pressed={area===key} aria-label={area===key?t('table.selectedArea',[label(key)]):label(key)} title={label(key)} onClick={()=>onChange(key)}></button>))}</div></div>;
}

export function TablePanel({ state, fonts = [], themeColors, onChange, page = 'table', area: controlledArea, onAreaChange, onNavigate }) {
  const [localArea,setLocalArea] = useState('wholeTable');
  const [side,setSide] = useState('Bottom');
  const marginName = useId();
  const area = page === 'table' ? 'wholeTable' : controlledArea ?? localArea, setArea=onAreaChange || setLocalArea;
  if (!state?.regions?.[area]) return <p className="sd-info" role="status">{t('errors.nativeTableAreas')}</p>;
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
    return field(key,label,<PropertyRow label={label}><div className="sd-table-width-controls"><AppSelect label={label} value={type} options={[{value:'auto',label:t('common.automaticFeminine')},{value:'fixed',label:t('common.fixedFeminine')},{value:'percent',label:t('editor.percent')},...(type==='nil'?[{value:'nil',label:t('table.width.importedNil')}]:[])]} onValueChange={type=>change({[key]:{type,value:type==='percent'?100:type==='fixed'&&width?.type===1?mmToPoints(width.value):0}})} /><NumericStepper label={t('table.valueFor',[label.toLocaleLowerCase(getUILanguage())])} value={width?type==='percent'?width.value:type==='fixed'?Number(mmToPoints(width.value).toFixed(3)):0:undefined} unit={type==='percent'?'%':'pt'} min={0} max={type==='percent'?100:558.8*72/25.4} step={type==='percent'?1:.5} disabled={!['fixed','percent'].includes(type)} onValueChange={value=>change({[key]:{type,value}})} /></div></PropertyRow>);
  };
  const spacing = key => <>{field(key,t('table.spacing.none'),<PropertyRow label={t('table.spacing.none')}><span title={tableOffBlocked(key,inherited)?docxOffTooltip:undefined}><input type="checkbox" aria-label={t('table.spacing.none')} checked={values[key]==null} disabled={tableOffBlocked(key,inherited)} onChange={event=>change({[key]:event.target.checked?'none':0})} /></span></PropertyRow>)}{num(key,t('table.spacing.cells'),{max:21.4*72/25.4,disabled:values[key]==null,value:Number(mmToPoints(values[key] ?? 0).toFixed(3))})}</>;
  const defaults = state.regions.wholeTable.values;
  const margins = (table=false,readOnly=false) => <div className="sd-table-margin-grid">{tableSides.slice(0,4).map(([side,label])=>{
    if(table) return num('tableMargin'+side,label,{max:(['Top','Bottom'].includes(side)?558.7:93.4)*72/25.4,disabled:readOnly,value:readOnly?Number(mmToPoints(defaults['tableMargin'+side]||0).toFixed(3)):undefined});
    const effective=values.cellMargins, ownMargins=effective&&Object.keys(effective).length?effective:null;
    const marginValues=Object.fromEntries(tableSides.slice(0,4).map(([s])=>[s,mmToPoints(ownMargins?.[s]?.value ?? defaults['tableMargin'+s] ?? 0)]));
    return <PropertyRow key={side} label={label}><NumericStepper label={t('table.margin',[label.toLocaleLowerCase(getUILanguage())])} value={Number(marginValues[side].toFixed(3))} max={(['Top','Bottom'].includes(side)?558.7:93.4)*72/25.4} min={0} step={.5} disabled={!ownMargins} onValueChange={value=>change({cellMargins:{...marginValues,[side]:value}})} /></PropertyRow>;
  })}</div>;
  let content;
  if(page==='table') content=<>
    {island(t('editor.position'),<>{select('tableAlignment',t('editor.alignment'),values.tableAlignment,[[1,t('editor.align.left')],[2,t('editor.align.center')],[0,t('editor.align.right')]])}{num('tableIndent',t('table.indentLeft'),{min:-380.9*72/25.4,max:380.9*72/25.4})}</>)}
    {island(t('editor.width'),<>{width('tableWidth',t('table.width.preferred'))}{select('tableLayout',t('editor.fit'),tableLayoutPreset(values),[['fixed',t('common.fixed')],['content',t('editor.table.fitContent')],['page',t('editor.table.fitPage')]],value=>tableLayoutChanges(value,own,values,inherited),tableLayoutPreset(values)==='page'?pageWidthTooltip:undefined)}</>)}
    {island(t('table.cellDefaultMargins'),margins(true))}
    {island(t('table.spacingBands'),<>{spacing('tableSpacing')}{fill('tableBackground',t('table.shadingBetweenCells'),values.tableSpacing==null)}{num('rowBandSize',t('table.rowsPerBand'),{min:1,max:Number.MAX_SAFE_INTEGER,step:1,unit:'',raw:true})}{num('colBandSize',t('table.columnsPerBand'),{min:1,max:Number.MAX_SAFE_INTEGER,step:1,unit:'',raw:true})}</>)}
  </>;
  if(page==='table-text') {
    const line=values.line,rule=line?.rule===2?'exact':line?.rule===0?'atLeast':line?.value===1?'single':'multiple';
    content=<>
      {island(t('editor.text'),<>
        {field('fontFamily',t('editor.font.family'),<PropertyRow label={t('editor.font.family')}><FontPicker appearance="search" label={t('table.areaFontFamily')} value={values.mixedFonts?null:values.fontFamily||''} placeholder={values.mixedFonts?t('editor.font.mixed'):t('common.default')} options={[...new Set([...fonts,...(values.fontFamily?[values.fontFamily]:[])])].sort((a,b)=>a.localeCompare(b, getUILanguage())).map(name=>({value:name,label:name}))} onValueChange={fontFamily=>change({fontFamily})} /></PropertyRow>)}
        {num('fontSize',t('editor.font.sizeShort'),{min:.5,max:1638,raw:true})}
        {field(['bold','italic','underline'],t('editor.font.format'),<PropertyRow label={t('editor.font.format')}><div className="sd-table-format" role="group" aria-label={t('editor.font.format')}>{[['bold',t('editor.font.bold'),TextBoldRegular],['italic',t('editor.font.italic'),TextItalicRegular],['underline',t('editor.font.underline'),TextUnderlineRegular]].map(([key,label,Icon])=><IconButton key={key} label={label} className="sd-table-choice" aria-pressed={Boolean(values[key])} onClick={()=>change({[key]:!values[key]})}><Icon /></IconButton>)}</div></PropertyRow>)}
        {field('textColor',t('editor.color'),<PropertyRow label={t('editor.color')}><NativeColorPicker label={t('table.textColor')} value={values.textColor} allowAutomatic themeColors={themeColors} onChange={textColor=>change({textColor})} /></PropertyRow>)}
        {field(['caps','smallCaps'],t('editor.uppercase'),<PropertyRow label={t('editor.uppercase')}><AppSelect label={t('table.caps')} value={values.caps?'caps':values.smallCaps?'smallCaps':'normal'} options={[{value:'normal',label:t('editor.font.normal')},{value:'caps',label:t('editor.uppercase')},{value:'smallCaps',label:t('editor.smallCaps')}]} onValueChange={value=>change({caps:value==='caps',smallCaps:value==='smallCaps'})} /></PropertyRow>)}
      </>)}
      {island(t('editor.paragraph'),<>{select('paraAlignment',t('editor.alignment'),values.paraAlignment,[[1,t('editor.align.left')],[2,t('editor.align.center')],[0,t('editor.align.right')],[3,t('editor.align.justify')]])}{num('before',t('editor.before'))}{num('after',t('editor.after'))}{field('line',t('editor.paragraph.lineSpacingSingular'),<PropertyRow label={t('editor.paragraph.lineSpacingSingular')}><div className="sd-table-width-controls"><AppSelect label={t('editor.paragraph.lineSpacingSingular')} value={rule} options={[['single',t('editor.numbering.simple')],['multiple',t('table.lineMultiple')],['atLeast',t('table.lineAtLeast')],['exact',t('common.exact')]].map(([value,label])=>({value,label}))} onValueChange={rule=>change({line:{rule,value:rule==='single'||rule==='multiple'?1:12}})} /><NumericStepper label={t('table.lineValue')} value={rule==='single'||rule==='multiple'?line?.value ?? 1:line?.value==null?undefined:Number(mmToPoints(line.value).toFixed(3))} unit={rule==='single'||rule==='multiple'?'×':'pt'} min={.01} max={rule==='multiple'?100:558.8*72/25.4} step={rule==='multiple'?.05:.5} disabled={rule==='single'} onValueChange={value=>change({line:{rule,value}})} /></div></PropertyRow>)}{num('indentLeft',t('table.indentLeft'),{min:-1584})}{num('indentRight',t('table.indentRight'),{min:-1584})}{num('indentFirst',t('editor.paragraph.firstLine'),{min:-1584})}</>)}
      {island(t('table.textFlow'),<>{check('keepNext',t('editor.paragraph.keepNext'))}{check('keepLines',t('editor.paragraph.keepLines'))}{check('widowControl',t('table.widowControl'))}{check('noHyphen',t('editor.paragraph.noHyphenation'))}</>,true)}
    </>;
  }
  if(page==='table-cells') content=<>
    {island(t('editor.alignment'),<>{select('vAlign',t('editor.align.vertical'),values.vAlign,[[0,t('editor.borders.top')],[1,t('editor.align.center')],[2,t('editor.borders.bottom')]])}{check('noWrap',t('table.wrapText'),{invert:true})}</>)}
    {island(t('table.innerMargins'),whole?<>{margins(true,true)}<Button onClick={()=>onNavigate?.('table')}>{t('table.editStructure')}</Button></>:<>{field('cellMargins',t('table.innerMargins'),<><div className="sd-table-margin-mode" role="radiogroup" aria-label={t('table.innerMargins')}>{[['default',t('table.useDefaultMargins')],['own',t('table.ownMargins')]].map(([mode,label])=><label key={mode} title={mode==='default'&&tableOffBlocked('cellMargins',inherited)?docxOffTooltip:undefined}><input disabled={mode==='default'&&tableOffBlocked('cellMargins',inherited)} type="radio" name={marginName} value={mode} checked={mode===(values.cellMargins?'own':'default')} onChange={()=>change({cellMargins:mode==='default'?'default':Object.fromEntries(tableSides.slice(0,4).map(([s])=>[s,mmToPoints(values.cellMargins?.[s]?.value ?? defaults['tableMargin'+s] ?? 0)]))})} />{label}</label>)}</div>{margins()}</>)}</>)}
    {island(t('editor.shading.title'),fill('background',t('table.backgroundColor')))}
    {island(t('editor.width'),width('cellWidth',t('table.preferredCellWidth')),true)}
  </>;
  if(page==='table-borders') {
    const key='border.'+editSide,border=values[key],changeSide=patch=>change({[key]:patch});
    const sizes=[.5,.75,1,1.5,2.25,3,4.5,6],size=border?.size == null ? .5 : Number(mmToPoints(border.size).toFixed(3));
    content=<>
      {island(t('editor.borders.sides'),<><div className="sd-table-border-map" role="group" aria-label={t('table.borderSides')}><div aria-hidden="true" className={'sd-table-border-box'+(whole?' is-table':'')} />{sides.map(([key,label])=><button type="button" key={key} className={'sd-table-border-'+key+(values['border.'+key]?.type==='single'?' is-on':'')} aria-label={label} aria-pressed={values['border.'+key]?.type==='single'} data-editing={editSide===key || undefined} title={label} onClick={()=>{setSide(key);change({['border.'+key]:{type:values['border.'+key]?.type==='single'?'none':'single'}});}}><span aria-hidden="true" /></button>)}</div><div className="sd-table-border-presets">{[t('editor.borders.none'),t('editor.grid'),t('editor.borders.outside'),t('editor.align.horizontal')].map((label,index)=><Button key={label} onClick={()=>change(Object.fromEntries(sides.map(([side])=>['border.'+side,{type:index===1||index===2&&!side.startsWith('Inside')||index===3&&['Top','Bottom','InsideH'].includes(side)?'single':'none'}])))}>{label}</Button>)}</div></>)}
      {island(t('editor.borders.editingSide'),<><PropertyRow label={t('editor.borders.side')}><AppSelect label={t('editor.borders.editingSide')} value={editSide} options={sides.map(([value,label])=>({value,label}))} onValueChange={setSide} /></PropertyRow>{select(key,t('editor.borders.stroke'),border?.type||'none',[['none',t('common.none')],['single',t('editor.numbering.simple')]],type=>({[key]:{type}}))}{select(key,t('editor.borders.thickness'),size,[...(!sizes.includes(size)?[[size,t('table.importedBorder',[size])]]:[]),...sizes.map(size=>[size,new Intl.NumberFormat(getUILanguage(), { maximumFractionDigits: 3 }).format(size)+' pt'])],size=>({[key]:{size}}))}{field(key,t('editor.color'),<PropertyRow label={t('editor.color')}><NativeColorPicker label={t('table.borderColor')} allowAutomatic value={border?.paint||{kind:'auto',hex:'#000000'}} themeColors={themeColors} onChange={paint=>changeSide({paint})} /></PropertyRow>)}</>)}
    </>;
  }
  if(page==='table-rows') {
    const height=values.rowHeight,rule=height?.rule===2?'exact':height?.rule===0?'atLeast':'auto';
    content=!rowAreas.includes(area)?<div className="sd-info"><p>{t('table.rowHelp')}</p><Button onClick={()=>setArea('wholeTable')}>{t('table.switchWhole')}</Button></div>:<>
      {island(t('editor.height'),<>{select('rowHeight',t('editor.paragraph.lineRule'),rule,[['auto',t('common.automaticFeminine'),tableOffBlocked('rowHeight',inherited)],['atLeast',t('table.lineAtLeast')],['exact',t('common.exact')]],rule=>({rowHeight:{rule,value:height?.value==null?18:mmToPoints(height.value)}}),tableOffBlocked('rowHeight',inherited)?docxOffTooltip:undefined)}{num('rowHeight',t('editor.height'),{value:height?.value==null?undefined:Number(mmToPoints(height.value).toFixed(3)),raw:true,disabled:rule==='auto',save:value=>({rowHeight:{rule,value}})})}</>)}
      {island(t('table.pagination'),<>{check('cantSplit',t('table.noSplit'))}{['wholeTable','firstRow'].includes(area)&&check('tableHeader',t('table.repeatHeader'),{hazard:true})}</>)}
      {island(t('table.rowSpacing'),spacing('rowSpacing'),true)}
    </>;
  }
  return <InheritanceScope enabled={false}><div className="sd-table-editor">{page!=='table'&&<AreaBar area={area} onChange={setArea} />}{content}</div></InheritanceScope>;
}

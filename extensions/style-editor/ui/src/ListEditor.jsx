import { t } from './shared/i18n/index.js';
import { InheritanceScope } from './shared/components/InheritanceContext.jsx';
import { AppSelect, Button, NumericStepper } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { Island } from './Island.jsx';
import { FontPanel } from './FontPanel.jsx';
import { NumberingPatternFields } from './NumberingPatternFields.jsx';
import { numberingOptions } from './brazil-authoring.js';
import { numberingKind } from './numbering-model.js';
import { nativePropertyState } from './native-property-state.js';
import { paintPropertyState, resolveNativePaint } from './paint-state.js';
import { tabState, prepareTabForm } from './tabs-state.js';
import { pointToMM, mmToPoints } from './paragraph-properties.js';
import { markerPatch, markerValues, markerSources } from './numbering-draft-state.js';

export function ListEditor({ view = 'basic', fontPage = 'all', onViewChange, list, inherited, bindingLevel, currentStyle, index, onIndexChange, read, tabForm, onTabFormChange, onCommitTabs, draft, fonts, highlights, fontFeaturesSupported, onLevelChange, onListTypeChange, onError, disabled = false }) {
  const kind = numberingKind(list,draft?.levelChanges), snapshot = read.snapshot;
  const delta = draft?.levelChanges?.find(item => item.index === index) || {}, properties = delta.properties || {};
  const textDelta = { ...properties.textNative, ...('highlight' in properties ? {HighLight:properties.highlight} : {}), ...('fontFeatures' in properties ? {FontFeatures:properties.fontFeatures} : {}) };
  const resolvePaint = paint => resolveNativePaint(window.parent,paint);
  const text = paintPropertyState(paintPropertyState(nativePropertyState(snapshot?.nativeText,textDelta),'Color',properties.textPaint,resolvePaint),'Shd',properties.textShading,resolvePaint);
  if (text) text.own = Object.fromEntries(Object.entries({...text.own,...textDelta}).filter(([,value])=>value!=null));
  const paragraph = nativePropertyState(snapshot?.nativeParagraph,properties.paragraphNative);
  const tabs = tabState(snapshot?.nativeTabs,properties.tabChanges);
  const level = {...snapshot,...delta};
  const change = patch => onLevelChange({index,...patch});
  const changeProperties = properties => change({properties});
  const attempt = action => {try {action();return true;}catch(error){onError?.(error.message);return false;}};
  const selectLevel = next => attempt(()=>{onCommitTabs?.();onIndexChange(next);onTabFormChange?.({pending:false,position:null,editor:{position:36,alignment:'Left',leader:'None'}});});
  const selectedStyle = 'styleId' in delta ? delta.styleId : draft?.create && index===bindingLevel ? currentStyle?.id : snapshot?.boundStyleId;
  const selectedReference = snapshot?.styles.find(style=>style.id===selectedStyle)?.reference;
  const priorReference = snapshot?.styles.find(style=>style.id===snapshot.boundStyleId)?.reference;
  const otherOwner = snapshot?.boundStyleId && snapshot.boundStyleId!==selectedStyle && priorReference?.NumId===list?.id && (priorReference.Lvl??0)===index;
  const movingStyle = selectedReference && (selectedReference.NumId!==list?.id || (selectedReference.Lvl??0)!==index);
  const needsReassignment = 'styleId' in delta && selectedStyle!==null && Boolean(otherOwner||movingStyle);
  const numberPosition = (paragraph?.values['Ind.Left']||0)+(paragraph?.values['Ind.FirstLine']||0);
  const independentTab = tabs?.values.find(row=>row.alignment===snapshot.nativeTabs.types.Num) || (tabs?.values.length===1 && ['Left','Center','Right'].some(type=>snapshot.nativeTabs.types[type]===tabs.values[0].alignment) ? tabs.values[0] : undefined);
  const changeStop = points => attempt(()=>{
    if(points*pointToMM<numberPosition-.001)throw Error(t('errors.tabBeforeNumber'));
    const changes=prepareTabForm(snapshot.nativeTabs,properties.tabChanges||[],tabForm)||properties.tabChanges||[];
    const previous=independentTab;
    const leader=Object.keys(snapshot.nativeTabs.leaders).find(key=>snapshot.nativeTabs.leaders[key]===(previous?.leader??snapshot.nativeTabs.leaders.None));
    changeProperties({tabChanges:prepareTabForm(snapshot.nativeTabs,changes,{pending:true,position:previous?.position??null,editor:{position:points,alignment:'Num',leader}})});
    onTabFormChange?.({...tabForm,pending:false,position:null});
  });
  if(view==='font')return <section className="sd-numbering-font-panel" aria-label={t('editor.numberingFont')}><fieldset className="sd-fieldset" disabled={disabled}>{text ? <InheritanceScope enabled={false} presentation="marker"><FontPanel page={fontPage} context="marker" shadingLabel={t('editor.shading.marker')} nativeState={text} values={markerValues(text.values)} sources={markerSources(text.sources)} fonts={fonts} highlights={highlights} themeColors={snapshot.themeColors} fontFeaturesSupported={fontFeaturesSupported} ownFontFeatures={text.own.FontFeatures} inheritedFontFeatures={text.inherited.FontFeatures} onChange={patch=>changeProperties(markerPatch(patch))} /></InheritanceScope> : <p role="alert">{read.error}</p>}</fieldset></section>;
  return <section className="sd-numbering-final" aria-label={t('editor.numbering.settings')} data-list-kind={kind}>
    <fieldset className="sd-fieldset" disabled={disabled}>
      <div className="sd-numbering-final-controls">
          <Island title={t('editor.numbering.levelSettings')} className="sd-numbering-configuration">
            <PropertyRow label={t('panel.list')}><AppSelect label={t('panel.list')} value={inherited?.active ? 'inherited' : kind}
              options={[...(inherited ? [{ value: 'inherited', label: t('editor.numbering.inheritedKind', [inherited.kind === 'hierarchy' ? t('editor.numbering.hierarchy') : t('editor.numbering.simple')]) }] : []), {value:'none',label:t('common.noneFeminine')},{value:'simple',label:t('editor.numbering.simple')},{value:'hierarchy',label:t('editor.numbering.hierarchy')}]} onValueChange={onListTypeChange} /></PropertyRow>
            {inherited?.active && <p className="sd-info">{t('editor.numbering.inheritedLevel', [inherited.level + 1, inherited.name])}</p>}
            {kind!=='none' && !inherited?.active && <PropertyRow label={t('editor.numbering.level')}><div role="group" aria-label={t('editor.numbering.editingLevel')} className="sd-level-buttons" onKeyDown={event=>{
              if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
              event.preventDefault();const levels=kind==='hierarchy'?Array.from({length:9},(_,i)=>i):[index];const position=levels.indexOf(index);const next=event.key==='Home'?0:event.key==='End'?levels.length-1:(position+(['ArrowDown','ArrowRight'].includes(event.key)?1:-1)+levels.length)%levels.length;
              if(selectLevel(levels[next]))event.currentTarget.querySelectorAll('button')[next]?.focus();
            }}>{(kind==='hierarchy'?Array.from({length:9},(_,i)=>i):[index]).map(value=><button type="button" key={value} aria-label={t('editor.numbering.editLevel', [value+1])} aria-pressed={index===value} tabIndex={index===value?0:-1} onClick={()=>selectLevel(value)}>{value+1}</button>)}</div></PropertyRow>}
            {list && !inherited?.active && !snapshot && <p className="sd-info" role="alert">{read.error||t('editor.numbering.loadingLevel')}</p>}
          </Island>
          {list && !inherited?.active && snapshot && <>
            <Island title={t('editor.numbering.levelLink', [index+1])}>
              <PropertyRow label={t('editor.numbering.levelStyle')}><AppSelect label={t('editor.numbering.levelStyleNumber', [index+1])} value={selectedStyle||'__none__'} options={[{value:'__none__',label:t('editor.unlinked')},...snapshot.styles.map(style=>({value:style.id,label:style.name}))]} onValueChange={id=>change({styleId:id==='__none__'?null:id,reassign:false})} /></PropertyRow>
              {needsReassignment && <PropertyRow label={t('editor.numbering.reassociate')}><input type="checkbox" aria-label={t('editor.numbering.reassociateExisting')} checked={Boolean(delta.reassign)} onChange={event=>change({reassign:event.target.checked})} /></PropertyRow>}
            </Island>
            <Island title={t('editor.numbering.formatSequence')}>
              <NumberingPatternFields text={level.text} index={index} format={level.format} onChange={text=>change({text})} showInsert={false} />
              <PropertyRow label={t('editor.font.format')}><AppSelect label={t('editor.numbering.format')} value={level.format} options={numberingOptions(snapshot.formats)} preservedValueLabel={t('editor.numbering.preservedKind', [snapshot.formats.find(f=>f.value===level.format)?.name||level.format])} onValueChange={format=>change({format})} /></PropertyRow>
              <PropertyRow label={t('editor.numbering.start')}><NumericStepper label={t('editor.numbering.levelStart')} value={level.start} unit="" min={0} max={32767} step={1} onValueChange={start=>change({start})} /></PropertyRow>
              <PropertyRow label={t('editor.font')}><Button className="sd-marker-advanced-trigger" onClick={()=>onViewChange?.('font')}>{t('editor.numbering.fontButton')}</Button></PropertyRow>
            </Island>
          </>}
          {list && !inherited?.active && snapshot && <Island title={t('editor.numbering.position')} className="sd-numbering-position">
            <PropertyRow label={t('editor.numbering.alignment')}><AppSelect label={t('editor.numbering.alignment')} value={level.alignment} options={[{value:'left',label:t('editor.align.left')},{value:'center',label:t('editor.align.center')},{value:'right',label:t('editor.align.right')}]} onValueChange={alignment=>change({alignment})} /></PropertyRow>
            <NumberField label={t('editor.numbering.numberAt')} value={mmToPoints(numberPosition)} min={-1584} max={1584} step={.5} onValueChange={value=>changeProperties({paragraphNative:{'Ind.FirstLine':value*pointToMM-(paragraph.values['Ind.Left']||0)}})} />
            <NumberField label={t('editor.numbering.textStart')} value={mmToPoints(paragraph.values['Ind.Left']||0)} min={-1584} max={1584} step={.5} onValueChange={value=>changeProperties({paragraphNative:{'Ind.Left':value*pointToMM,'Ind.FirstLine':numberPosition-value*pointToMM}})} />
            <PropertyRow label={t('editor.numbering.after')}><AppSelect label={t('editor.numbering.after')} value={level.separator} options={[{value:'tab',label:t('editor.tabs.tab')},{value:'space',label:t('editor.space')},{value:'nothing',label:t('editor.numbering.nothing')}]} onValueChange={separator=>change({separator})} /></PropertyRow>
            {level.separator==='tab' && <PropertyRow label={t('editor.numbering.addTabAt')}><NumericStepper label={t('editor.tabs.at')} value={mmToPoints(independentTab?.position??paragraph.values['Ind.Left']??0)} min={0} max={1584} step={.5} unit="pt" onValueChange={changeStop} /></PropertyRow>}
          </Island>}
      </div>
    </fieldset>
  </section>;
}

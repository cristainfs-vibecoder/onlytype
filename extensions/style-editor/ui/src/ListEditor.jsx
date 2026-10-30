import { numberingOptions } from './brazil-authoring.js';
import { useState } from 'react';
import { InheritanceScope } from './shared/components/InheritanceContext.jsx';
import { AppSelect, Toggle, Button } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { Island } from './Island.jsx';
import { FontPanel } from './FontPanel.jsx';
import { MarkerFontBasic } from './MarkerFontBasic.jsx';
import { NumberingPatternFields } from './NumberingPatternFields.jsx';
import { ParagraphPanel } from './ParagraphPanel.jsx';
import { TabsPanel } from './TabsPanel.jsx';
import { BorderPanel } from './BorderPanel.jsx';
import { nativePropertyState } from './native-property-state.js';
import { paintPropertyState, resolveNativePaint } from './paint-state.js';
import { borderState } from './border-state.js';
import { tabState, removeTabChanges, inheritTabChanges, prepareTabForm } from './tabs-state.js';
import { pointToMM, mmToPoints } from './paragraph-properties.js';
import { markerPatch, markerValues, markerSources } from './numbering-draft-state.js';

const tabName = (map, value) => Object.keys(map).find(key => map[key] === value);
const markOwner = state => state && ({ ...state, sources: Object.fromEntries(Object.entries(state.sources).map(([key, source]) => [key, source?.kind === 'self' ? { ...source, owner: 'level' } : source])) });

export const numberingGroups = [['basic', 'Lista e fonte'], ['sequence', 'Sequência e posição'], ['paragraph', 'Parágrafo do nível']];

export function ListEditor({ view: controlledView, onViewChange, showNavigation = true, creation, header, list, bindingLevel, index, onIndexChange, read, tabForm, onTabFormChange, onCommitTabs, draft, fonts, highlights, fontFeaturesSupported, onLevelChange, onError, disabled = false }) {
  const [localView, setLocalView] = useState('basic');
  const view = controlledView ?? localView;
  const [sequencePanel, setSequencePanel] = useState('sequence');
  const [sequencePart, setSequencePart] = useState(0);
  const [levelPanel, setLevelPanel] = useState('paragraph');
  const { editor: tabEditor, position: tabPosition, pending } = tabForm;
  const delta = draft?.levelChanges?.find(item => item.index === index) || {}, properties = delta.properties || {};
  const snapshot = read.snapshot;
  const resolvePaint = paint => resolveNativePaint(window.parent, paint);
  const text = markOwner(paintPropertyState(paintPropertyState(nativePropertyState(snapshot?.nativeText, { ...properties.textNative, ...('highlight' in properties ? { HighLight: properties.highlight } : {}), ...('fontFeatures' in properties ? { FontFeatures: properties.fontFeatures } : {}) }), 'Color', properties.textPaint, resolvePaint), 'Shd', properties.textShading, resolvePaint));
  const paragraph = markOwner(borderState(paintPropertyState(nativePropertyState(snapshot?.nativeParagraph, properties.paragraphNative), 'Shd', properties.paragraphShading, resolvePaint), properties.borderChanges, resolvePaint));
  const tabDraftState = tabState(snapshot?.nativeTabs, properties.tabChanges);
  const tabs = tabDraftState && { ...tabDraftState, values: tabDraftState.values.map(row => ({ ...row, source: row.source?.kind === 'self' ? { ...row.source, owner: 'level' } : row.source })) };
  const level = { ...snapshot, ...delta };
  const selectedStyle = snapshot && ('styleId' in delta ? delta.styleId : snapshot.boundStyleId);
  const selectedReference = snapshot?.styles.find(style => style.id === selectedStyle)?.reference;
  const priorReference = snapshot?.styles.find(style => style.id === snapshot.boundStyleId)?.reference;
  const otherOwner = snapshot?.boundStyleId && snapshot.boundStyleId !== selectedStyle && priorReference?.NumId === list.id && (priorReference.Lvl ?? 0) === index;
  const movingStyle = selectedReference && (selectedReference.NumId !== list?.id || (selectedReference.Lvl ?? 0) !== index);
  const needsReassignment = 'styleId' in delta && selectedStyle !== null && Boolean(otherOwner || movingStyle);
  const change = patch => onLevelChange({ index, ...patch });
  const changeProperties = patch => change({ properties: patch });
  const attempt = action => { try { action(); return true; } catch (error) { onError(error.message); return false; } };
  const selectLevel = next => attempt(() => { onCommitTabs(); onIndexChange(next); onTabFormChange({ pending: false, position: null, editor: { position: 36, alignment: 'Left', leader: 'None' } }); });
  const selectTab = row => attempt(() => { onCommitTabs(); onTabFormChange({ pending: false, position: row.position, editor: { position: mmToPoints(row.position), alignment: tabName(snapshot.nativeTabs.types, row.alignment), leader: tabName(snapshot.nativeTabs.leaders, row.leader) } }); });
  const newTab = () => attempt(() => { onCommitTabs(); onTabFormChange({ pending: false, position: null, editor: { position: 36, alignment: 'Left', leader: 'None' } }); });
  const tabsChanged = operations => { changeProperties({ tabChanges: operations }); onTabFormChange({ ...tabForm, position: null, pending: false }); };
  const numberPosition = (paragraph?.values['Ind.Left'] || 0) + (paragraph?.values['Ind.FirstLine'] || 0);
  // Native GetStopTab also recognises a single ordinary imported stop.
  // Multiple imported stops stay in the contextual editor until one is chosen.
  const independentTab = tabs?.values.find(row => row.alignment === snapshot?.nativeTabs.types.Num) || (tabs?.values.length === 1 && ['Left', 'Center', 'Right'].some(type => snapshot.nativeTabs.types[type] === tabs.values[0].alignment) ? tabs.values[0] : undefined);
  const prepareIndependentTab = () => {
    const changes = prepareTabForm(snapshot.nativeTabs, properties.tabChanges || [], tabForm) || properties.tabChanges || [];
    const rows = tabState(snapshot.nativeTabs, changes).values;
    const from = independentTab?.nativeFrom ?? independentTab?.position;
    const previous = rows.find(row => row.alignment === snapshot.nativeTabs.types.Num) || (from !== undefined && rows.find(row => Math.abs((row.nativeFrom ?? row.position) - from) < .001));
    return { changes, previous };
  };
  const changeIndependentTab = points => attempt(() => {
    if (points * pointToMM < numberPosition - .001) throw Error('A tabulação deve ficar na posição do número ou depois.');
    const { changes, previous } = prepareIndependentTab();
    tabsChanged(prepareTabForm(snapshot.nativeTabs, changes, { pending: true, position: previous?.position ?? null, editor: { position: points, alignment: 'Num', leader: tabName(snapshot.nativeTabs.leaders, previous?.leader ?? snapshot.nativeTabs.leaders.None) } }));
  });
  const removeIndependentTab = () => attempt(() => { const { changes, previous } = prepareIndependentTab(); tabsChanged(previous ? removeTabChanges(snapshot.nativeTabs, changes, previous) : changes); });
  const levelTabs = [['paragraph', 'Parágrafo'], ['tabs', 'Tabulações'], ['borders', 'Bordas'], ['background', 'Fundo']];
  const selectLevelPanel = next => attempt(() => { onCommitTabs(); setLevelPanel(next); });
  const inheritedMarker = key => changeProperties(markerPatch({ [key]: null }));

  const group = view === 'font' ? 'basic' : view;
  const selectView = next => onViewChange ? onViewChange(next) : attempt(() => { onCommitTabs(); setLocalView(next); });
  const levelButtons = <div className="sd-edit-level"><span>Nível {index + 1}</span><div role="group" aria-label="Nível em edição" className="sd-level-buttons" onKeyDown={event => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); const next = event.key === 'Home' ? 0 : event.key === 'End' ? 8 : (index + (event.key === 'ArrowRight' ? 1 : -1) + 9) % 9;
    if (selectLevel(next)) event.currentTarget.querySelectorAll('button')[next]?.focus();
  }}>{Array.from({ length: 9 }, (_, value) => <button type="button" key={value} aria-label={'Editar nível ' + (value + 1)} aria-pressed={index === value} tabIndex={index === value ? 0 : -1} onClick={() => selectLevel(value)}>{value + 1}</button>)}</div></div>;
  const binding = snapshot && <>
    {header}
    <PropertyRow className="sd-level-style" label="Estilo do nível">{draft?.create && index === bindingLevel ? <p className="sd-info">Este nível será vinculado ao estilo em edição.</p> : <AppSelect label={'Estilo do nível ' + (index + 1)} value={selectedStyle || '__none__'} options={[{ value: '__none__', label: 'Sem estilo vinculado' }, ...snapshot.styles.map(style => ({ value: style.id, label: style.name }))]} onValueChange={id => change({ styleId: id === '__none__' ? null : id, reassign: false })} />}</PropertyRow>
    {needsReassignment && <div className="sd-level-reassignment"><p className="sd-info">{otherOwner ? 'O estilo que ocupa este nível perderá esse vínculo. ' : ''}{movingStyle ? 'O estilo escolhido será retirado do nível anterior. ' : ''}As outras propriedades serão mantidas.</p><Toggle label="Reassociar os vínculos existentes" value={Boolean(delta.reassign)} onValueChange={reassign => change({ reassign })} /></div>}
  </>;
  return <section className="sd-panel sd-inline-numbering sd-numbering-concept" role="tabpanel" id="panel-numbering" aria-labelledby={'numbering-group-' + group} data-numbering-view={view}>
    {showNavigation && <div className="sd-numbering-groups" role="tablist" aria-label="Configuração do nível" onKeyDown={event => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); const current = numberingGroups.findIndex(([key]) => key === group), next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (current + (event.key === 'ArrowRight' ? 1 : -1) + 3) % 3;
      if (selectView(numberingGroups[next][0]) !== false) event.currentTarget.querySelectorAll('button')[next]?.focus();
    }}>{numberingGroups.map(([key, label]) => <button key={key} type="button" role="tab" id={'numbering-group-' + key} aria-selected={group === key} aria-controls="panel-numbering" tabIndex={group === key ? 0 : -1} onClick={() => selectView(key)}>{label}</button>)}</div>}
    <fieldset className="sd-fieldset" disabled={disabled}>
      {!list ? <Island title="Lista"><div className="sd-list-header">{header}<div className="sd-list-creation" role="group" aria-label="Criar lista">{creation}</div></div><p className="sd-info">Escolha uma lista ou crie uma nova para configurar os níveis.</p></Island> : !snapshot ? <p className="sd-info" role="alert">{read.error}</p> : <>
          <Island className="sd-concept-levels">
            {levelButtons}
            {view === 'basic' && <div className="sd-concept-format">
              <PropertyRow label="Formato" stacked><AppSelect label="Formato do número" value={level.format} options={numberingOptions(snapshot.formats)} preservedValueLabel={(snapshot.formats.find(format => format.value === level.format)?.name || level.format) + ' · preservado'} onValueChange={format => change({ format })} /></PropertyRow>
              <NumberField label="Início do nível" value={level.start} unit="" min={0} max={32767} step={1} onValueChange={start => change({ start })} />
            </div>}
          </Island>
        {view === 'basic' && <>
          <MarkerFontBasic state={text} fonts={fonts} themeColors={snapshot.themeColors} onChange={changeProperties} advanced={false} onAdvancedChange={() => selectView('font')} />
        </>}
        {view === 'font' && <InheritanceScope presentation="marker"><div id="marker-font-advanced" className="sd-concept-font"><FontPanel context="marker" shadingLabel="Fundo do marcador" nativeState={text} themeColors={snapshot.themeColors} inheritanceEnabled sources={markerSources(text.sources)} onInherit={inheritedMarker} values={markerValues(text.values)} fonts={fonts} highlights={highlights} onChange={patch => changeProperties(markerPatch(patch))} fontFeaturesSupported={fontFeaturesSupported} ownFontFeatures={'fontFeatures' in properties ? properties.fontFeatures : snapshot.nativeText.own.FontFeatures} inheritedFontFeatures={snapshot.nativeText.inherited.FontFeatures} /></div></InheritanceScope>}
        {view === 'sequence' && <>
          <div className="sd-concept-subnav sd-font-tabs" role="tablist" aria-label="Sequência e posição">{[['sequence','Sequência'],['position','Posição e tabulação']].map(([key,label]) => <button key={key} type="button" role="tab" aria-selected={sequencePanel === key} aria-controls="numbering-sequence-panel" id={'numbering-sequence-' + key} onClick={() => setSequencePanel(key)}>{label}</button>)}</div>
          <Island className={'sd-concept-sequence sd-concept-rows ' + (sequencePanel === 'position' ? 'sd-concept-position' : '')}>
            <div id="numbering-sequence-panel" role="tabpanel" aria-labelledby={'numbering-sequence-' + sequencePanel}>
              {sequencePanel === 'sequence' ? sequencePart === 0 ? <>
                {binding}
                <NumberingPatternFields key={index} text={level.text} index={index} format={level.format} onChange={text => change({ text })} />
                <PropertyRow label="Reiniciar"><AppSelect label="Reiniciar numeração" disabled={index === 0 || ['bullet', 'none'].includes(level.format)} value={level.restart} options={[{ value: 0, label: 'Nunca' }, { value: -1, label: 'Após o nível anterior' }, ...Array.from({ length: index }, (_, value) => ({ value: value + 1, label: 'Após o nível ' + (value + 1) }))]} onValueChange={restart => change({ restart })} /></PropertyRow>
              </> : <>
                <Toggle label="Níveis anteriores em decimal" disabled={['bullet', 'none'].includes(level.format)} value={level.legal} onValueChange={legal => change({ legal })} />
                <Toggle label="Início próprio nesta lista" disabled={['bullet', 'none'].includes(level.format)} value={level.startOverride >= 0} onValueChange={enabled => change({ startOverride: enabled ? level.start : -1 })} />
                <NumberField label="Início nesta lista" value={level.startOverride >= 0 ? level.startOverride : level.start} disabled={['bullet', 'none'].includes(level.format) || level.startOverride < 0} unit="" min={0} max={32767} step={1} onValueChange={startOverride => change({ startOverride })} />
              </> : <>
                <PropertyRow label="Alinhamento do número"><AppSelect label="Alinhamento do número" value={level.alignment} options={[{value:'left',label:'Esquerda'},{value:'center',label:'Centro'},{value:'right',label:'Direita'}]} onValueChange={alignment => change({alignment})} /></PropertyRow>
                <NumberField label="Número em" value={mmToPoints(numberPosition)} min={-1584} max={1584} step={.5} onValueChange={value => changeProperties({ paragraphNative: { 'Ind.FirstLine': value * pointToMM - (paragraph.values['Ind.Left'] || 0) } })} />
                <NumberField label="Início do texto" value={mmToPoints(paragraph.values['Ind.Left'] || 0)} min={-1584} max={1584} step={.5} onValueChange={value => changeProperties({ paragraphNative: { 'Ind.Left': value * pointToMM, 'Ind.FirstLine': numberPosition - value * pointToMM } })} />
                <PropertyRow label="Após o número"><AppSelect label="Após o número" value={level.separator} options={[{value:'tab',label:'Tabulação'},{value:'space',label:'Espaço'},{value:'nothing',label:'Nada'}]} onValueChange={separator => change({separator})} /></PropertyRow>
                <Toggle label="Tabulação independente" value={Boolean(independentTab)} disabled={level.separator !== 'tab'} onValueChange={enabled => enabled ? changeIndependentTab(Math.max(0,mmToPoints(numberPosition),mmToPoints(paragraph.values['Ind.Left'] || 0))) : removeIndependentTab()} />
                <NumberField label="Tabulação em" value={mmToPoints(independentTab?.position ?? paragraph.values['Ind.Left'] ?? 0)} disabled={level.separator !== 'tab' || !independentTab} min={0} max={1584} step={.5} onValueChange={changeIndependentTab} />
              </>}
            </div>
          </Island>
          <div className="sd-concept-pager"><div className="sd-list-creation" role="group" aria-label="Criar lista">{creation}</div>{sequencePanel === 'sequence' && <><span>{sequencePart + 1} / 2</span><Button onClick={() => setSequencePart(sequencePart ? 0 : 1)}>{sequencePart ? 'Anterior' : 'Próximo'}</Button></>}</div>
        </>}
        {view === 'paragraph' && <>
          <div className="sd-level-context-tabs sd-font-tabs" role="tablist" aria-label="Parágrafo do nível" onKeyDown={event => {
            if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault(); const current = levelTabs.findIndex(([key]) => key === levelPanel), next = event.key === 'Home' ? 0 : event.key === 'End' ? 3 : (current + (event.key === 'ArrowRight' ? 1 : -1) + 4) % 4;
            if (selectLevelPanel(levelTabs[next][0])) event.currentTarget.querySelectorAll('button')[next]?.focus();
          }}>{levelTabs.map(([key, label]) => <button key={key} id={'level-tab-' + key} type="button" role="tab" aria-controls="level-paragraph-panel" aria-selected={levelPanel === key} tabIndex={levelPanel === key ? 0 : -1} onClick={() => selectLevelPanel(key)}>{label}</button>)}</div>
          <InheritanceScope presentation="level"><div id="level-paragraph-panel" role="tabpanel" aria-labelledby={'level-tab-' + levelPanel}>
            {levelPanel === 'paragraph' ? <ParagraphPanel key={index} state={paragraph} onChange={changeProperties} /> : levelPanel === 'tabs' ? <TabsPanel snapshot={snapshot.nativeTabs} state={tabs} selectedPosition={tabPosition} editor={tabEditor} pending={pending} onSelect={selectTab} onEditorChange={patch => onTabFormChange({ ...tabForm, editor: { ...tabEditor, ...patch }, pending: true })} onConfirm={() => attempt(() => onCommitTabs())} onAdd={() => attempt(() => onCommitTabs(true))} onNew={newTab} onRemove={row => tabsChanged(removeTabChanges(snapshot.nativeTabs, properties.tabChanges || [], row))} onRestore={position => tabsChanged(inheritTabChanges(properties.tabChanges || [], position))} onRestoreAll={() => tabsChanged([{ action: 'inheritAll' }])} onRemoveAll={() => tabsChanged(tabs.values.reduce((operations, row) => removeTabChanges(snapshot.nativeTabs, operations, row), properties.tabChanges || []))} /> : <BorderPanel key={index} state={paragraph} themeColors={snapshot.themeColors} onChange={changeProperties} section={levelPanel} onSectionChange={setLevelPanel} hideTabs />}
          </div></InheritanceScope>
        </>}
      </>}
    </fieldset>
  </section>;
}

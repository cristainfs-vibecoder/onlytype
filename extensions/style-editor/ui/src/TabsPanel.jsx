import { t, getUILanguage } from './shared/i18n/index.js';
import { OriginTooltip } from './shared/components/OriginTooltip.jsx';
import { useInheritanceScope } from './shared/components/InheritanceContext.jsx';
import { LinkRegular } from '@fluentui/react-icons';
import { Island } from './Island.jsx';
import { Menu } from '@base-ui/react/menu';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { sourceLabel } from './character-inheritance.js';
import { mmToPoints } from './paragraph-properties.js';
import { AppSelect, Button } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';

const measureFormatter = new Intl.NumberFormat(getUILanguage(), { maximumFractionDigits: 3 });
const names = { Left: t('editor.align.left'), Center: t('editor.align.center'), Right: t('editor.align.right'), Decimal: t('editor.numbering.decimal'), Bar: t('editor.tabs.bar'), Num: t('editor.numbering'), None: t('editor.tabs.noLeader'), Dot: t('editor.tabs.dots'), Hyphen: t('editor.tabs.dashes'), MiddleDot: t('editor.tabs.middleDot'), Underscore: t('editor.font.underline'), Heavy: t('editor.tabs.importedUnderline') };
const leaderSamples = { None: '', Dot: '· · · · · · ·', Hyphen: '– – – – – –', MiddleDot: '·······', Underscore: '________', Heavy: '________' };
const nativeName = (map, value) => Object.keys(map).find(key => map[key] === value);


export function TabsPanel({ snapshot, state, selectedPosition, editor, pending, onSelect, onEditorChange, onConfirm, onAdd, onNew, onRemove, onRestore, onRestoreAll, onRemoveAll }) {
  const { presentation } = useInheritanceScope();
  if (!snapshot || !state) return <p className="sd-info">{t('errors.nativeTabs')}</p>;
  const selected = state.values.find(row => row.position === selectedPosition);
  const inheritedOrigins = [...new Map(state.values.filter(row => row.source?.kind !== 'self').map(row => [JSON.stringify(row.source), row.source])).values()];
  const tabsSource = snapshot.own !== undefined || state.own ? { kind: 'self' } : inheritedOrigins.length === 1 ? inheritedOrigins[0] : inheritedOrigins.length ? { kind: 'mixed' } : { kind: 'document' };
  const special = selected && !['Left', 'Center', 'Right'].includes(nativeName(snapshot.types, selected.alignment));
  return <div className="sd-tab-columns">
    <Island title={t('editor.tabs.title')} actions={<PropertyOptions functionalMenu label={t('editor.tabs.title')} source={tabsSource} originLabel={tabsSource.kind === 'mixed' ? t('editor.tabs.sources') : undefined} onInherit={onRestoreAll} resetLabel={t('editor.tabs.restoreAll')} menuChildren={<>
        <Menu.Item className="style-item-context-action" onClick={onNew}>{t('editor.tabs.new')}</Menu.Item>
        {presentation !== 'paragraph' && <Menu.Item className="style-item-context-action" disabled={!selected || selected.source?.kind !== 'self'} onClick={() => onRestore(selected)}>{t('editor.tabs.restore')}</Menu.Item>}
        <Menu.Item className="style-item-context-action" disabled={!state.values.length} onClick={onRemoveAll}>{t('editor.tabs.removeAll')}</Menu.Item>
      </>} />} >
      <div className="sd-tab-stop-list" role={state.values.length ? 'listbox' : undefined} aria-label={state.values.length ? t('editor.tabs.stops') : undefined}>
        {state.values.map((row, index) => <OriginTooltip key={row.position} label={t('editor.tabs.stop')} source={row.source}><button type="button" role="option" className="sd-tab-stop" key={row.position} aria-selected={selectedPosition === row.position}
          tabIndex={selectedPosition === row.position || selectedPosition === null && index === 0 ? 0 : -1}
          aria-label={measureFormatter.format(mmToPoints(row.position)) + ' pt, ' + (names[nativeName(snapshot.types, row.alignment)] || t('common.importedFeminine')) + ', ' + (names[nativeName(snapshot.leaders, row.leader)] || t('editor.tabs.importedLeader'))}
          title={sourceLabel(row.source)} onClick={() => onSelect(row)} onKeyDown={event => {
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? state.values.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + state.values.length) % state.values.length;
            const buttons = event.currentTarget.parentElement.querySelectorAll('[role=option]'); onSelect(state.values[next]); buttons[next]?.focus();
          }}>
          <span>{measureFormatter.format(mmToPoints(row.position))}</span><span>pt</span>
          <span className="sd-tab-alignment-label">{names[nativeName(snapshot.types, row.alignment)] || t('common.importedFeminine')}</span>
          <span aria-hidden="true">{presentation !== 'paragraph' && row.source?.kind !== 'self' && <LinkRegular className="sd-inheritance-mark" />}{selectedPosition === row.position ? '✓' : ''}</span>
          <span className="sd-tab-leader-value" aria-hidden="true">{leaderSamples[nativeName(snapshot.leaders, row.leader)] ?? t('common.imported')}</span>
        </button></OriginTooltip>)}
        {!state.values.length && <p className="sd-empty">{t('editor.tabs.noStops')}</p>}
      </div>
      {state.removed.length > 0 && <div className="sd-removed-tabs" aria-label={t('editor.tabs.removed')}><h4>{t('editor.tabs.removed')}</h4>{state.removed.map(row => <div key={row.position}><span>{measureFormatter.format(mmToPoints(row.position))} pt</span><Button onClick={() => onRestore(row.position)}>{t('common.restore')}</Button></div>)}</div>}
    </Island>
    <Island title={t('editor.tabs.edit')}>
      <fieldset className="sd-fieldset" disabled={Boolean(special)}>
        <NumberField label={t('editor.position')} value={editor.position} min={0} max={1584} step={.5} onValueChange={next => onEditorChange({ position: next })} />
        <PropertyRow label={t('editor.alignment')}><AppSelect label={t('editor.tabs.alignment')} value={special ? 'preserved' : editor.alignment} options={[...['Left','Center','Right'].map(value=>({value,label:names[value]})),...(special?[{value:'preserved',label:names[nativeName(snapshot.types,selected.alignment)] || t('common.imported'),disabled:true}]:[])]} onValueChange={alignment=>onEditorChange({alignment})} /></PropertyRow>
        <PropertyRow label={t('editor.shading.fill')}><AppSelect label={t('editor.tabs.leader')} value={editor.leader} options={[...['None','Dot','Hyphen','MiddleDot','Underscore'].map(value=>({value,label:names[value]})),...(editor.leader==='Heavy'?[{value:'Heavy',label:t('editor.tabs.importedUnderline'),disabled:true}]:[])]} onValueChange={leader=>onEditorChange({leader})} /></PropertyRow>
        <div className="sd-tab-edit-actions"><Button variant="primary" disabled={state.values.some(row => Math.abs(row.position - editor.position * 25.4 / 72) < 0.001)} onClick={onAdd || onConfirm}>{t('common.add')}</Button><Button disabled={!selected || !pending} onClick={onConfirm}>{t('common.update')}</Button></div>
      </fieldset>
      <Button className="sd-remove-tab" disabled={!selected} onClick={() => onRemove(selected)}>{t('editor.tabs.remove')}</Button>

    </Island>
  </div>;
}

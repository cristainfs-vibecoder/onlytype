import { OriginTooltip } from './shared/components/OriginTooltip.jsx';
import { useInheritanceScope } from './shared/components/InheritanceContext.jsx';
import { LinkRegular } from '@fluentui/react-icons';
import { TextAlignLeftRegular, TextAlignCenterRegular, TextAlignRightRegular, DismissRegular } from '@fluentui/react-icons';
import { Island } from './Island.jsx';
import { Menu } from '@base-ui/react/menu';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { sourceLabel } from './character-inheritance.js';
import { mmToPoints } from './paragraph-properties.js';
import { Button } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { IconChoiceGroup } from './shared/components/IconChoiceGroup.jsx';

const names = { Left: 'Esquerda', Center: 'Centro', Right: 'Direita', Decimal: 'Decimal', Bar: 'Barra', Num: 'Numeração', None: 'Sem preenchimento', Dot: 'Pontos', Hyphen: 'Hífens', MiddleDot: 'Ponto médio', Underscore: 'Sublinhado', Heavy: 'Sublinhado importado' };
const leaderSamples = { None: '', Dot: '· · · · · · ·', Hyphen: '– – – – – –', MiddleDot: '·······', Underscore: '________', Heavy: '________' };
const nativeName = (map, value) => Object.keys(map).find(key => map[key] === value);
const leaderIcon = kind => function LeaderIcon() {
  const index = { None: 0, Dot: 1, Hyphen: 2, MiddleDot: 1, Underscore: 3 }[kind];
  return <span aria-hidden="true" className={'sd-tab-leader-glyph leader-' + kind} style={{ maskImage: 'url(/sdkjs-plugins/local-style-editor/font-glyphs/leader-' + index + '.svg)' }} />;
};

export function TabsPanel({ snapshot, state, selectedPosition, editor, pending, onSelect, onEditorChange, onConfirm, onAdd, onNew, onRemove, onRestore, onRestoreAll, onRemoveAll }) {
  const { presentation } = useInheritanceScope();
  if (!snapshot || !state) return <p className="sd-info">As propriedades nativas de tabulação não estão disponíveis nesta versão.</p>;
  const selected = state.values.find(row => row.position === selectedPosition);
  const inheritedOrigins = [...new Map(state.values.filter(row => row.source?.kind !== 'self').map(row => [JSON.stringify(row.source), row.source])).values()];
  const tabsSource = snapshot.own !== undefined || state.own ? { kind: 'self' } : inheritedOrigins.length === 1 ? inheritedOrigins[0] : inheritedOrigins.length ? { kind: 'mixed' } : { kind: 'document' };
  const special = selected && !['Left', 'Center', 'Right'].includes(nativeName(snapshot.types, selected.alignment));
  return <div className="sd-tab-columns">
    <Island title="Paradas" actions={<PropertyOptions functionalMenu label="Paradas" source={tabsSource} originLabel={tabsSource.kind === 'mixed' ? 'Origens nas paradas' : undefined} onInherit={onRestoreAll} resetLabel="Restaurar todas" menuChildren={<>
        <Menu.Item className="style-item-context-action" onClick={onNew}>Nova parada</Menu.Item>
        {presentation !== 'paragraph' && <Menu.Item className="style-item-context-action" disabled={!selected || selected.source?.kind !== 'self'} onClick={() => onRestore(selected)}>Restaurar parada</Menu.Item>}
        <Menu.Item className="style-item-context-action" disabled={!state.values.length} onClick={onRemoveAll}>Remover todas</Menu.Item>
      </>} />} >
      <div className="sd-tab-stop-list" role="listbox" aria-label="Paradas de tabulação">
        {state.values.map((row, index) => <OriginTooltip key={row.position} label="Parada de tabulação" source={row.source}><button type="button" role="option" className="sd-tab-stop" key={row.position} aria-selected={selectedPosition === row.position}
          tabIndex={selectedPosition === row.position || selectedPosition === null && index === 0 ? 0 : -1}
          aria-label={new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(mmToPoints(row.position)) + ' pt, ' + (names[nativeName(snapshot.types, row.alignment)] || 'Importada') + ', ' + (names[nativeName(snapshot.leaders, row.leader)] || 'Preenchimento importado')}
          title={sourceLabel(row.source)} onClick={() => onSelect(row)} onKeyDown={event => {
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? state.values.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + state.values.length) % state.values.length;
            const buttons = event.currentTarget.parentElement.querySelectorAll('[role=option]'); onSelect(state.values[next]); buttons[next]?.focus();
          }}>
          <span>{new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(mmToPoints(row.position))}</span><span>pt</span>
          <span className="sd-tab-alignment-label">{names[nativeName(snapshot.types, row.alignment)] || 'Importada'}</span>
          <span aria-hidden="true">{presentation !== 'paragraph' && row.source?.kind !== 'self' && <LinkRegular className="sd-inheritance-mark" />}{selectedPosition === row.position ? '✓' : ''}</span>
          <span className="sd-tab-leader-value" aria-hidden="true">{leaderSamples[nativeName(snapshot.leaders, row.leader)] ?? 'Importado'}</span>
        </button></OriginTooltip>)}
        {!state.values.length && <p className="sd-empty">Nenhuma parada</p>}
      </div>
      {state.removed.length > 0 && <div className="sd-removed-tabs" aria-label="Paradas removidas"><h4>Paradas removidas</h4>{state.removed.map(row => <div key={row.position}><span>{new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(mmToPoints(row.position))} pt</span><Button onClick={() => onRestore(row.position)}>Restaurar</Button></div>)}</div>}
    </Island>
    <Island title="Editar parada">
      <fieldset className="sd-fieldset" disabled={Boolean(special)}>
        <NumberField label="Posição" value={editor.position} min={0} max={1584} step={.5} onValueChange={next => onEditorChange({ position: next })} />
        <PropertyRow label="Alinhamento">{special ? <span>{names[nativeName(snapshot.types, selected.alignment)] || 'Importado'}</span> : <IconChoiceGroup label="Alinhamento da tabulação" value={editor.alignment} options={[
          { value: 'Left', label: 'Esquerda', icon: TextAlignLeftRegular }, { value: 'Center', label: 'Centro', icon: TextAlignCenterRegular }, { value: 'Right', label: 'Direita', icon: TextAlignRightRegular },
        ]} onValueChange={next => onEditorChange({ alignment: next })} />}</PropertyRow>
        <PropertyRow label="Preenchimento"><IconChoiceGroup label="Preenchimento da tabulação" tooltip value={editor.leader} options={['None', 'Dot', 'Hyphen', 'MiddleDot', 'Underscore'].map(value => ({ value, label: names[value], icon: leaderIcon(value) }))} onValueChange={next => onEditorChange({ leader: next })} />
          {editor.leader === 'Heavy' && <span className="sd-imported-value">Sublinhado importado</span>}
        </PropertyRow>
        <div className="sd-tab-edit-actions"><Button variant="primary" disabled={state.values.some(row => Math.abs(row.position - editor.position * 25.4 / 72) < 0.001)} onClick={onAdd || onConfirm}>Adicionar</Button><Button disabled={!selected || !pending} onClick={onConfirm}>Atualizar</Button></div>
      </fieldset>
      <Button className="sd-remove-tab" disabled={!selected} onClick={() => onRemove(selected)}>Remover parada</Button>

    </Island>
  </div>;
}

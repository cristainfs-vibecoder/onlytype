/* Origem: SuperDoc/prototypes/editor-de-estilos/src/ListEditor.jsx; cópia local para o ONLYOFFICE. */
import { useEffect, useState } from 'react';
import { Tabs } from '@base-ui/react';
import { AppSelect, Button } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { Island } from './Island.jsx';

const formats = [['decimal', '1, 2, 3'], ['lowerLetter', 'a, b, c'], ['upperLetter', 'A, B, C'], ['lowerRoman', 'i, ii, iii'], ['upperRoman', 'I, II, III']];
const markerFonts = [['inherit', 'Igual ao texto'], ['Minion 3', 'Minion 3'], ['Arial', 'Arial'], ['Georgia', 'Georgia'], ['Times New Roman', 'Times New Roman']];
const options = pairs => pairs.map(([value, label]) => ({ value, label, disabled: value === 'inherit' }));

/** Numeração da SD-004 dentro da aba: Estrutura à esquerda, nível à direita. */
export function ListEditor({ header, name, levels, baseline, initialLevel, family, counter, onChange, onSave, onReset }) {
  const [level, setLevel] = useState(initialLevel);
  const [section, setSection] = useState('numbering');
  useEffect(() => setLevel(initialLevel), [initialLevel]);
  if (!levels) return <div className="sd-columns">{header}</div>;

  const current = levels[level];
  const dirty = JSON.stringify(levels) !== JSON.stringify(baseline);
  const change = (key, value) => onChange(levels.map((item, i) => i === level ? { ...item, [key]: value } : item));
  const suffix = current.listText.match(/%[1-9]([^%]*)$/)?.[1] ?? '';
  const composition = (current.listText.match(/%[1-9]/g)?.length ?? 0) > 1 ? 'full' : 'current';
  const pattern = (mode, ending) => Array.from({ length: mode === 'full' ? level + 1 : 1 }, (_, i) => '%' + (mode === 'full' ? i + 1 : level + 1)).join('.') + ending;
  const marker = (index, offset = 0) => levels[index].listText.replace(/%([1-9])/g, (_, n) =>
    counter(Number(levels[Number(n) - 1].listStart) + (Number(n) - 1 === index ? offset : 0), levels[Number(n) - 1].listFormat));
  const choose = (label, key, choices, disabled = false) => <PropertyRow label={label}>
    <AppSelect label={label} className="sd-wide" value={current[key]} disabled={disabled} options={options(choices)} onValueChange={value => change(key, value)} />
  </PropertyRow>;
  const markerAt = current.listLeft - current.listHanging;

  return <div className="sd-columns is-start">
      {header}
      <Island title={'Nível ' + (level + 1)} className="sd-span-rows">
        <Tabs.Root className="numbering-level-tabs" value={section} onValueChange={setSection}>
          <Tabs.List className="numbering-level-tab-list typography-tab-list" aria-label="Propriedades do nível">
            <Tabs.Tab className="typography-tab" value="numbering">Numeração</Tabs.Tab>
            <Tabs.Tab className="typography-tab" value="after" title="Depois do marcador">Depois</Tabs.Tab>
            <Tabs.Tab className="typography-tab" value="font" title="Tipografia do número">Tipografia</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel className="sd-level-panel" value="numbering">
            {current.formatEditable && current.listText.includes('%') ? <>
              {choose('Formato', 'listFormat', formats)}
              <PropertyRow label="Sufixo">
                <input className="sd-text-input sd-compact-input" aria-label="Sufixo" maxLength={8} value={suffix} onChange={e => change('listText', pattern(composition, e.target.value))} />
              </PropertyRow>
              <PropertyRow label="Composição">
                <AppSelect label="Composição do número" className="sd-wide" value={composition} disabled={level === 0}
                  options={options([['full', 'Todos os níveis'], ['current', 'Somente este nível']])} onValueChange={value => change('listText', pattern(value, suffix))} />
              </PropertyRow>
            </> : current.formatEditable ? <PropertyRow label="Marcador">
              <input className="sd-text-input sd-compact-input" aria-label="Marcador" maxLength={4} value={current.listText} onChange={e => change('listText', e.target.value || '•')} />
            </PropertyRow> : null}
            {choose('Reiniciar após', 'restart', level === 0 ? [['never', 'Não reiniciar']] : [['parent', 'Nível anterior'], ['never', 'Não reiniciar']])}
            <NumberField label="Iniciar em" unit={null} min={1} max={9999} value={current.listStart} onValueChange={value => change('listStart', value)} />
          </Tabs.Panel>
          <Tabs.Panel className="sd-level-panel" value="after">
            {choose('Separação', 'separator', [['tab', 'Tabulação'], ['space', 'Espaço'], ['nothing', 'Nada']])}
            {current.formatEditable && choose('Alinhamento', 'alignment', [['left', 'À esquerda'], ['center', 'Centralizado'], ['right', 'À direita']])}
            <NumberField label="Marcador em" min={0} max={current.listLeft} step={.5} value={markerAt}
              onValueChange={value => change('listHanging', current.listLeft - value)} />
            <NumberField label="Texto em" min={Math.max(0, markerAt)} max={720} step={.5} value={current.listLeft}
              onValueChange={value => onChange(levels.map((item, i) => i === level ? { ...item, listLeft: value, listHanging: value - markerAt } : item))} />
          </Tabs.Panel>
          <Tabs.Panel className="sd-level-panel" value="font">
            {choose('Fonte do número', 'markerFont', markerFonts)}
          </Tabs.Panel>
        </Tabs.Root>

        <div className="sd-list-preview" aria-label="Prévia da lista">
          {[0, 1, 2].map(offset => {
            const restarted = level > 0 && offset === 2;
            return <div key={offset} className={restarted ? 'is-restart' : ''} style={{ paddingLeft: Math.min(current.listLeft, 100) + 'pt' }}>
              <span style={{ display: 'inline-block', width: current.separator === 'tab' ? Math.max(0, current.listHanging) + 'pt' : undefined, whiteSpace: 'pre', textAlign: current.alignment, fontFamily: current.markerFont === 'inherit' ? family : current.markerFont }}>
                {marker(level, restarted && current.restart === 'parent' ? 0 : offset)}{current.separator === 'space' ? ' ' : ''}
              </span>
              <span>{['Primeiro item', 'Segundo item', 'Terceiro item'][offset]}</span>
            </div>;
          })}
        </div>

        <div className="sd-row-actions sd-list-actions">
          <span role="status">{dirty ? 'Alterações na lista' : ''}</span>
          <Button disabled={!dirty} onClick={onReset}>Descartar</Button>
          <Button disabled={!dirty} onClick={() => onSave(levels)}>Atualizar lista</Button>
        </div>
      </Island>
      <Island title="Estrutura" className="sd-structure">
        <div className="numbering-structure-list" role="group" aria-label={'Níveis: ' + name}>
          {levels.map((item, i) => <button type="button" key={i} className={`numbering-structure-row ${level === i ? 'is-current' : ''}`}
            aria-pressed={level === i} onClick={() => setLevel(i)}>
            <span className="numbering-structure-marker" aria-hidden="true">{marker(i)}</span>
            <span>Nível {i + 1}</span>
          </button>)}
        </div>
      </Island>
  </div>;
}

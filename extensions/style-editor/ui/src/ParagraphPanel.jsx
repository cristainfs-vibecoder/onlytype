import { OriginTooltip } from './shared/components/OriginTooltip.jsx';
import { Menu } from '@base-ui/react/menu';
import { TextAlignLeftRegular, TextAlignCenterRegular, TextAlignRightRegular, TextAlignJustifyRegular } from '@fluentui/react-icons';
import { Island } from './Island.jsx';
import { pointToMM, mmToPoints, spacingDelta, spacingInUnit, generalMeasurementUnit } from './paragraph-properties.js';
import { AppSelect, Button, NumericStepper, Toggle } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { PropertyContext } from './shared/components/PropertyContext.jsx';
import { IconChoiceGroup } from './shared/components/IconChoiceGroup.jsx';

function ParagraphSpacing({ side, label, state, onChange, unit, disabled = false }) {
  const path = 'Spacing.' + side;
  const measured = spacingInUnit(state.values, side, unit);
  const displayValue = unit === 'pt' ? measured : Number(measured.toFixed(2));
  const automatic = Boolean(state.values[path + 'AutoSpacing']);
  const paths = [path, path + 'Lines', path + 'AutoSpacing'];
  const source = paths.map(key => state.sources[key]).find(item => item?.kind === 'self') || state.sources[path];
  const inheritance = { label: 'Espaçamento ' + label.toLocaleLowerCase('pt-BR'), scopeLabel: 'Espaçamento ' + label.toLocaleLowerCase('pt-BR'), source, inheritedSource: state.inheritedSources[path], onInherit: () => onChange(Object.fromEntries(paths.map(key => [key, null]))) };
  return <PropertyContext allowParagraph disabled={disabled} {...inheritance}><div className="sd-spacing-row"><span>{label}</span>
    <OriginTooltip label={'Espaço ' + label.toLocaleLowerCase('pt-BR') + ' automático'} source={state.sources[path + 'AutoSpacing']}><Button aria-label={'Espaço ' + label.toLocaleLowerCase('pt-BR') + ' automático'} aria-pressed={automatic} disabled={disabled} onClick={() => onChange({ [path + 'AutoSpacing']: !automatic })}>Auto</Button></OriginTooltip>
    <NumericStepper inheritance={inheritance} label={'Espaço ' + label.toLocaleLowerCase('pt-BR')} value={displayValue} unit={unit === 'inch' ? 'pol' : unit} min={0} max={unit === 'cm' ? 55.88 : unit === 'inch' ? 22 : 1584} step={unit === 'pt' ? .5 : .01} disabled={automatic || disabled} onValueChange={next => onChange(spacingDelta(side, next, unit))} />
  </div></PropertyContext>;
}

export function ParagraphPanel({ state, onChange, styleRule, styleRuleState, onStyleRuleChange, spacingRule, spacingRuleState, onSpacingRuleChange, spacingUnit = generalMeasurementUnit(typeof window === 'undefined' ? null : window.parent) }) {
  if (!state) return <p className="sd-info">As propriedades nativas de parágrafo não estão disponíveis nesta versão.</p>;
  const update = patch => onChange({ paragraphNative: patch });
  const field = (path, label, children) => <PropertyContext allowParagraph label={label} source={state.sources[path]} inheritedSource={state.inheritedSources[path]} onInherit={() => update({ [path]: null })}>{children}</PropertyContext>;
  const toggle = (path, label, help) => field(path, label, <div title={help}><Toggle label={label} value={Boolean(state.values[path])} onValueChange={next => update({ [path]: next })} /></div>);
  const indent = (path, label) => field(path, label, <NumberField label={label} value={mmToPoints(state.values[path] ?? 0)} min={-1584} max={1584} step={.5} onValueChange={next => update({ [path]: next * pointToMM })} />);
  const rule = state.values['Spacing.LineRule'] ?? 1;
  return <div className="sd-paragraph-columns">
    <div className="sd-paragraph-column">
      <Island title="Alinhamento e recuos" className="sd-paragraph-indents">
        {field('Jc', 'Alinhamento', <PropertyRow label="Alinhamento"><IconChoiceGroup label="Alinhamento" value={state.values.Jc ?? 1} options={[
          { value: 1, label: 'Esquerda', icon: TextAlignLeftRegular }, { value: 2, label: 'Centro', icon: TextAlignCenterRegular }, { value: 0, label: 'Direita', icon: TextAlignRightRegular }, { value: 3, label: 'Justificado', icon: TextAlignJustifyRegular },
        ]} onValueChange={next => update({ Jc: next })} /></PropertyRow>)}
        {indent('Ind.Left', 'À esquerda')}{indent('Ind.Right', 'À direita')}{indent('Ind.FirstLine', 'Primeira linha')}

      </Island>
      <Island title="Espaçamento" className="sd-paragraph-spacing">
        <ParagraphSpacing side="Before" label="Antes" state={state} onChange={update} unit={spacingUnit} />
        <ParagraphSpacing side="After" label="Depois" disabled={spacingRule} state={state} onChange={update} unit={spacingUnit} />
        {<PropertyContext allowParagraph label="Entre linhas" source={['Spacing.Line', 'Spacing.LineRule'].map(path => state.sources[path]).find(source => source?.kind === 'self') || state.sources['Spacing.LineRule']} inheritedSource={state.inheritedSources['Spacing.LineRule']} onInherit={() => update({ 'Spacing.Line': null, 'Spacing.LineRule': null })}> <div className="sd-line-spacing">
          <AppSelect label="Entre linhas" value={rule} options={[{ value: 1, label: 'Múltiplos' }, { value: 2, label: 'Exatamente' }, { value: 0, label: 'Pelo menos' }]}
            onValueChange={next => update({ 'Spacing.LineRule': next, 'Spacing.Line': next === 1 ? 1.15 : 12 * pointToMM })} />
          <NumericStepper label="Medida entre linhas" value={rule === 1 ? state.values['Spacing.Line'] : mmToPoints(state.values['Spacing.Line'] ?? 0)} unit={rule === 1 ? '×' : 'pt'} min={.05} max={rule === 1 ? 132 : 1584} step={rule === 1 ? .05 : .5} onValueChange={next => update({ 'Spacing.Line': rule === 1 ? next : next * pointToMM })} />
        </div></PropertyContext>}
      </Island>
      <Island title="Estrutura" className="sd-paragraph-outline"><PropertyOptions functionalMenu actions={[]} menuChildren={<Menu.Item className="style-item-context-action" disabled={state.sources.OutlineLvl?.kind !== 'self'} onClick={() => update({ OutlineLvl: null })}>Restaurar nível do estilo base</Menu.Item>} label="Nível estrutural" source={state.sources.OutlineLvl} inheritedSource={state.inheritedSources.OutlineLvl} onInherit={() => update({ OutlineLvl: null })} resetLabel="Restaurar nível do estilo base"> <PropertyRow label="Nível estrutural"><AppSelect label="Nível estrutural" value={state.values.OutlineLvl ?? 9} options={[{ value: 9, label: 'Corpo do texto' }, ...Array.from({ length: 9 }, (_, index) => ({ value: index, label: 'Nível ' + (index + 1) }))]} onValueChange={next => update({ OutlineLvl: next })} /></PropertyRow></PropertyOptions></Island>
    </div>
    <div className="sd-paragraph-column">
      <Island title="Quebras e fluxos" className="sd-paragraph-flow">
        {toggle('KeepNext', 'Manter com o próximo')}{toggle('KeepLines', 'Manter linhas juntas')}{toggle('WidowControl', 'Controlar viúvas e órfãs')}{toggle('PageBreakBefore', 'Quebra de página antes')}{toggle('SuppressAutoHyphens', 'Não hifenizar', 'Suprime a hifenização automática neste estilo. Desligado só permite hifenizar se a opção geral estiver ativa.')}{toggle('SuppressLineNumbers', 'Suprimir números de linha')}
      </Island>
      <Island title="Avançado" className="sd-paragraph-advanced">
        {styleRule !== undefined && <PropertyContext allowParagraph label="Próximo parágrafo sem recuo na primeira linha" source={styleRuleState?.source} inheritedSource={styleRuleState?.inheritedSource} onInherit={() => onStyleRuleChange(null)}><div title="O próximo parágrafo mantém seu estilo e não recebe recuo na primeira linha."><Toggle label="Próximo sem recuo inicial" value={styleRule} onValueChange={onStyleRuleChange} /></div></PropertyContext>}
        {toggle('ContextualSpacing', 'Não espaçar mesmo estilo', 'Não espaçar parágrafos do mesmo estilo')}
        {spacingRule !== undefined && <PropertyContext allowParagraph label="Ignorar espaçamento seguinte" source={spacingRuleState?.source} inheritedSource={spacingRuleState?.inheritedSource} onInherit={() => onSpacingRuleChange(null)}><div title="Ignora o espaço depois deste parágrafo e antes do próximo, preservando as medidas configuradas."><Toggle label="Ignorar espaçamento seguinte" value={spacingRule} onValueChange={onSpacingRuleChange} /></div></PropertyContext>}
        {['OpticalMarginAlignment','ParagraphComposer'].map((path,index)=><div key={path} title={path in state.values ? (index ? 'Otimiza as quebras de linha e a distribuição dos espaços entre palavras em conjunto.' : 'Ajusta opticamente as margens, independentemente da composição global.') : 'Recurso indisponível ou configuração do documento incompatível com esta versão.'}>{field(path,index ? 'Composição global' : 'Alinhamento ótico',<Toggle label={index ? 'Composição global' : 'Alinhamento ótico'} value={Boolean(state.values[path])} disabled={!(path in state.values)} onValueChange={next=>update({[path]:next})} />)}</div>)}

      </Island>

    </div>

  </div>;
}

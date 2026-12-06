import { Island } from './Island.jsx';
import { pointToMM, mmToPoints, spacingDelta, spacingInUnit, generalMeasurementUnit } from './paragraph-properties.js';
import { AppSelect, NumericStepper, Toggle } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyContext } from './shared/components/PropertyContext.jsx';
import { InheritanceScope } from './shared/components/InheritanceContext.jsx';
import { lastLineProfile, encodeLastLineProfile, lastLineError } from './last-line-profile.js';
import { balanceLinesProfile, encodeBalanceLines, balanceLinesAvailable, balanceLinesUnavailable } from './balance-lines-profile.js';

function ParagraphSpacing({ side, label, state, onChange, unit, disabled = false }) {
  const path = 'Spacing.' + side;
  const measured = spacingInUnit(state.values, side, unit);
  const displayValue = unit === 'pt' ? measured : Number(measured.toFixed(2));
  const automatic = Boolean(state.values[path + 'AutoSpacing']);
  const paths = [path, path + 'Lines', path + 'AutoSpacing'];
  const source = paths.map(key => state.sources[key]).find(item => item?.kind === 'self') || state.sources[path];
  const inheritance = { label: 'Espaçamento ' + label.toLocaleLowerCase('pt-BR'), scopeLabel: 'Espaçamento ' + label.toLocaleLowerCase('pt-BR'), source, inheritedSource: state.inheritedSources[path], onInherit: () => onChange(Object.fromEntries(paths.map(key => [key, null]))) };
  return <PropertyContext allowParagraph disabled={disabled} {...inheritance}>
    <PropertyRow label={label + ' automático'}><input type="checkbox" aria-label={'Espaço ' + label.toLocaleLowerCase('pt-BR') + ' automático'} checked={automatic} disabled={disabled} onChange={event => onChange({ [path + 'AutoSpacing']: event.target.checked })} /></PropertyRow>
    <PropertyRow label={label}><NumericStepper inheritance={inheritance} label={'Espaço ' + label.toLocaleLowerCase('pt-BR')} value={displayValue} unit={unit === 'inch' ? 'pol' : unit} min={0} max={unit === 'cm' ? 55.88 : unit === 'inch' ? 22 : 1584} step={unit === 'pt' ? .5 : .01} disabled={automatic || disabled} onValueChange={next => onChange(spacingDelta(side, next, unit))} /></PropertyRow>
  </PropertyContext>;
}

function LastLinePanel({ value, draft, onChange }) {
  const profile = draft || lastLineProfile(value);
  const disabled = value === undefined;
  const error = lastLineError(profile);
  const fields = [
    ['words', 'Máximo de palavras na última linha', '', 1, 999],
    ['min', 'Redução mínima entre caracteres', 'pt', .1, 20],
    ['max', 'Redução máxima entre caracteres', 'pt', .1, 20],
  ];
  const change = patch => onChange({ ...profile, ...patch });
  return <Island title="Última linha" className="sd-last-line">
    <Toggle label="Ajustar última linha" disabled={disabled} value={profile.enabled} onValueChange={enabled => change({ enabled })} />
    {fields.map(([key, label, unit, min, max]) => {
      const scale = unit ? 10 : 1;
      const invalid = key === 'min' && Boolean(error);
      return <PropertyRow key={key} label={label} className={invalid ? 'sd-last-line-invalid' : ''}>
        <NumericStepper label={label} value={profile[key] / scale} unit={unit} min={min} max={max} step={1 / scale} snapToStep
          disabled={disabled || !profile.enabled} invalid={invalid} describedBy={invalid ? 'sd-last-line-error' : undefined}
          onValueChange={value => change({ [key]: Math.round(value * scale) })} />
      </PropertyRow>;
    })}
    {error && <PropertyRow label="" className="sd-last-line-error-row"><p id="sd-last-line-error" className="sd-field-error" role="alert">{error}</p></PropertyRow>}
  </Island>;
}

function PercentField({ label, value, max, disabled, onChange }) {
  return <PropertyRow label={label}><NumericStepper label={label} value={value} unit="%" min={0} max={max}
    step={1} snapToStep disabled={disabled} onValueChange={onChange} /></PropertyRow>;
}

function BalanceLinesPanel({ state, update }) {
  const profile = balanceLinesProfile(state.values.BalanceLines);
  const note = balanceLinesUnavailable(state.values);
  const disabled = !balanceLinesAvailable(state.values);
  const change = patch => {
    const value = encodeBalanceLines({ ...profile, ...patch });
    if (value !== null) update({ BalanceLines: value });
  };
  return <PropertyContext allowParagraph label="Equilibrar linhas" source={state.sources.BalanceLines}
    inheritedSource={state.inheritedSources.BalanceLines} disabled={disabled} onInherit={() => update({ BalanceLines: null })}>
    <Island title="Linhas equilibradas" className="sd-last-line">
      <Toggle label="Equilibrar linhas" value={profile.enabled} disabled={disabled} onValueChange={enabled => change({ enabled })} />
      <PropertyRow label="Forma"><AppSelect label="Forma" value={profile.shape} disabled={disabled || !profile.enabled}
        options={[{ value: 0, label: 'Linhas iguais' }, { value: 1, label: 'Primeira mais curta' }, { value: 2, label: 'Primeira mais longa' }]}
        onValueChange={shape => change({ shape })} /></PropertyRow>
      <Toggle label="Evitar palavra curta no fim da linha" value={profile.avoidShort} disabled={disabled || !profile.enabled} onValueChange={avoidShort => change({ avoidShort })} />
      <PropertyRow label="Máximo de linhas"><NumericStepper label="Máximo de linhas" value={profile.maxLines} unit="" min={2} max={10} step={1} snapToStep
        disabled={disabled || !profile.enabled} onValueChange={maxLines => change({ maxLines: Math.min(10, Math.max(2, Math.round(maxLines))) })} /></PropertyRow>
      {note && <p className="sd-info">{note}</p>}
    </Island>
  </PropertyContext>;
}

function OpticalPanel({ state, update }) {
  const supported = 'OpticalIntensity' in state.values && 'OpticalMarginAlignment' in state.values;
  const value = state.values.OpticalIntensity ?? 40803;
  const margins = Boolean(state.values.OpticalMarginAlignment);
  const flags = margins ? value & 3 : 0;
  const punctuation = (value >> 2) % 101;
  const letters = Math.floor((value >> 2) / 101);
  const change = (p, l, enabled) => update({ OpticalMarginAlignment: true, OpticalIntensity: (p + 101 * l) * 4 + enabled });
  const source = state.sources.OpticalMarginAlignment?.kind === 'self' ? state.sources.OpticalMarginAlignment : state.sources.OpticalIntensity;
  return <Island title="Ajustes nas margens">
    <PropertyContext allowParagraph label="Alinhamento óptico" source={source} disabled={!supported}
      inheritedSource={state.inheritedSources.OpticalIntensity}
      onInherit={() => update({ OpticalMarginAlignment: null, OpticalIntensity: null })}>
      <Toggle label="Pontuação nas margens" value={Boolean(flags & 1)} disabled={!supported}
        onValueChange={enabled => change(punctuation, letters, (flags & 2) | Number(enabled))} />
      <PercentField label="Intensidade da pontuação" value={punctuation} max={100} disabled={!supported || !(flags & 1)}
        onChange={next => change(next, letters, flags)} />
      <Toggle label="Letras nas margens" value={Boolean(flags & 2)} disabled={!supported}
        onValueChange={enabled => change(punctuation, letters, (flags & 1) | (enabled ? 2 : 0))} />
      <PercentField label="Intensidade das letras" value={letters} max={100} disabled={!supported || !(flags & 2)}
        onChange={next => change(punctuation, next, flags)} />
    </PropertyContext>
  </Island>;
}

function Redistribution({ state, update }) {
  const value = state.values.SpaceRedistribution ?? 21;
  const enabled = Boolean(value & 1);
  const disabled = !state.values.ParagraphComposer || !('SpaceRedistribution' in state.values);
  return <PropertyContext allowParagraph label="Reduzir rios de branco" source={state.sources.SpaceRedistribution}
    inheritedSource={state.inheritedSources.SpaceRedistribution} onInherit={() => update({ SpaceRedistribution: null })}>
    <Toggle label="Reduzir rios de branco" value={enabled} disabled={disabled}
      onValueChange={next => update({ SpaceRedistribution: (value & ~1) | Number(next) })} />
    <PercentField label="Redistribuição máxima entre palavras" value={value >> 1} max={10} disabled={disabled || !enabled}
      onChange={next => update({ SpaceRedistribution: next * 2 + 1 })} />
  </PropertyContext>;
}

function WidthAdjustment({ state, update }) {
  const path = 'ComposerWidthAdjustment';
  const label = 'Ajustar largura das letras';
  const value = state.values[path] ?? 8;
  const enabled = Boolean(value & 1);
  const disabled = !state.values.ParagraphComposer || !(path in state.values);
  const save = next => update({ [path]: next });
  return <PropertyContext allowParagraph label={label} source={state.sources[path]}
    inheritedSource={state.inheritedSources[path]} onInherit={() => save(null)}>
    <div title={disabled ? 'Requer Otimizar quebras de linha.' : 'Estreita ou alarga as letras nas linhas justificadas.'}>
      <Toggle label={label} value={enabled} disabled={disabled} onValueChange={next => save((value & ~1) | Number(next))} />
    </div>
    <PropertyRow label="Ajuste máximo">
      <NumericStepper label="Ajuste máximo" value={(value >> 1) / 2} unit="%" min={0.5} max={2}
        step={0.5} snapToStep disabled={disabled || !enabled} onValueChange={next => save(Math.round(next * 2) * 2 + 1)} />
    </PropertyRow>
  </PropertyContext>;
}

export function ParagraphPanel({ state, onChange, styleRule, styleRuleState, onStyleRuleChange, spacingRule, spacingRuleState, onSpacingRuleChange, lastLineDraft, onLastLineChange, section = 'all', spacingUnit = generalMeasurementUnit(typeof window === 'undefined' ? null : window.parent) }) {
  if (!state) return <p className="sd-info">As propriedades nativas de parágrafo não estão disponíveis nesta versão.</p>;
  const update = patch => onChange({ paragraphNative: patch });
  const field = (path, label, children) => <PropertyContext allowParagraph label={label} source={state.sources[path]} inheritedSource={state.inheritedSources[path]} onInherit={() => update({ [path]: null })}>{children}</PropertyContext>;
  const toggle = (path, label, help) => field(path, label, <div title={help}><Toggle label={label} value={Boolean(state.values[path])} onValueChange={next => update({ [path]: next })} /></div>);
  const indent = (path, label) => field(path, label, <NumberField label={label} value={mmToPoints(state.values[path] ?? 0)} min={-1584} max={1584} step={.5} onValueChange={next => update({ [path]: next * pointToMM })} />);
  const rule = state.values['Spacing.LineRule'] ?? 1;
  const show = name => section === 'all' || section === name;
  const composition = (path, label, help) => {
    const value = Boolean(state.values[path]);
    const disabled = !(path in state.values);
    return field(path, label, <div title={disabled ? 'Recurso indisponível ou configuração do documento incompatível com esta versão.' : help}>
      <Toggle label={label} value={value} disabled={disabled} onValueChange={next => update({ [path]: next })} />
    </div>);
  };
  const typographyInheritance = ['flow', 'composition', 'optical', 'all'].includes(section);
  return <InheritanceScope enabled={typographyInheritance} presentation="paragraph"><div className="sd-paragraph-sections">
    {show('spacing') && <>
      <Island title="Alinhamento e entrelinha">
        {field('Jc', 'Alinhamento', <PropertyRow label="Alinhamento"><AppSelect label="Alinhamento" value={state.values.Jc ?? 1} options={[{ value: 1, label: 'Esquerda' }, { value: 2, label: 'Centro' }, { value: 0, label: 'Direita' }, { value: 3, label: 'Justificado' }]} onValueChange={Jc => update({ Jc })} /></PropertyRow>)}
        <PropertyContext allowParagraph label="Entre linhas" source={['Spacing.Line', 'Spacing.LineRule'].map(path => state.sources[path]).find(source => source?.kind === 'self') || state.sources['Spacing.LineRule']} inheritedSource={state.inheritedSources['Spacing.LineRule']} onInherit={() => update({ 'Spacing.Line': null, 'Spacing.LineRule': null })}>
          <PropertyRow label="Entrelinhas"><AppSelect label="Entre linhas" value={rule} options={[{ value: 1, label: 'Múltiplos' }, { value: 2, label: 'Exatamente' }, { value: 0, label: 'Pelo menos' }]} onValueChange={next => update({ 'Spacing.LineRule': next, 'Spacing.Line': next === 1 ? 1.15 : 12 * pointToMM })} /></PropertyRow>
          <PropertyRow label="Medida entre linhas"><NumericStepper label="Medida entre linhas" value={rule === 1 ? state.values['Spacing.Line'] : mmToPoints(state.values['Spacing.Line'] ?? 0)} unit={rule === 1 ? '×' : 'pt'} min={.05} max={rule === 1 ? 132 : 1584} step={rule === 1 ? .05 : .5} onValueChange={next => update({ 'Spacing.Line': rule === 1 ? next : next * pointToMM })} /></PropertyRow>
        </PropertyContext>
      </Island>
      <Island title="Recuos">{indent('Ind.Left', 'À esquerda')}{indent('Ind.Right', 'À direita')}{indent('Ind.FirstLine', 'Primeira linha')}</Island>
      <Island title="Espaço entre parágrafos"><ParagraphSpacing side="Before" label="Antes" state={state} onChange={update} unit={spacingUnit} /><ParagraphSpacing side="After" label="Depois" disabled={spacingRule} state={state} onChange={update} unit={spacingUnit} /></Island>
    </>}
    {show('flow') && <>
      <Island title="Estrutura">{field('OutlineLvl', 'Nível estrutural', <PropertyRow label="Nível estrutural"><AppSelect label="Nível estrutural" value={state.values.OutlineLvl ?? 9} options={[{ value: 9, label: 'Corpo do texto' }, ...Array.from({ length: 9 }, (_, index) => ({ value: index, label: 'Nível ' + (index + 1) }))]} onValueChange={OutlineLvl => update({ OutlineLvl })} /></PropertyRow>)}</Island>
      <Island title="Quebras e fluxo">{toggle('KeepNext', 'Manter com o próximo')}{toggle('KeepLines', 'Manter linhas juntas')}{toggle('WidowControl', 'Controlar viúvas e órfãs')}{toggle('PageBreakBefore', 'Quebra de página antes')}{toggle('SuppressAutoHyphens', 'Não hifenizar', 'Suprime a hifenização automática neste estilo. Desligado só permite hifenizar se a opção geral estiver ativa.')}{toggle('SuppressLineNumbers', 'Suprimir números de linha')}</Island>
      <Island title="Comportamento contextual">
        {styleRule !== undefined && <PropertyContext allowParagraph label="Próximo parágrafo sem recuo na primeira linha" source={styleRuleState?.source} inheritedSource={styleRuleState?.inheritedSource} onInherit={() => onStyleRuleChange(null)}><div title="O próximo parágrafo mantém seu estilo e não recebe recuo na primeira linha."><Toggle label="Próximo sem recuo inicial" value={styleRule} onValueChange={onStyleRuleChange} /></div></PropertyContext>}
        {toggle('ContextualSpacing', 'Não espaçar mesmo estilo', 'Não espaçar parágrafos do mesmo estilo')}
        {spacingRule !== undefined && <PropertyContext allowParagraph label="Ignorar espaçamento seguinte" source={spacingRuleState?.source} inheritedSource={spacingRuleState?.inheritedSource} onInherit={() => onSpacingRuleChange(null)}><div title="Ignora o espaço depois deste parágrafo e antes do próximo, preservando as medidas configuradas."><Toggle label="Ignorar espaçamento seguinte" value={spacingRule} onValueChange={onSpacingRuleChange} /></div></PropertyContext>}
      </Island>
    </>}
    {show('optical') && <OpticalPanel state={state} update={update} />}
    {show('composition') && <>
      <Island title="Quebras e espaços">
        {composition('ParagraphComposer', 'Otimizar quebras de linha', 'Otimiza as quebras de linha do parágrafo.') }
        <WidthAdjustment state={state} update={update} />
        <Redistribution state={state} update={update} />
      </Island>
      {field('LastLineAdjustment', 'Ajustar última linha', <LastLinePanel value={state.values.LastLineAdjustment} draft={lastLineDraft} onChange={onLastLineChange || (profile => update({ LastLineAdjustment: encodeLastLineProfile(profile) }))} />)}
      <BalanceLinesPanel state={state} update={update} />
    </>}
  </div></InheritanceScope>;
}

import { t, getUILanguage } from './shared/i18n/index.js';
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
  const inheritance = { label: t('editor.paragraph.spacingLabel', [label.toLocaleLowerCase(getUILanguage())]), scopeLabel: t('editor.paragraph.spacingLabel', [label.toLocaleLowerCase(getUILanguage())]), source, inheritedSource: state.inheritedSources[path], onInherit: () => onChange(Object.fromEntries(paths.map(key => [key, null]))) };
  return <PropertyContext allowParagraph disabled={disabled} {...inheritance}>
    <PropertyRow label={t(side === 'Before' ? 'editor.paragraph.autoBefore' : 'editor.paragraph.autoAfter')}><input type="checkbox" aria-label={t('editor.paragraph.autoSpaceLabel', [label.toLocaleLowerCase(getUILanguage())])} checked={automatic} disabled={disabled} onChange={event => onChange({ [path + 'AutoSpacing']: event.target.checked })} /></PropertyRow>
    <PropertyRow label={label}><NumericStepper inheritance={inheritance} label={t('editor.paragraph.spaceLabel', [label.toLocaleLowerCase(getUILanguage())])} value={displayValue} unit={unit === 'inch' ? t('editor.units.inches') : unit} min={0} max={unit === 'cm' ? 55.88 : unit === 'inch' ? 22 : 1584} step={unit === 'pt' ? .5 : .01} disabled={automatic || disabled} onValueChange={next => onChange(spacingDelta(side, next, unit))} /></PropertyRow>
  </PropertyContext>;
}

function LastLinePanel({ value, draft, onChange }) {
  const profile = draft || lastLineProfile(value);
  const disabled = value === undefined;
  const error = lastLineError(profile);
  const fields = [
    ['words', t('editor.lastLine.maxWords'), '', 1, 999],
    ['min', t('editor.lastLine.minReduction'), 'pt', .1, 20],
    ['max', t('editor.lastLine.maxReduction'), 'pt', .1, 20],
  ];
  const change = patch => onChange({ ...profile, ...patch });
  return <Island title={t('editor.lastLine.title')} className="sd-last-line">
    <Toggle label={t('editor.lastLine.adjust')} disabled={disabled} value={profile.enabled} onValueChange={enabled => change({ enabled })} />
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
  return <PropertyContext allowParagraph label={t('editor.balance.enable')} source={state.sources.BalanceLines}
    inheritedSource={state.inheritedSources.BalanceLines} disabled={disabled} onInherit={() => update({ BalanceLines: null })}>
    <Island title={t('editor.balance.title')} className="sd-last-line">
      <Toggle label={t('editor.balance.enable')} value={profile.enabled} disabled={disabled} onValueChange={enabled => change({ enabled })} />
      <PropertyRow label={t('editor.shape')}><AppSelect label={t('editor.shape')} value={profile.shape} disabled={disabled || !profile.enabled}
        options={[{ value: 0, label: t('editor.balance.equal') }, { value: 1, label: t('editor.balance.firstShorter') }, { value: 2, label: t('editor.balance.firstLonger') }]}
        onValueChange={shape => change({ shape })} /></PropertyRow>
      <Toggle label={t('editor.balance.avoidShortWord')} value={profile.avoidShort} disabled={disabled || !profile.enabled} onValueChange={avoidShort => change({ avoidShort })} />
      <PropertyRow label={t('editor.balance.maxLines')}><NumericStepper label={t('editor.balance.maxLines')} value={profile.maxLines} unit="" min={2} max={10} step={1} snapToStep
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
  return <Island title={t('editor.optical.margins')}>
    <PropertyContext allowParagraph label={t('editor.optical')} source={source} disabled={!supported}
      inheritedSource={state.inheritedSources.OpticalIntensity}
      onInherit={() => update({ OpticalMarginAlignment: null, OpticalIntensity: null })}>
      <Toggle label={t('editor.optical.punctuation')} value={Boolean(flags & 1)} disabled={!supported}
        onValueChange={enabled => change(punctuation, letters, (flags & 2) | Number(enabled))} />
      <PercentField label={t('editor.optical.punctuationAmount')} value={punctuation} max={100} disabled={!supported || !(flags & 1)}
        onChange={next => change(next, letters, flags)} />
      <Toggle label={t('editor.optical.letters')} value={Boolean(flags & 2)} disabled={!supported}
        onValueChange={enabled => change(punctuation, letters, (flags & 1) | (enabled ? 2 : 0))} />
      <PercentField label={t('editor.optical.letterAmount')} value={letters} max={100} disabled={!supported || !(flags & 2)}
        onChange={next => change(punctuation, next, flags)} />
    </PropertyContext>
  </Island>;
}

function Redistribution({ state, update }) {
  const value = state.values.SpaceRedistribution ?? 21;
  const enabled = Boolean(value & 1);
  const disabled = !state.values.ParagraphComposer || !('SpaceRedistribution' in state.values);
  return <PropertyContext allowParagraph label={t('editor.composer.reduceRivers')} source={state.sources.SpaceRedistribution}
    inheritedSource={state.inheritedSources.SpaceRedistribution} onInherit={() => update({ SpaceRedistribution: null })}>
    <Toggle label={t('editor.composer.reduceRivers')} value={enabled} disabled={disabled}
      onValueChange={next => update({ SpaceRedistribution: (value & ~1) | Number(next) })} />
    <PercentField label={t('editor.composer.redistribution')} value={value >> 1} max={10} disabled={disabled || !enabled}
      onChange={next => update({ SpaceRedistribution: next * 2 + 1 })} />
  </PropertyContext>;
}

function WidthAdjustment({ state, update }) {
  const path = 'ComposerWidthAdjustment';
  const label = t('editor.composer.widthAdjustment');
  const value = state.values[path] ?? 8;
  const enabled = Boolean(value & 1);
  const disabled = !state.values.ParagraphComposer || !(path in state.values);
  const save = next => update({ [path]: next });
  return <PropertyContext allowParagraph label={label} source={state.sources[path]}
    inheritedSource={state.inheritedSources[path]} onInherit={() => save(null)}>
    <div title={disabled ? t('editor.composer.widthRequires') : t('editor.composer.widthHelp')}>
      <Toggle label={label} value={enabled} disabled={disabled} onValueChange={next => save((value & ~1) | Number(next))} />
    </div>
    <PropertyRow label={t('editor.composer.maxAdjustment')}>
      <NumericStepper label={t('editor.composer.maxAdjustment')} value={(value >> 1) / 2} unit="%" min={0.5} max={2}
        step={0.5} snapToStep disabled={disabled || !enabled} onValueChange={next => save(Math.round(next * 2) * 2 + 1)} />
    </PropertyRow>
  </PropertyContext>;
}

export function ParagraphPanel({ state, onChange, styleRule, styleRuleState, onStyleRuleChange, spacingRule, spacingRuleState, onSpacingRuleChange, lastLineDraft, onLastLineChange, section = 'all', spacingUnit = generalMeasurementUnit(typeof window === 'undefined' ? null : window.parent) }) {
  if (!state) return <p className="sd-info">{t('errors.nativeParagraph')}</p>;
  const update = patch => onChange({ paragraphNative: patch });
  const field = (path, label, children) => <PropertyContext allowParagraph label={label} source={state.sources[path]} inheritedSource={state.inheritedSources[path]} onInherit={() => update({ [path]: null })}>{children}</PropertyContext>;
  const toggle = (path, label, help) => field(path, label, <div title={help}><Toggle label={label} value={Boolean(state.values[path])} onValueChange={next => update({ [path]: next })} /></div>);
  const indent = (path, label) => field(path, label, <NumberField label={label} value={mmToPoints(state.values[path] ?? 0)} min={-1584} max={1584} step={.5} onValueChange={next => update({ [path]: next * pointToMM })} />);
  const rule = state.values['Spacing.LineRule'] ?? 1;
  const show = name => section === 'all' || section === name;
  const composition = (path, label, help) => {
    const value = Boolean(state.values[path]);
    const disabled = !(path in state.values);
    return field(path, label, <div title={disabled ? t('errors.featureIncompatible') : help}>
      <Toggle label={label} value={value} disabled={disabled} onValueChange={next => update({ [path]: next })} />
    </div>);
  };
  const typographyInheritance = ['flow', 'composition', 'optical', 'all'].includes(section);
  return <InheritanceScope enabled={typographyInheritance} presentation="paragraph"><div className="sd-paragraph-sections">
    {show('spacing') && <>
      <Island title={t('editor.paragraph.alignmentSpacing')}>
        {field('Jc', t('editor.alignment'), <PropertyRow label={t('editor.alignment')}><AppSelect label={t('editor.alignment')} value={state.values.Jc ?? 1} options={[{ value: 1, label: t('editor.align.left') }, { value: 2, label: t('editor.align.center') }, { value: 0, label: t('editor.align.right') }, { value: 3, label: t('editor.align.justify') }]} onValueChange={Jc => update({ Jc })} /></PropertyRow>)}
        <PropertyContext allowParagraph label={t('editor.paragraph.lineSpacing')} source={['Spacing.Line', 'Spacing.LineRule'].map(path => state.sources[path]).find(source => source?.kind === 'self') || state.sources['Spacing.LineRule']} inheritedSource={state.inheritedSources['Spacing.LineRule']} onInherit={() => update({ 'Spacing.Line': null, 'Spacing.LineRule': null })}>
          <PropertyRow label={t('editor.paragraph.lineSpacingShort')}><AppSelect label={t('editor.paragraph.lineSpacing')} value={rule} options={[{ value: 1, label: t('editor.paragraph.multiple') }, { value: 2, label: t('editor.paragraph.exactly') }, { value: 0, label: t('editor.paragraph.atLeast') }]} onValueChange={next => update({ 'Spacing.LineRule': next, 'Spacing.Line': next === 1 ? 1.15 : 12 * pointToMM })} /></PropertyRow>
          <PropertyRow label={t('editor.paragraph.lineSpacingValue')}><NumericStepper label={t('editor.paragraph.lineSpacingValue')} value={rule === 1 ? state.values['Spacing.Line'] : mmToPoints(state.values['Spacing.Line'] ?? 0)} unit={rule === 1 ? '×' : 'pt'} min={.05} max={rule === 1 ? 132 : 1584} step={rule === 1 ? .05 : .5} onValueChange={next => update({ 'Spacing.Line': rule === 1 ? next : next * pointToMM })} /></PropertyRow>
        </PropertyContext>
      </Island>
      <Island title={t('editor.paragraph.indents')}>{indent('Ind.Left', t('editor.paragraph.left'))}{indent('Ind.Right', t('editor.paragraph.right'))}{indent('Ind.FirstLine', t('editor.paragraph.firstLine'))}</Island>
      <Island title={t('editor.paragraph.spacingBetween')}><ParagraphSpacing side="Before" label={t('editor.before')} state={state} onChange={update} unit={spacingUnit} /><ParagraphSpacing side="After" label={t('editor.after')} disabled={spacingRule} state={state} onChange={update} unit={spacingUnit} /></Island>
    </>}
    {show('flow') && <>
      <Island title={t('editor.structure')}>{field('OutlineLvl', t('editor.paragraph.outlineLevel'), <PropertyRow label={t('editor.paragraph.outlineLevel')}><AppSelect label={t('editor.paragraph.outlineLevel')} value={state.values.OutlineLvl ?? 9} options={[{ value: 9, label: t('editor.paragraph.bodyText') }, ...Array.from({ length: 9 }, (_, index) => ({ value: index, label: t('editor.numbering.levelNumber', [index + 1]) }))]} onValueChange={OutlineLvl => update({ OutlineLvl })} /></PropertyRow>)}</Island>
      <Island title={t('editor.paragraph.breaksFlow')}>{toggle('KeepNext', t('editor.paragraph.keepNext'))}{toggle('KeepLines', t('editor.paragraph.keepLines'))}{toggle('WidowControl', t('editor.paragraph.widowControl'))}{toggle('PageBreakBefore', t('editor.paragraph.breakBefore'))}{toggle('SuppressAutoHyphens', t('editor.paragraph.noHyphenation'), t('editor.paragraph.noHyphenationHelp'))}{toggle('SuppressLineNumbers', t('editor.paragraph.noLineNumbers'))}</Island>
      <Island title={t('editor.paragraph.contextual')}>
        {styleRule !== undefined && <PropertyContext allowParagraph label={t('editor.paragraph.nextNoIndent')} source={styleRuleState?.source} inheritedSource={styleRuleState?.inheritedSource} onInherit={() => onStyleRuleChange(null)}><div title={t('editor.paragraph.nextNoIndentHelp')}><Toggle label={t('editor.paragraph.nextNoIndentShort')} value={styleRule} onValueChange={onStyleRuleChange} /></div></PropertyContext>}
        {toggle('ContextualSpacing', t('editor.paragraph.contextualSpacing'), t('editor.paragraph.contextualSpacingHelp'))}
        {spacingRule !== undefined && <PropertyContext allowParagraph label={t('editor.paragraph.ignoreNextSpacing')} source={spacingRuleState?.source} inheritedSource={spacingRuleState?.inheritedSource} onInherit={() => onSpacingRuleChange(null)}><div title={t('editor.paragraph.ignoreNextSpacingHelp')}><Toggle label={t('editor.paragraph.ignoreNextSpacing')} value={spacingRule} onValueChange={onSpacingRuleChange} /></div></PropertyContext>}
      </Island>
    </>}
    {show('optical') && <OpticalPanel state={state} update={update} />}
    {show('composition') && <>
      <Island title={t('editor.composer.breaksSpaces')}>
        {composition('ParagraphComposer', t('editor.composer.optimize'), t('editor.composer.optimizeHelp')) }
        <WidthAdjustment state={state} update={update} />
        <Redistribution state={state} update={update} />
      </Island>
      {field('LastLineAdjustment', t('editor.lastLine.adjust'), <LastLinePanel value={state.values.LastLineAdjustment} draft={lastLineDraft} onChange={onLastLineChange || (profile => update({ LastLineAdjustment: encodeLastLineProfile(profile) }))} />)}
      <BalanceLinesPanel state={state} update={update} />
    </>}
  </div></InheritanceScope>;
}

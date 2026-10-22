import { useMemo } from 'react';
import { TextBoldRegular, TextItalicRegular, TextUnderlineRegular, TextStrikethroughRegular, TextSuperscriptRegular, TextSubscriptRegular, TextCaseUppercaseRegular, TextCaseTitleRegular } from '@fluentui/react-icons';
import { AppSelect, NumericStepper, IconButton } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { ColorPicker } from './shared/components/ColorPicker.jsx';
import { Island } from './Island.jsx';

export function FontPanel({ values, fonts, highlights, onChange }) {
  const families = useMemo(() => [...new Set([...fonts, ...(values.fontFamily ? [values.fontFamily] : [])])].sort((first, second) => first.localeCompare(second)).map(name => ({ value: name, label: name })), [fonts, values.fontFamily]);
  const toggle = (key, label, Icon) => <IconButton label={label} aria-pressed={Boolean(values[key])} onClick={() => onChange({ [key]: !values[key] })}><Icon /></IconButton>;
  const script = (next, label, Icon) => <IconButton label={label} aria-pressed={values.vertAlign === next} onClick={() => onChange({ vertAlign: values.vertAlign === next ? 'baseline' : next })}><Icon /></IconButton>;
  const strike = values.doubleStrike ? 'double' : values.strike ? 'single' : 'none';
  const setStrike = next => onChange({ strike: next === 'single', doubleStrike: next === 'double' });
  return <div className="sd-font-editor">
    <section className="sd-font-main" role="group" aria-label="Fonte">
      <div className="sd-font-row">
        <PropertyRow label="Família" stacked className="sd-style-field sd-font-family">
          <AppSelect label="Família" itemClassName="sd-font-family-option" value={values.fontFamily || ''} options={families.length ? families : [{ value: '', label: 'Automática', disabled: true }]} onValueChange={next => onChange({ fontFamily: next })} renderOption={option => <span style={{ fontFamily: `"${option.label.replaceAll('"', '')}", serif` }}>{option.label}</span>} />
        </PropertyRow>
        <PropertyRow label="Tamanho" stacked className="sd-style-field sd-font-size">
          <NumericStepper label="Tamanho da fonte" value={values.fontSize == null ? undefined : values.fontSize / 2} unit="pt" min={.5} max={1638} step={.5} onValueChange={next => onChange({ fontSize: Math.round(next * 2) })} />
        </PropertyRow>
      </div>
      <div className="sd-font-toolbar">
        <div className="sd-font-toggles" role="group" aria-label="Estilo do caractere">
          {toggle('bold', 'Negrito', TextBoldRegular)}{toggle('italic', 'Itálico', TextItalicRegular)}{toggle('underline', 'Sublinhado', TextUnderlineRegular)}
          <IconButton label="Tachado" aria-pressed={strike !== 'none'} onClick={() => setStrike(strike === 'none' ? 'single' : 'none')}><TextStrikethroughRegular /></IconButton>
        </div>
        <div className="sd-font-toggles" role="group" aria-label="Posição do caractere">{script('superscript', 'Sobrescrito', TextSuperscriptRegular)}{script('subscript', 'Subscrito', TextSubscriptRegular)}</div>
        <div className="sd-font-toggles" role="group" aria-label="Caixa">
          <IconButton label="Maiúsculas" aria-pressed={Boolean(values.caps)} onClick={() => onChange({ caps: !values.caps, smallCaps: false })}><TextCaseUppercaseRegular /></IconButton>
          <IconButton label="Versalete" aria-pressed={Boolean(values.smallCaps)} onClick={() => onChange({ caps: false, smallCaps: !values.smallCaps })}><TextCaseTitleRegular /></IconButton>
        </div>
      </div>
      <div className="sd-font-colors">
        <PropertyRow label="Cor"><ColorPicker label="Cor da fonte" appearance="text" value={values.color} onChange={next => onChange({ color: next })} /></PropertyRow>
        <PropertyRow label="Realce"><AppSelect label="Realce" value={values.highlight || 'none'} options={highlights} onValueChange={next => onChange({ highlight: next })} /></PropertyRow>
      </div>
    </section>
    <Island title="Tipografia avançada">
      <div className="sd-font-advanced">
        <PropertyRow label="Tachado" stacked className="sd-style-field sd-strike-field"><AppSelect label="Tachado" value={strike} options={[{ value: 'none', label: 'Nenhum' }, { value: 'single', label: 'Simples' }, { value: 'double', label: 'Duplo' }]} onValueChange={setStrike} /></PropertyRow>
        <div className="sd-font-measure"><NumberField label="Espaçamento" value={(values.tracking || 0) / 20} unit="pt" min={-20} max={100} step={.5} onValueChange={next => onChange({ tracking: Math.round(next * 20) })} /></div>
        <div className="sd-font-measure"><NumberField label="Posição vertical" value={(values.position || 0) / 2} unit="pt" min={-100} max={100} step={.5} onValueChange={next => onChange({ position: Math.round(next * 2) })} /></div>
      </div>
    </Island>
  </div>;
}

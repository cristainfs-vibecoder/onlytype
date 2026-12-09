import { t } from './shared/i18n/index.js';
import { useMemo } from 'react';
import { Island } from './Island.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { CatalogPicker } from './shared/components/CatalogPicker.jsx';
import { languageOptions, languageLabel } from './brazil-authoring.js';

export function LanguageField({ state, catalog, path, label, onChange, stacked = true, showOrigin = true }) {
  const options = useMemo(() => languageOptions(catalog), [catalog]);
  const current = state.values[path];
  const accessibleLabel = label === t('editor.language') ? t('editor.language.text') : label;
  return <PropertyRow label={label} stacked={stacked}><PropertyOptions label={accessibleLabel} hideMenu={!showOrigin} source={state.sources[path]} inheritedSource={state.inheritedSources[path]} onInherit={() => onChange({ textNative: { [path]: null } })} resetLabel={t('inheritance.useValue')}><CatalogPicker label={accessibleLabel} value={current} options={options} preservedValueLabel={current == null ? undefined : t('editor.language.preserved', [languageLabel(current, catalog)])} onValueChange={next => onChange({ textNative: { [path]: next } })} /></PropertyOptions></PropertyRow>;
}

export function LanguagePanel({ state, catalog, onChange }) {
  if (!state) return <p className="sd-info">{t('errors.textLanguageUnavailable')}</p>;
  return <Island title={t('editor.language.textLanguages')} className="sd-language-panel">
    <LanguageField state={state} catalog={catalog} path="Lang.Val" label={t('editor.language.latin')} onChange={onChange} stacked={false} showOrigin={false} />
  </Island>;
}

import { useMemo } from 'react';
import { Island } from './Island.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { CatalogPicker } from './shared/components/CatalogPicker.jsx';
import { languageOptions, languageLabel } from './brazil-authoring.js';

export function LanguageField({ state, catalog, path, label, onChange, stacked = true, showOrigin = true }) {
  const options = useMemo(() => languageOptions(catalog), [catalog]);
  const current = state.values[path];
  const accessibleLabel = label === 'Idioma' ? 'Idioma do texto' : label;
  return <PropertyRow label={label} stacked={stacked}><PropertyOptions label={accessibleLabel} hideMenu={!showOrigin} source={state.sources[path]} inheritedSource={state.inheritedSources[path]} onInherit={() => onChange({ textNative: { [path]: null } })} resetLabel="Usar valor herdado"><CatalogPicker label={accessibleLabel} value={current} options={options} preservedValueLabel={current == null ? undefined : languageLabel(current, catalog) + ' · preservado'} onValueChange={next => onChange({ textNative: { [path]: next } })} /></PropertyOptions></PropertyRow>;
}

export function LanguagePanel({ state, catalog, onChange }) {
  if (!state) return <p className="sd-info">O idioma do texto não está disponível nesta versão.</p>;
  return <Island title="Idiomas do texto" className="sd-language-panel">
    <LanguageField state={state} catalog={catalog} path="Lang.Val" label="Latino" onChange={onChange} stacked={false} showOrigin={false} />
  </Island>;
}

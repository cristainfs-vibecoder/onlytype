import { InheritanceProperty } from './shared/components/InheritanceContext.jsx';
import { Island } from './Island.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { AppSelect } from './shared/components/ui.jsx';
import { shadingDensities } from './paint-state.js';

export function ShadingPanel({ state, themeColors, onChange, changeKey = 'paragraphShading', title = 'Fundo do parágrafo', showOrigin = true }) {
  if (!state) return <p className="sd-info">O sombreamento nativo não está disponível.</p>;
  const value = state.values.Shd, none = !value || value.none;
  const change = delta => onChange({ [changeKey]: delta });
  return <InheritanceProperty label={title} scopeLabel={title} source={state.sources.Shd} inheritedSource={state.inheritedSources.Shd} onInherit={() => change(null)}><Island title={title} className="sd-shading-panel" actions={showOrigin && <PropertyOptions label={title} source={state.sources.Shd} onInherit={() => change(null)} resetLabel="Restaurar herança" />}>
    <PropertyRow label="Sem fundo"><input type="checkbox" aria-label="Sem fundo" checked={Boolean(none)} onChange={event => change(event.target.checked ? { none: true } : { none: false, density: value?.density ?? 0 })} /></PropertyRow>
    <PropertyRow label="Cor de fundo"><NativeColorPicker label="Cor de fundo" value={value?.base} themeColors={themeColors} disabled={none} onChange={base => change({ base })} /></PropertyRow>
    <PropertyRow label="Cor do sombreamento"><NativeColorPicker label="Cor do sombreamento" value={value?.foreground} themeColors={themeColors} disabled={none || value?.density === 0} onChange={foreground => change({ foreground })} /></PropertyRow>
    <PropertyRow label="Densidade"><AppSelect label="Densidade do sombreamento" value={value?.density ?? 0} disabled={none} options={shadingDensities.map(value => ({ value, label: value + '%' }))} preservedValueLabel="Densidade importada" onValueChange={density => change({ density })} /></PropertyRow>
  </Island></InheritanceProperty>;
}

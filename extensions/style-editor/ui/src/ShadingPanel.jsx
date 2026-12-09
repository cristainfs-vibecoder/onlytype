import { t } from './shared/i18n/index.js';
import { InheritanceProperty } from './shared/components/InheritanceContext.jsx';
import { Island } from './Island.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { AppSelect } from './shared/components/ui.jsx';
import { shadingDensities } from './paint-state.js';

export function ShadingPanel({ state, themeColors, onChange, changeKey = 'paragraphShading', title = t('editor.shading.paragraph'), showOrigin = true }) {
  if (!state) return <p className="sd-info">{t('errors.nativeShading')}</p>;
  const value = state.values.Shd, none = !value || value.none;
  const change = delta => onChange({ [changeKey]: delta });
  return <InheritanceProperty label={title} scopeLabel={title} source={state.sources.Shd} inheritedSource={state.inheritedSources.Shd} onInherit={() => change(null)}><Island title={title} className="sd-shading-panel" actions={showOrigin && <PropertyOptions label={title} source={state.sources.Shd} onInherit={() => change(null)} resetLabel={t('inheritance.restore')} />}>
    <PropertyRow label={t('editor.shading.none')}><input type="checkbox" aria-label={t('editor.shading.none')} checked={Boolean(none)} onChange={event => change({ none: event.target.checked })} /></PropertyRow>
    <PropertyRow label={t('table.backgroundColor')}><NativeColorPicker label={t('table.backgroundColor')} value={value?.base} themeColors={themeColors} disabled={none} onChange={base => change({ base })} /></PropertyRow>
    <PropertyRow label={t('editor.shading.patternColor')}><NativeColorPicker label={t('editor.shading.patternColor')} value={value?.foreground} themeColors={themeColors} disabled={none || value?.density === 0} onChange={foreground => change({ foreground })} /></PropertyRow>
    <PropertyRow label={t('editor.shading.densityShort')}><AppSelect label={t('editor.shading.density')} value={value?.density ?? 0} disabled={none} options={shadingDensities.map(value => ({ value, label: value + '%' }))} preservedValueLabel={t('editor.shading.importedDensity')} onValueChange={density => change({ density })} /></PropertyRow>
  </Island></InheritanceProperty>;
}

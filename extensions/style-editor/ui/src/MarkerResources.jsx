import { t } from './shared/i18n/index.js';
import { AppSelect } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { Island } from './Island.jsx';
import { markerResourceChange } from './marker-resources.js';
import { decodeFeatures, featureLabel, ligatureFlags } from './font-features.js';
import { editableFeature } from './brazil-authoring.js';

export function MarkerResources({ catalog, message, state, own, onChange, title = t('editor.resources') }) {
  const ownTags = decodeFeatures(own);
  const Container = title === false ? 'div' : Island;
  return <Container {...(title === false ? {} : { title })} className="sd-marker-resources-flat">
    {!catalog && <p className="sd-info" role="status">{message}</p>}
    {catalog && !catalog.features.some(editableFeature) && <p className="sd-info" role="status">{t('editor.resources.noAdditional')}</p>}
    {catalog?.features.filter(editableFeature).map(feature => {
      const tag = feature.tag;
      const value = ownTags[tag] ?? (tag in ligatureFlags && state.own.Ligatures != null ? (state.own.Ligatures & ligatureFlags[tag] ? 1 : 0) : null);
      return <PropertyRow key={tag} label={featureLabel(feature)}><AppSelect label={featureLabel(feature)} value={value == null ? 'inherit' : String(value)} preservedValueLabel={t('editor.features.importedAlternate', [value])} options={[{value:'inherit',label:t('common.automatic')},{value:'1',label:t('common.enabled')},{value:'0',label:t('common.disabled')}]} onValueChange={next => onChange(markerResourceChange(state,tag,next))} /></PropertyRow>;
    })}
  </Container>;
}

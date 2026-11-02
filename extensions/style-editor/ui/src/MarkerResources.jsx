import { AppSelect } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { Island } from './Island.jsx';
import { markerResourceChange } from './marker-resources.js';
import { decodeFeatures, featureLabel, ligatureFlags } from './font-features.js';
import { editableFeature } from './brazil-authoring.js';

export function MarkerResources({ catalog, message, state, own, onChange, title = 'Recursos da fonte' }) {
  const ownTags = decodeFeatures(own);
  const Container = title === false ? 'div' : Island;
  return <Container {...(title === false ? {} : { title })} className="sd-marker-resources-flat">
    {!catalog && <p className="sd-info" role="status">{message}</p>}
    {catalog && !catalog.features.some(editableFeature) && <p className="sd-info" role="status">Esta face não oferece recursos adicionais.</p>}
    {catalog?.features.filter(editableFeature).map(feature => {
      const tag = feature.tag;
      const value = ownTags[tag] ?? (tag in ligatureFlags && state.own.Ligatures != null ? (state.own.Ligatures & ligatureFlags[tag] ? 1 : 0) : null);
      return <PropertyRow key={tag} label={featureLabel(feature)}><AppSelect label={featureLabel(feature)} value={value == null ? 'inherit' : String(value)} preservedValueLabel={'Alternativa '+value+' · importada'} options={[{value:'inherit',label:'Automático'},{value:'1',label:'Ativado'},{value:'0',label:'Desativado'}]} onValueChange={next => onChange(markerResourceChange(state,tag,next))} /></PropertyRow>;
    })}
  </Container>;
}

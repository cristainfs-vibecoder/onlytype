import { useState } from 'react';
import { AppSelect, Button } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { Island } from './Island.jsx';
import { resourceCategories, resourcePage, inheritMarkerLigature } from './marker-resources.js';
import { decodeFeatures, effectiveFeatures, featureLabel, featureOptions, changeFeature, ligatureFlags, ligaturePreferences } from './font-features.js';
import { editableFeature, inheritEditableFeatures } from './brazil-authoring.js';

export function MarkerResources({ catalog, message, querySlot, onQueryChange, state, own, inherited, onChange }) {
  const [category, setCategory] = useState('ligatures'), [page, setPage] = useState(0);
  const result = resourcePage(catalog?.features, category, page);
  const ownTags = decodeFeatures(own), compiled = effectiveFeatures(inherited, own), effective = decodeFeatures(compiled);
  const flags = ligaturePreferences(state?.values.Ligatures, compiled);
  const ownMask = state?.own.Ligatures;
  return <div className="sd-marker-resources">
    <div className="sd-marker-resource-query" title={catalog ? 'Face: ' + catalog.family + ' · ' + catalog.style : message}>
      <AppSelect label="Consultar fonte" value={querySlot} options={[{ value:'Ascii', label:'Latina básica' },{ value:'HAnsi', label:'Latina estendida' }]} onValueChange={next => { onQueryChange(next); setPage(0); }} />
      <AppSelect label="Categoria de recursos" value={category} options={resourceCategories} onValueChange={next => { setCategory(next); setPage(0); }} />
    </div>
    <p className="sd-marker-face-status" role="status">{catalog ? catalog.family + ' · ' + catalog.style : message}</p>
    <Island className="sd-marker-resource-card">
      {catalog && !result.count && <p className="sd-info">Esta face não oferece recursos desta categoria.</p>}
      {!catalog && <p className="sd-info">{message}</p>}
      {result.features.map(feature => {
        const isLigature = feature.tag in ligatureFlags;
        const authored = ownTags[feature.tag] != null || own === '' || isLigature && ownMask != null;
        const current = isLigature ? String(flags[feature.tag] ? 1 : 0) : effective[feature.tag] == null ? 'fontDefault' : String(effective[feature.tag]);
        const options = [{ value: 'inherit', label: 'Do texto' }, ...featureOptions(feature, own, inherited)];
        return <PropertyRow key={feature.tag} label={featureLabel(feature)}><AppSelect label={featureLabel(feature)} value={authored ? current : 'inherit'} options={options} onValueChange={next => onChange(next === 'inherit' && isLigature ? inheritMarkerLigature(ownMask, own, compiled, feature.tag) : { fontFeatures: changeFeature(own, feature.tag, next) })} /></PropertyRow>;
      })}
      {result.pages > 1 && <div className="sd-concept-pagination"><Button disabled={!result.index} onClick={() => setPage(result.index - 1)}>Anterior</Button><span aria-live="polite">{result.index + 1} de {result.pages}</span><Button disabled={result.index + 1 >= result.pages} onClick={() => setPage(result.index + 1)}>Próxima</Button></div>}
    </Island>
    <Button className="sd-marker-inherit-resources" disabled={!catalog} onClick={() => onChange(inheritEditableFeatures(own, catalog.features.filter(editableFeature).map(feature => feature.tag)))}>Acompanhar recursos do texto</Button>
  </div>;
}

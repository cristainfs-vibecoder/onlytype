import { useEffect, useMemo, useState } from 'react';
import { AppSelect, NumericStepper } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { ShadingPicker } from './shared/components/ShadingPicker.jsx';
import { FontPicker } from './shared/components/FontPicker.jsx';
import { Island } from './Island.jsx';
import { MarkerResources } from './MarkerResources.jsx';
import { useInheritanceScope } from './shared/components/InheritanceContext.jsx';
import { markerSources } from './numbering-draft-state.js';
import { mmToPoints } from './paragraph-properties.js';
import { changeFeature, decodeFeatures, effectiveFeatures, featureLabel, featureOptions, ligatureFlags, ligaturePreferences, changeLigature, inheritLigatures, fontQueryFace, mixedFontFamilies } from './font-features.js';
import { editableFeature } from './brazil-authoring.js';
import { desktopFontFeatures } from './desktop-font-features.js';

export const caseFeatureTags = new Set(['smcp', 'c2sc', 'pcap', 'c2pc', 'case', 'cpsp', 'unic', 'titl']);
const ligatureLabels = { liga: 'Ligaturas comuns', clig: 'Ligaturas contextuais', dlig: 'Ligaturas discricionárias', hlig: 'Ligaturas históricas' };
const binaryOptions = [{ value: false, label: 'Desativado' }, { value: true, label: 'Ativado' }];

export function FontPanel({ page = 'all', values, fonts, highlights, onChange, fontFeaturesSupported, ownFontFeatures, inheritedFontFeatures, nativeState, themeColors, shadingLabel = 'Fundo do caractere', context = 'text', onSectionChange, onFeatureTagsChange, inheritanceEnabled = false, sources = {}, onInherit }) {
  const { enabled: inheritanceVisible } = useInheritanceScope();
  const marker = context === 'marker';
  const [catalog, setCatalog] = useState(null);
  const [featureMessage, setFeatureMessage] = useState('');
  const queryFace = fontQueryFace(nativeState?.values || {}, 'Ascii');
  const needsCatalog = ['all', 'features', 'case', 'numbering-font'].includes(page);
  useEffect(() => { onSectionChange?.(page); }, [page, onSectionChange]);
  useEffect(() => {
    if (!fontFeaturesSupported || !needsCatalog) return;
    const controller = new AbortController();
    setCatalog(null); setFeatureMessage('Identificando os recursos da fonte…');
    (async () => {
      try {
        if (!queryFace.family) throw Error('A família desta escrita não está disponível para consulta.');
        let result;
        if (window.parent.AscDesktopEditor) result = desktopFontFeatures(window.parent, queryFace.family, queryFace.bold, queryFace.italic);
        else {
          const origin = new URLSearchParams(window.parent.location.search).get('parentOrigin');
          if (!origin) throw Error('O catálogo de fontes não está disponível nesta janela.');
          const url = new URL('/api/font-features', origin);
          url.search = new URLSearchParams({ family: queryFace.family, bold: queryFace.bold ? '1' : '0', italic: queryFace.italic ? '1' : '0' });
          const response = await fetch(url, { credentials: 'include', signal: controller.signal });
          result = await response.json();
          if (!response.ok) throw Error(result.message || 'Não foi possível identificar a fonte.');
        }
        if (controller.signal.aborted) return;
        setCatalog(result); setFeatureMessage(result.features.length ? '' : 'A fonte não informa recursos OpenType adicionais.');
      } catch (error) { if (!controller.signal.aborted) setFeatureMessage(error.message); }
    })();
    return () => controller.abort();
  }, [fontFeaturesSupported, needsCatalog, queryFace.family, queryFace.bold, queryFace.italic]);
  useEffect(() => {
    onFeatureTagsChange?.(catalog ? catalog.features.filter(editableFeature).map(feature => feature.tag) : null);
    return () => onFeatureTagsChange?.(null);
  }, [catalog, onFeatureTagsChange]);
  const families = useMemo(() => [...new Set([...fonts, ...(values.fontFamily ? [values.fontFamily] : [])])].sort((a, b) => a.localeCompare(b)).map(name => ({ value: name, label: name })), [fonts, values.fontFamily]);
  const inheritedOrigins = markerSources(nativeState?.inheritedSources || {});
  const inherited = nativeState?.inherited || {}, toPoints = mm => mm == null ? undefined : mmToPoints(mm);
  const inheritedMeasures = { fontSize: inherited.FontSize, tracking: toPoints(inherited.Spacing), position: toPoints(inherited.Position) };
  const inheritanceFor = (key, label) => inheritanceEnabled && inheritanceVisible ? { label, source: sources[key], inheritedSource: inheritedOrigins[key], inheritedValue: inheritedMeasures[key], onInherit: () => onInherit?.(key) } : false;
  const property = (keys, label, control) => <PropertyOptions key={label} hideMenu label={label} source={keys.map(key => sources[key]).find(source => source?.kind === 'self') || sources[keys[0]]} inheritedSource={inheritedOrigins[keys[0]]} onInherit={() => onChange(Object.fromEntries(keys.map(key => [key, null])))}><PropertyRow label={label}>{control}</PropertyRow></PropertyOptions>;
  const bool = (key, label) => property([key], label, <AppSelect label={label} value={Boolean(values[key])} options={binaryOptions} onValueChange={next => onChange({ [key]: next })} />);
  const ownFeatures = decodeFeatures(ownFontFeatures);
  const compiledFeatures = effectiveFeatures(inheritedFontFeatures, ownFontFeatures);
  const selectedFeatures = decodeFeatures(compiledFeatures);
  const ligatures = ligaturePreferences(nativeState?.values.Ligatures, compiledFeatures);
  const featureSource = tag => ownFeatures[tag] != null || ownFontFeatures === '' ? { kind: 'self', owner: nativeState?.sources.FontFeatures?.owner } : nativeState?.inheritedFeatureSources?.[tag] || nativeState?.inheritedFeatureDefaultSource || nativeState?.inheritedSources.FontFeatures;
  const featureRows = onlyCase => {
    const features = catalog?.features.filter(feature => editableFeature(feature) && !(feature.tag in ligatureFlags) && caseFeatureTags.has(feature.tag) === onlyCase) || [];
    if (!fontFeaturesSupported) return <p className="sd-info">Os recursos da fonte não estão disponíveis nesta versão.</p>;
    if (!catalog) return <p className="sd-info" role="status">{featureMessage}</p>;
    if (!features.length) return <p className="sd-info">Esta face não oferece recursos opcionais deste grupo.</p>;
    if (marker) return <MarkerResources title={false} catalog={{ ...catalog, features }} message={featureMessage} state={nativeState} own={ownFontFeatures} onChange={onChange} />;
    return features.map(feature => {
      const label = featureLabel(feature);
      return <PropertyOptions key={feature.tag} hideMenu label={label} source={featureSource(feature.tag)} inheritDisabled={ownFeatures[feature.tag] == null} onInherit={() => onChange({ fontFeatures: changeFeature(ownFontFeatures, feature.tag, 'inherit') })}><PropertyRow label={label}>
        <AppSelect label={label} value={selectedFeatures[feature.tag] == null ? 'fontDefault' : String(selectedFeatures[feature.tag])} options={featureOptions(feature, ownFontFeatures, inheritedFontFeatures)} onValueChange={next => onChange({ fontFeatures: changeFeature(ownFontFeatures, feature.tag, next) })} />
      </PropertyRow></PropertyOptions>;
    });
  };
  const strike = values.doubleStrike ? 'double' : values.strike ? 'single' : 'none';
  const caseMode = values.caps ? 'caps' : values.smallCaps ? 'smallCaps' : 'normal';
  const show = name => page === 'all' || page === name || marker && page === 'numbering-font' && ['font', 'effects', 'position', 'features'].includes(name);
  return <div className={'sd-font-editor sd-editorial-font' + (marker ? ' sd-font-marker' : ' sd-font-text')}>
    {show('font') && <Island title={marker ? 'Fonte do nível' : 'Fonte'}>
      <PropertyRow label="Família"><FontPicker appearance="search" inheritance={inheritanceFor('fontFamily', 'Família')} label={marker ? 'Família do marcador' : 'Família'} value={mixedFontFamilies(nativeState?.values || {}) ? null : values.fontFamily || ''} placeholder={mixedFontFamilies(nativeState?.values || {}) ? 'Fontes por escrita' : undefined} options={families.length ? families : [{ value: '', label: 'Automática', disabled: true, nonFont: true }]} onValueChange={fontFamily => onChange({ fontFamily })} /></PropertyRow>
      <PropertyRow label="Tamanho"><NumericStepper inheritance={inheritanceFor('fontSize', 'Tamanho da fonte')} label={marker ? 'Tamanho do marcador' : 'Tamanho da fonte'} value={values.fontSize == null ? undefined : values.fontSize / 2} unit="pt" min={.5} max={1638} step={.5} onValueChange={next => onChange({ fontSize: Math.round(next * 2) })} /></PropertyRow>
    </Island>}
    {show('effects') && <Island title={marker ? 'Formato do marcador' : 'Formato'}>
      {bool('bold', 'Negrito')}{bool('italic', 'Itálico')}{bool('underline', 'Sublinhado')}
      {property(['strike', 'doubleStrike'], 'Tachado', <AppSelect label="Tachado" value={strike} options={[{ value: 'none', label: 'Nenhum' }, { value: 'single', label: 'Simples' }, ...(!marker ? [{ value: 'double', label: 'Duplo' }] : strike === 'double' ? [{ value: 'double', label: 'Duplo importado', disabled: true }] : [])]} onValueChange={next => onChange({ strike: next === 'single', doubleStrike: next === 'double' })} />)}
      {marker ? property(['vertAlign'], 'Posição', <AppSelect label="Posição do marcador" value={values.vertAlign || 'baseline'} options={[{ value: 'baseline', label: 'Normal' }, { value: 'superscript', label: 'Sobrescrito' }, { value: 'subscript', label: 'Subscrito' }]} onValueChange={vertAlign => onChange({ vertAlign })} />) : <>{['superscript', 'subscript'].map((mode, i) => property(['vertAlign'], i ? 'Subscrito' : 'Sobrescrito', <AppSelect label={i ? 'Subscrito' : 'Sobrescrito'} value={values.vertAlign === mode} options={binaryOptions} onValueChange={next => onChange({ vertAlign: next ? mode : values.vertAlign === mode ? 'baseline' : values.vertAlign })} />))}</>}
    </Island>}
    {show('color') && <Island title={marker ? 'Marcador do nível' : 'Texto'}>
      <PropertyOptions hideMenu label={marker ? 'Cor do marcador' : 'Cor da fonte'} source={nativeState?.sources.Color} inheritedSource={nativeState?.inheritedSources.Color} onInherit={() => onChange({ textPaint: null })}><PropertyRow label={marker ? 'Cor do marcador' : 'Cor da fonte'}><NativeColorPicker allowAutomatic label={marker ? 'Cor do marcador' : 'Cor da fonte'} value={nativeState?.values.Color} themeColors={themeColors} onChange={textPaint => onChange({ textPaint })} /></PropertyRow></PropertyOptions>
      {property(['highlight'], marker ? 'Realce do marcador' : 'Realce', <AppSelect label={marker ? 'Realce do marcador' : 'Realce'} value={values.highlight || 'none'} options={highlights} onValueChange={highlight => onChange({ highlight })} />)}
      <PropertyOptions hideMenu label={shadingLabel} source={nativeState?.sources.Shd} inheritedSource={nativeState?.inheritedSources.Shd} onInherit={() => onChange({ textShading: null })}><PropertyRow label={shadingLabel}><ShadingPicker label={shadingLabel} state={nativeState} themeColors={themeColors} onChange={onChange} /></PropertyRow></PropertyOptions>
    </Island>}
    {show('position') && <Island title="Espaçamento e linha de base">
      <PropertyRow label="Espaçamento"><NumericStepper inheritance={inheritanceFor('tracking', 'Espaçamento')} label="Espaçamento" value={(values.tracking || 0) / 20} unit="pt" min={-20} max={100} step={.5} onValueChange={next => onChange({ tracking: Math.round(next * 20) })} /></PropertyRow>
      <PropertyRow label="Deslocamento"><NumericStepper inheritance={inheritanceFor('position', 'Deslocamento')} label="Deslocamento" value={(values.position || 0) / 2} unit="pt" min={-100} max={100} step={.5} onValueChange={next => onChange({ position: Math.round(next * 2) })} /></PropertyRow>
    </Island>}
    {show('case') && <Island title={marker ? 'Caixa do marcador' : 'Efeitos de caixa'}>
      {property(['caps', 'smallCaps'], marker ? 'Caixa do marcador' : 'Caixa', <AppSelect label={marker ? 'Caixa do marcador' : 'Caixa'} value={caseMode} options={[{ value: 'normal', label: 'Normal' }, { value: 'caps', label: 'Maiúsculas' }, { value: 'smallCaps', label: 'Versaletes' }]} onValueChange={next => onChange({ caps: next === 'caps', smallCaps: next === 'smallCaps' })} />)}
      {featureRows(true)}
    </Island>}
    {show('features') && <>
      {!marker && <Island title="Ligaturas">{Object.entries(ligatureLabels).map(([tag, label]) => <PropertyOptions key={tag} hideMenu label={label} source={selectedFeatures[tag] != null ? featureSource(tag) : nativeState?.sources.Ligatures} onInherit={() => onChange(inheritLigatures(ownFontFeatures))}><PropertyRow label={label}><input type="checkbox" aria-label={label} checked={ligatures[tag]} onChange={event => onChange(changeLigature(nativeState?.values.Ligatures, compiledFeatures, ownFontFeatures, tag, event.target.checked))} /></PropertyRow></PropertyOptions>)}</Island>}
      <Island title={marker ? 'Recursos do marcador' : 'Recursos OpenType'}>{marker ? <MarkerResources title={false} catalog={catalog ? { ...catalog, features: catalog.features.filter(feature => !caseFeatureTags.has(feature.tag)) } : null} message={featureMessage} state={nativeState} own={ownFontFeatures} onChange={onChange} /> : featureRows(false)}</Island>
    </>}
  </div>;
}

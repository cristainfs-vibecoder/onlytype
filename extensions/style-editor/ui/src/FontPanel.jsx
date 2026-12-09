import { t, getUILanguage } from './shared/i18n/index.js';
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
const ligatureLabels = { liga: t('editor.features.liga'), clig: t('editor.features.clig'), dlig: t('editor.features.dlig'), hlig: t('editor.features.hlig') };
const binaryOptions = [{ value: false, label: t('common.disabled') }, { value: true, label: t('common.enabled') }];

export function FontPanel({ page = 'all', values, fonts, highlights, onChange, fontFeaturesSupported, ownFontFeatures, inheritedFontFeatures, nativeState, themeColors, shadingLabel = t('editor.shading.character'), context = 'text', onSectionChange, onFeatureTagsChange, inheritanceEnabled = false, sources = {}, onInherit }) {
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
    setCatalog(null); setFeatureMessage(t('editor.resources.identifying'));
    (async () => {
      try {
        if (!queryFace.family) throw Error(t('errors.scriptFontUnavailable'));
        let result;
        if (window.parent.AscDesktopEditor) result = desktopFontFeatures(window.parent, queryFace.family, queryFace.bold, queryFace.italic);
        else {
          const origin = new URLSearchParams(window.parent.location.search).get('parentOrigin');
          if (!origin) throw Error(t('errors.fontCatalogUnavailable'));
          const url = new URL('/api/font-features', origin);
          url.search = new URLSearchParams({ family: queryFace.family, bold: queryFace.bold ? '1' : '0', italic: queryFace.italic ? '1' : '0' });
          const response = await fetch(url, { credentials: 'include', signal: controller.signal });
          result = await response.json();
          if (!response.ok) throw Error(result.message || t('errors.identifyFont'));
        }
        if (controller.signal.aborted) return;
        setCatalog(result); setFeatureMessage(result.features.length ? '' : t('editor.resources.noneReported'));
      } catch (error) { if (!controller.signal.aborted) setFeatureMessage(error.message); }
    })();
    return () => controller.abort();
  }, [fontFeaturesSupported, needsCatalog, queryFace.family, queryFace.bold, queryFace.italic]);
  useEffect(() => {
    onFeatureTagsChange?.(catalog ? catalog.features.filter(editableFeature).map(feature => feature.tag) : null);
    return () => onFeatureTagsChange?.(null);
  }, [catalog, onFeatureTagsChange]);
  const families = useMemo(() => [...new Set([...fonts, ...(values.fontFamily ? [values.fontFamily] : [])])].sort((a, b) => a.localeCompare(b, getUILanguage())).map(name => ({ value: name, label: name })), [fonts, values.fontFamily]);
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
    if (!fontFeaturesSupported) return <p className="sd-info">{t('errors.fontFeaturesUnavailable')}</p>;
    if (!catalog) return <p className="sd-info" role="status">{featureMessage}</p>;
    if (!features.length) return <p className="sd-info">{t('editor.resources.noOptional')}</p>;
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
    {show('font') && <Island title={marker ? t('editor.font.level') : t('editor.font')}>
      <PropertyRow label={t('editor.font.family')}><FontPicker appearance="search" inheritance={inheritanceFor('fontFamily', t('editor.font.family'))} label={marker ? t('editor.font.markerFamily') : t('editor.font.family')} value={mixedFontFamilies(nativeState?.values || {}) ? null : values.fontFamily || ''} placeholder={mixedFontFamilies(nativeState?.values || {}) ? t('editor.font.byScript') : undefined} options={families.length ? families : [{ value: '', label: t('common.automaticFeminine'), disabled: true, nonFont: true }]} onValueChange={fontFamily => onChange({ fontFamily })} /></PropertyRow>
      <PropertyRow label={t('editor.font.sizeShort')}><NumericStepper inheritance={inheritanceFor('fontSize', t('editor.font.size'))} label={marker ? t('editor.font.markerSize') : t('editor.font.size')} value={values.fontSize == null ? undefined : values.fontSize / 2} unit="pt" min={.5} max={1638} step={.5} onValueChange={next => onChange({ fontSize: Math.round(next * 2) })} /></PropertyRow>
    </Island>}
    {show('effects') && <Island title={marker ? t('editor.font.markerFormat') : t('editor.font.format')}>
      {bool('bold', t('editor.font.bold'))}{bool('italic', t('editor.font.italic'))}{bool('underline', t('editor.font.underline'))}
      {property(['strike', 'doubleStrike'], t('editor.font.strike'), <AppSelect label={t('editor.font.strike')} value={strike} options={[{ value: 'none', label: t('common.none') }, { value: 'single', label: t('editor.numbering.simple') }, ...(!marker ? [{ value: 'double', label: t('editor.font.double') }] : strike === 'double' ? [{ value: 'double', label: t('editor.font.importedDouble'), disabled: true }] : [])]} onValueChange={next => onChange({ strike: next === 'single', doubleStrike: next === 'double' })} />)}
      {marker ? property(['vertAlign'], t('editor.position'), <AppSelect label={t('editor.font.markerPosition')} value={values.vertAlign || 'baseline'} options={[{ value: 'baseline', label: t('editor.font.normal') }, { value: 'superscript', label: t('editor.font.superscript') }, { value: 'subscript', label: t('editor.font.subscript') }]} onValueChange={vertAlign => onChange({ vertAlign })} />) : <>{['superscript', 'subscript'].map((mode, i) => property(['vertAlign'], i ? t('editor.font.subscript') : t('editor.font.superscript'), <AppSelect label={i ? t('editor.font.subscript') : t('editor.font.superscript')} value={values.vertAlign === mode} options={binaryOptions} onValueChange={next => onChange({ vertAlign: next ? mode : values.vertAlign === mode ? 'baseline' : values.vertAlign })} />))}</>}
    </Island>}
    {show('color') && <Island title={marker ? t('editor.numbering.levelMarker') : t('editor.text')}>
      <PropertyOptions hideMenu label={marker ? t('editor.font.markerColor') : t('editor.font.color')} source={nativeState?.sources.Color} inheritedSource={nativeState?.inheritedSources.Color} onInherit={() => onChange({ textPaint: null })}><PropertyRow label={marker ? t('editor.font.markerColor') : t('editor.font.color')}><NativeColorPicker allowAutomatic label={marker ? t('editor.font.markerColor') : t('editor.font.color')} value={nativeState?.values.Color} themeColors={themeColors} onChange={textPaint => onChange({ textPaint })} /></PropertyRow></PropertyOptions>
      {property(['highlight'], marker ? t('editor.font.markerHighlight') : t('editor.font.highlight'), <AppSelect label={marker ? t('editor.font.markerHighlight') : t('editor.font.highlight')} value={values.highlight || 'none'} options={highlights} onValueChange={highlight => onChange({ highlight })} />)}
      <PropertyOptions hideMenu label={shadingLabel} source={nativeState?.sources.Shd} inheritedSource={nativeState?.inheritedSources.Shd} onInherit={() => onChange({ textShading: null })}><PropertyRow label={shadingLabel}><ShadingPicker label={shadingLabel} state={nativeState} themeColors={themeColors} onChange={onChange} /></PropertyRow></PropertyOptions>
    </Island>}
    {show('position') && <Island title={t('editor.font.spacingBaseline')}>
      <PropertyRow label={t('editor.spacing')}><NumericStepper inheritance={inheritanceFor('tracking', t('editor.spacing'))} label={t('editor.spacing')} value={(values.tracking || 0) / 20} unit="pt" min={-20} max={100} step={.5} onValueChange={next => onChange({ tracking: Math.round(next * 20) })} /></PropertyRow>
      <PropertyRow label={t('editor.font.offset')}><NumericStepper inheritance={inheritanceFor('position', t('editor.font.offset'))} label={t('editor.font.offset')} value={(values.position || 0) / 2} unit="pt" min={-100} max={100} step={.5} onValueChange={next => onChange({ position: Math.round(next * 2) })} /></PropertyRow>
    </Island>}
    {show('case') && <Island title={marker ? t('editor.font.markerCase') : t('editor.font.caseEffects')}>
      {property(['caps', 'smallCaps'], marker ? t('editor.font.markerCase') : t('editor.font.case'), <AppSelect label={marker ? t('editor.font.markerCase') : t('editor.font.case')} value={caseMode} options={[{ value: 'normal', label: t('editor.font.normal') }, { value: 'caps', label: t('editor.uppercase') }, { value: 'smallCaps', label: t('editor.smallCaps') }]} onValueChange={next => onChange({ caps: next === 'caps', smallCaps: next === 'smallCaps' })} />)}
      {featureRows(true)}
    </Island>}
    {show('features') && <>
      {!marker && <Island title={t('editor.resources.ligatures')}>{Object.entries(ligatureLabels).map(([tag, label]) => <PropertyOptions key={tag} hideMenu label={label} source={selectedFeatures[tag] != null ? featureSource(tag) : nativeState?.sources.Ligatures} onInherit={() => onChange(inheritLigatures(ownFontFeatures))}><PropertyRow label={label}><input type="checkbox" aria-label={label} checked={ligatures[tag]} onChange={event => onChange(changeLigature(nativeState?.values.Ligatures, compiledFeatures, ownFontFeatures, tag, event.target.checked))} /></PropertyRow></PropertyOptions>)}</Island>}
      <Island title={marker ? t('editor.resources.marker') : t('editor.resources.openType')}>{marker ? <MarkerResources title={false} catalog={catalog ? { ...catalog, features: catalog.features.filter(feature => !caseFeatureTags.has(feature.tag)) } : null} message={featureMessage} state={nativeState} own={ownFontFeatures} onChange={onChange} /> : featureRows(false)}</Island>
    </>}
  </div>;
}

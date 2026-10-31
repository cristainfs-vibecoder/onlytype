import { useInheritanceScope } from './shared/components/InheritanceContext.jsx';
import { originControlLabel } from './inheritance-presentation.js';
import { markerSources } from './numbering-draft-state.js';
import { useEffect, useMemo, useState } from 'react';
import { TextBoldRegular, TextItalicRegular, TextUnderlineRegular, TextSuperscriptRegular, TextSubscriptRegular, TextTRegular, ArrowUndoRegular } from '@fluentui/react-icons';
import { AppSelect, NumericStepper, IconButton, Toggle, Button } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { ShadingPicker } from './shared/components/ShadingPicker.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { OriginTooltip } from './shared/components/OriginTooltip.jsx';
import { sourceLabel, groupPropertySource } from './character-inheritance.js';
import { Island } from './Island.jsx';
import { FontScriptsPanel } from './FontScriptsPanel.jsx';
import { MarkerResources } from './MarkerResources.jsx';
import { MarkerFormatting } from './MarkerFormatting.jsx';
import { MarkerFontControls } from './MarkerFontControls.jsx';
import { LanguageField } from './LanguagePanel.jsx';
import { CatalogPicker } from './shared/components/CatalogPicker.jsx';
import { changeFeature, decodeFeatures, effectiveFeatures, featureLabel, featureOptions, featureToggleValue, ligatureFlags, ligaturePreferences, changeLigature, inheritLigatures, fontQueryFace, mixedFontFamilies } from './font-features.js';

import { editableFeature, inheritEditableFeatures } from './brazil-authoring.js';

const ligatureLabels = { liga: 'Comuns', clig: 'Contextuais', dlig: 'Discricionárias', hlig: 'Históricas' };

export function FontPanel({ values, fonts, highlights, onChange, fontFeaturesSupported, ownFontFeatures, inheritedFontFeatures, nativeState, themeColors, shadingLabel = 'Fundo do caractere', context = 'text', onSectionChange, onFeatureTagsChange, inheritanceEnabled = false, sources = {}, onInherit, onInheritAll }) {
  const { presentation } = useInheritanceScope();
  const unified = context === 'text';
  const ResourceIsland = unified ? Island : 'section';
  const [section, setSection] = useState('basic');
  useEffect(() => { onSectionChange?.(unified ? 'combined' : section); }, [section, unified, onSectionChange]);
  const fontTabs = [['basic', context === 'marker' ? 'Formatação' : 'Básico'], ['scripts', 'Escritas'], ['features', context === 'marker' ? 'Recursos' : 'Recursos da fonte']];
  const [catalog, setCatalog] = useState(null);
  const [featureMessage, setFeatureMessage] = useState('');
  const [querySlot, setQuerySlot] = useState('Ascii');
  const queryFace = fontQueryFace(nativeState?.values || {}, querySlot);
  useEffect(() => {
    if (!fontFeaturesSupported || context !== 'marker' && !unified && section !== 'features') return;
    const controller = new AbortController();
    setCatalog(null);
    setFeatureMessage('Identificando os recursos da fonte…');
    (async () => {
      try {
        const origin = new URLSearchParams(window.parent.location.search).get('parentOrigin');
        if (!origin) throw Error('O catálogo de fontes não está disponível nesta janela.');
        if (!queryFace.family) throw Error('A família desta escrita não está disponível para consulta.');
        const url = new URL('/api/font-features', origin);
        url.search = new URLSearchParams({ family: queryFace.family, bold: queryFace.bold ? '1' : '0', italic: queryFace.italic ? '1' : '0' });
        const response = await fetch(url, { credentials: 'include', signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw Error(result.message || 'Não foi possível identificar a fonte.');
        if (controller.signal.aborted) return;
        setCatalog(result);
        setFeatureMessage(result.features.length ? '' : 'A fonte não informa recursos OpenType adicionais.');
      } catch (error) { if (!controller.signal.aborted) setFeatureMessage(error.message); }
    })();
    return () => controller.abort();
  }, [fontFeaturesSupported, section, unified, context, queryFace.family, queryFace.bold, queryFace.italic]);
  useEffect(() => {
    onFeatureTagsChange?.(catalog ? catalog.features.filter(editableFeature).map(feature => feature.tag) : null);
    return () => onFeatureTagsChange?.(null);
  }, [catalog, onFeatureTagsChange]);
  const resetAction = (key, label, keys = [key]) => ({ label: 'Herdar ' + label, name: label.charAt(0).toUpperCase() + label.slice(1),
    state: sources[key]?.kind !== 'self' ? 'inherit' : String(values[key]),
    choices: [{ value: 'inherit', label: originControlLabel(inheritedOrigins[key], presentation) }, ...(key === 'vertAlign' ? [['baseline', 'Normal'], ['superscript', 'Sobrescrito'], ['subscript', 'Subscrito']] : [['true', 'Ligado'], ['false', 'Desligado']]).map(([value,label]) => ({value,label}))],
    onStateChange: next => next === 'inherit' ? onInherit?.(key) : onChange({ [key]: key === 'vertAlign' ? next : next === 'true' }),
    source: keys.map(name => sources[name]).find(source => source?.kind === 'self') || sources[key],
    disabled: !inheritanceEnabled, onInherit: () => onInherit?.(key) });
  const heading = (label, actions) => <div className="sd-font-field-heading"><PropertyOptions hideMenu={unified} group={actions.length > 1 || label === 'Posição'} label={label} actions={actions} originLabel="Opções de herança"><span>{label}</span></PropertyOptions></div>;
  const ownOrigin = key => sources[key];
  const inheritedOrigins = markerSources(nativeState?.inheritedSources || {});
  const inheritanceFor = (key, label) => inheritanceEnabled ? { label, source: sources[key], inheritedSource: inheritedOrigins[key], onInherit: () => onInherit?.(key) } : null;
  const ownFeatures = decodeFeatures(ownFontFeatures);
  const compiledFeatures = effectiveFeatures(inheritedFontFeatures, ownFontFeatures);
  const selectedFeatures = decodeFeatures(compiledFeatures);
  const ligatures = ligaturePreferences(nativeState?.values.Ligatures, compiledFeatures);
  const featureSource = tag => ownFeatures[tag] != null || ownFontFeatures === '' ? { kind: 'self', owner: nativeState?.sources.FontFeatures?.owner } : nativeState?.inheritedFeatureSources?.[tag] || nativeState?.inheritedFeatureDefaultSource || nativeState?.inheritedSources.FontFeatures;
  const ligatureSource = tag => selectedFeatures[tag] != null ? featureSource(tag) : nativeState?.sources.Ligatures;
  const ownsLigatures = nativeState?.sources.Ligatures?.kind === 'self' || Object.keys(ligatureFlags).some(tag => ownFeatures[tag] != null);
  const mixedFamilies = mixedFontFamilies(nativeState?.values || {});
  const families = useMemo(() => [...new Set([...fonts, ...(values.fontFamily ? [values.fontFamily] : [])])].sort((first, second) => first.localeCompare(second)).map(name => ({ value: name, label: name })), [fonts, values.fontFamily]);
  const toggle = (key, label, Icon) => <OriginTooltip label={label} value={values[key] ? 'Ativado' : 'Desativado'} source={ownOrigin(key)}><IconButton label={label} title={undefined} aria-pressed={Boolean(values[key])} onClick={() => onChange({ [key]: !values[key] })}><Icon aria-hidden="true" /></IconButton></OriginTooltip>;
  const script = (next, label, Icon) => <OriginTooltip label={label} value={values.vertAlign === next ? 'Ativado' : 'Desativado'} source={ownOrigin('vertAlign')}><IconButton label={label} title={undefined} aria-pressed={values.vertAlign === next} onClick={() => onChange({ vertAlign: values.vertAlign === next ? 'baseline' : next })}><Icon aria-hidden="true" /></IconButton></OriginTooltip>;
  const glyph = (family, index) => <span aria-hidden="true" className="sd-font-glyph" style={{ maskImage: 'url(/sdkjs-plugins/local-style-editor/font-glyphs/' + family + '-' + index + '.svg)' }} />;
  const formatSource = groupPropertySource(['bold', 'italic', 'underline'].map(key => ({ key, label: {bold:'Negrito',italic:'Itálico',underline:'Sublinhado',vertAlign:'Posição'}[key], source: sources[key] })), null);
  const groupOrigin = source => source?.kind === 'mixed' ? 'Origens distintas' : source?.kind === 'self' ? 'Definido neste estilo' : originControlLabel(source);
  const strike = values.doubleStrike ? 'double' : values.strike ? 'single' : 'none';
  const strikeSource = groupPropertySource([{ key: 'single', label: 'Tachado simples', source: sources.strike }, { key: 'double', label: 'Tachado duplo', source: sources.doubleStrike }], strike === 'none' ? null : strike);
  const caseMode = values.caps ? 'caps' : values.smallCaps ? 'smallCaps' : 'normal';
  const caseSource = groupPropertySource([{ key: 'caps', label: 'Maiúsculas', source: sources.caps }, { key: 'smallCaps', label: 'Versaletes', source: sources.smallCaps }], caseMode === 'normal' ? null : caseMode);
  const setStrike = next => onChange({ strike: next === 'single', doubleStrike: next === 'double' });
  const resources = <>
    {fontFeaturesSupported && (context === 'marker' ? <MarkerResources catalog={catalog} message={featureMessage} querySlot={querySlot} onQueryChange={setQuerySlot} state={nativeState} own={ownFontFeatures} inherited={inheritedFontFeatures} onChange={onChange} /> : <div className="sd-font-resources-area">
      {!unified && <div className="sd-font-query">
        <PropertyRow label="Consultar fonte" stacked><AppSelect label="Consultar fonte" value={querySlot} options={[{ value: 'Ascii', label: 'Latina básica' }, { value: 'HAnsi', label: 'Latina estendida' }, { value: 'EastAsia', label: 'Asiática' }, { value: 'CS', label: 'Complexa' }]} onValueChange={setQuerySlot} /></PropertyRow>
        <PropertyRow label="Face resolvida" stacked><p className="sd-font-face" role="status">{catalog ? catalog.family + ' · ' + catalog.style : featureMessage}</p></PropertyRow>
      </div>}
      <div className="sd-font-resource-catalog">
      <ResourceIsland title={unified ? "Recursos da fonte" : undefined} className="sd-ligatures" aria-label="Ligaturas">
        <PropertyOptions hideMenu={unified} label="Ligaturas" originLabel={ownsLigatures ? undefined : 'Preferências herdadas'} source={ownsLigatures ? { kind: 'self', owner: nativeState?.sources.Ligatures?.owner || nativeState?.sources.FontFeatures?.owner } : { kind: 'document' }} onInherit={() => onChange(inheritLigatures(ownFontFeatures))} resetLabel="Usar ligaturas herdadas" menuChildren={Object.keys(ligatureFlags).map(tag => <div className="sd-property-menu-origin" key={tag}>{featureLabel({ tag, name: tag })}: {sourceLabel(ligatureSource(tag))}</div>)}>
          <h3>Ligaturas</h3>
        </PropertyOptions>
        <div className="sd-ligature-grid">{Object.entries(ligatureLabels).map(([tag, label]) => <label key={tag}><input type="checkbox" checked={ligatures[tag]} onChange={event => onChange(changeLigature(nativeState?.values.Ligatures, compiledFeatures, ownFontFeatures, tag, event.target.checked))} />{label}</label>)}</div>
      </ResourceIsland>
      <Island title="Outros recursos da fonte" className="sd-font-resources">
      {featureMessage && <p className="sd-info" role="status">{featureMessage}</p>}
      {catalog && <>
        <div className="sd-font-features">
          {catalog.features.filter(feature => editableFeature(feature) && !(feature.tag in ligatureFlags)).map(feature => {
            const booleanValue = featureToggleValue(feature, selectedFeatures[feature.tag]);
            return <PropertyRow key={feature.tag} label={featureLabel(feature)}>
            <PropertyOptions hideMenu={unified} label={featureLabel(feature)} source={featureSource(feature.tag)} inheritDisabled={ownFeatures[feature.tag] == null} onInherit={() => onChange({ fontFeatures: changeFeature(ownFontFeatures, feature.tag, 'inherit') })}>
              {booleanValue !== undefined ? <Toggle label="" labelText={featureLabel(feature)} value={booleanValue} onValueChange={next => onChange({ fontFeatures: changeFeature(ownFontFeatures, feature.tag, next ? '1' : '0') })} /> : <AppSelect label={featureLabel(feature)} value={selectedFeatures[feature.tag] == null ? 'fontDefault' : String(selectedFeatures[feature.tag])} options={featureOptions(feature, ownFontFeatures, inheritedFontFeatures)} onValueChange={next => onChange({ fontFeatures: changeFeature(ownFontFeatures, feature.tag, next) })} />}
            </PropertyOptions>
          </PropertyRow>; })}
        </div>
      </>}
    </Island></div>
      {context === 'marker' && <Button className="sd-marker-inherit-resources" disabled={!catalog} title="Restaura os recursos oferecidos e as ligaturas herdadas pelo nível." onClick={() => onChange(inheritEditableFeatures(ownFontFeatures, catalog.features.filter(editableFeature).map(feature => feature.tag)))}><ArrowUndoRegular aria-hidden="true" />Acompanhar recursos do texto</Button>}
    </div>)}
        {!fontFeaturesSupported && <p className="sd-info">Os recursos da fonte não estão disponíveis nesta versão.</p>}
</>;
  const basic = <>    <section className="sd-font-main" role="group" aria-label="Fonte">
      <Island title="Família e formato" className="sd-font-family-island">
      {context !== 'marker' && <div className="sd-font-row">
        <div className="sd-font-family">
          {heading('Família', [resetAction('fontFamily', 'família')])}
          <CatalogPicker inheritance={inheritanceFor('fontFamily', 'Família')} label="Família" value={mixedFamilies ? null : values.fontFamily || ''} placeholder={mixedFamilies ? 'Fontes por escrita' : undefined} options={families.length ? families : [{ value: '', label: 'Automática', disabled: true }]} onValueChange={next => onChange({ fontFamily: next })} renderOption={option => <span style={{ fontFamily: `"${option.label.replaceAll('"', '')}", serif` }}>{option.label}</span>} />
        </div>
        <div className="sd-font-size">
          {heading('Tamanho', [resetAction('fontSize', 'tamanho')])}
          <NumericStepper inheritance={inheritanceFor('fontSize', 'Tamanho da fonte')} label="Tamanho da fonte" value={values.fontSize == null ? undefined : values.fontSize / 2} unit="pt" min={.5} max={1638} step={.5} onValueChange={next => onChange({ fontSize: Math.round(next * 2) })} />
        </div>
      </div>}
      <div className="sd-font-toolbar">
        {context !== 'marker' && <div className="sd-font-format">
          {heading('Formato', [resetAction('bold', 'negrito'), resetAction('italic', 'itálico'), resetAction('underline', 'sublinhado')])}
          <div className="sd-format-bar" role="group" aria-label="Formato do caractere">
            {toggle('bold', 'Negrito', TextBoldRegular)}{toggle('italic', 'Itálico', TextItalicRegular)}{toggle('underline', 'Sublinhado', TextUnderlineRegular)}
          </div>{presentation === 'character' && <span className="sd-group-origin" title={sourceLabel(formatSource)}>{groupOrigin(formatSource)}</span>}
        </div>}
        <div className="sd-font-position">
          {heading('Posição', [resetAction('vertAlign', 'posição')])}
          <div className="sd-format-bar" role="group" aria-label="Posição do caractere">{script('superscript', 'Sobrescrito', TextSuperscriptRegular)}{script('subscript', 'Subscrito', TextSubscriptRegular)}</div>
        </div>
        <div className="sd-font-exclusive">
          {heading('Tachado', [resetAction('strike', 'tachado simples'), resetAction('doubleStrike', 'tachado duplo')])}
          <div role="group" aria-label="Tachado" className="sd-font-exclusive-buttons">{[['none', 'Sem tachado'], ['single', 'Tachado simples'], ...(context === 'marker' ? [] : [['double', 'Tachado duplo']])].map(([mode, label], index) => <OriginTooltip key={mode} label="Tachado" value={mode === 'none' ? 'Nenhum' : mode === 'single' ? 'Simples' : 'Duplo'} source={mode === 'none' ? strikeSource : mode === 'single' ? sources.strike : sources.doubleStrike}>
            <IconButton label={label} title={undefined} aria-pressed={strike === mode} onClick={() => setStrike(mode)}>{glyph('strike', index)}</IconButton>
          </OriginTooltip>)}</div>{presentation === 'character' && <span className="sd-group-origin">{groupOrigin(strikeSource)}</span>}{context === 'marker' && strike === 'double' && <span className="sd-imported-value">Tachado duplo importado</span>}
        </div>
        <div className="sd-font-exclusive">
          {heading('Caixa', [resetAction('caps', 'maiúsculas'), resetAction('smallCaps', 'versaletes')])}
          <div role="group" aria-label="Caixa" className="sd-font-exclusive-buttons">{[['normal', 'Caixa normal'], ['caps', 'Maiúsculas'], ['smallCaps', 'Versalete']].map(([mode, label], index) => <OriginTooltip key={mode} label="Caixa" value={label} source={mode === 'normal' ? caseSource : sources[mode]}>
            <IconButton label={label} title={undefined} aria-pressed={(values.caps ? 'caps' : values.smallCaps ? 'smallCaps' : 'normal') === mode} onClick={() => onChange({ caps: mode === 'caps', smallCaps: mode === 'smallCaps' })}>{glyph('case', index)}</IconButton>
          </OriginTooltip>)}</div>{presentation === 'character' && <span className="sd-group-origin">{groupOrigin(caseSource)}</span>}
        </div>
        {context === 'marker' && <div className="sd-font-exclusive">
          {heading('Posição', [resetAction('vertAlign', 'posição')])}
          <div role="group" aria-label="Posição do marcador" className="sd-font-exclusive-buttons"><OriginTooltip label="Posição" value="Normal" source={sources.vertAlign}><IconButton label="Posição normal" title={undefined} aria-pressed={values.vertAlign === 'baseline'} onClick={() => onChange({ vertAlign: 'baseline' })}><TextTRegular aria-hidden="true" /></IconButton></OriginTooltip>{script('superscript', 'Sobrescrito', TextSuperscriptRegular)}{script('subscript', 'Subscrito', TextSubscriptRegular)}</div>
        </div>}
      </div>
      </Island>
      <Island title="Cor" className="sd-font-color-island"><div className="sd-font-colors">
        {context !== 'marker' && <PropertyRow label="Cor" stacked><PropertyOptions hideMenu={context !== 'marker'} label="Cor" source={nativeState?.sources.Color} inheritedSource={nativeState?.inheritedSources.Color} onInherit={() => onChange({ textPaint: null })}><NativeColorPicker allowAutomatic label="Cor da fonte" value={nativeState?.values.Color} themeColors={themeColors} onChange={next => onChange({ textPaint: next })} /></PropertyOptions></PropertyRow>}
        <PropertyRow label="Realce" stacked><PropertyOptions hideMenu={context !== 'marker'} label="Realce" source={sources.highlight} inheritedSource={inheritedOrigins.highlight} onInherit={() => onInherit?.('highlight')}><AppSelect label="Realce" value={values.highlight || 'none'} options={highlights} onValueChange={next => onChange({ highlight: next })} /></PropertyOptions></PropertyRow>
        <PropertyRow label={shadingLabel} stacked><PropertyOptions hideMenu={context !== 'marker'} label={shadingLabel} source={nativeState?.sources.Shd} inheritedSource={nativeState?.inheritedSources.Shd} onInherit={() => onChange({ textShading: null })}><ShadingPicker label={shadingLabel} state={nativeState} themeColors={themeColors} onChange={onChange} /></PropertyOptions></PropertyRow>
        {context === 'marker' && <LanguageField state={nativeState} catalog={window.parent.Asc.g_oLcidIdToNameMap} path="Lang.Val" label="Idioma" onChange={onChange} />}
      </div>
      </Island>
      <Island title="Espaçamento e deslocamento" className="sd-font-spacing-island">
      {context !== 'marker' && <div className="sd-font-measures">
        <div className="sd-font-measure">{heading('Espaçamento', [resetAction('tracking', 'espaçamento')])}<NumericStepper inheritance={inheritanceFor('tracking', 'Espaçamento')} label="Espaçamento" value={(values.tracking || 0) / 20} unit="pt" min={-20} max={100} step={.5} onValueChange={next => onChange({ tracking: Math.round(next * 20) })} /></div>
        <div className="sd-font-measure">{heading('Deslocamento', [resetAction('position', 'deslocamento')])}<NumericStepper inheritance={inheritanceFor('position', 'Deslocamento')} label="Deslocamento" value={(values.position || 0) / 2} unit="pt" min={-100} max={100} step={.5} onValueChange={next => onChange({ position: Math.round(next * 2) })} /></div>
      </div>}
      </Island>
    </section></>;
  if (context === 'marker') return <div className="sd-marker-font-editor"><MarkerFontControls state={nativeState} values={values} fonts={fonts} highlights={highlights} themeColors={themeColors} onChange={onChange} />{resources}</div>;
  return <div className={'sd-font-editor' + (context === 'marker' ? ' sd-font-marker' : ' sd-font-text') + (unified ? ' sd-font-unified' : '')}>
    {!unified && <div className="sd-font-tabs" role="tablist" aria-label="Opções da fonte" aria-orientation={context === 'marker' ? 'horizontal' : 'vertical'} onKeyDown={event => {
      const previous = context === 'marker' ? 'ArrowLeft' : 'ArrowUp', nextKey = context === 'marker' ? 'ArrowRight' : 'ArrowDown';
      if (![previous, nextKey, 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const index = fontTabs.findIndex(([key]) => key === section);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (index + (event.key === nextKey ? 1 : -1) + 3) % 3;
      setSection(fontTabs[next][0]); event.currentTarget.querySelectorAll('[role=tab]')[next].focus();
    }}>{fontTabs.map(([key, label]) => <button key={key} id={'font-tab-' + key} type="button" role="tab" aria-selected={section === key} aria-controls="font-subpanel" tabIndex={section === key ? 0 : -1} onClick={() => setSection(key)}>{label}</button>)}</div>}
    <div id="font-subpanel" role={unified ? 'group' : 'tabpanel'} aria-label={unified ? 'Fonte' : undefined} aria-labelledby={unified ? undefined : 'font-tab-' + section}>
      {unified ? <>{basic}{resources}</> : section === 'scripts' ? <FontScriptsPanel state={nativeState} fonts={fonts} onChange={onChange} context={context} /> : section === 'features' ? resources : <MarkerFormatting state={nativeState} values={values} highlights={highlights} themeColors={themeColors} onChange={onChange} />}
    </div>
  </div>;
}

import { InheritanceProperty } from './shared/components/InheritanceContext.jsx';
import { useRef, useState } from 'react';
import { CheckmarkRegular } from '@fluentui/react-icons';
import { Island } from './Island.jsx';
import { PropertyOptions } from './shared/components/PropertyOptions.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { NativeColorPicker } from './shared/components/NativeColorPicker.jsx';
import { Button } from './shared/components/ui.jsx';
import { shadingDensities, shadingSample } from './paint-state.js';

export function ShadingPanel({ state, themeColors, onChange, changeKey = 'paragraphShading', title = 'Fundo do parágrafo', showOrigin = true }) {
  const refs = useRef([]);
  const [active, setActive] = useState(0);
  if (!state) return <p className="sd-info">O sombreamento nativo não está disponível.</p>;
  const value = state.values.Shd, none = !value || value.none;
  const change = delta => onChange({ [changeKey]: delta });
  const colors = <div className="sd-shading-colors">
    <PropertyRow label="Cor de fundo" stacked><NativeColorPicker label="Cor de fundo" value={value?.base} themeColors={themeColors} none={none} onChange={base => change({ base })} /></PropertyRow>
    <PropertyRow label="Cor do sombreamento" stacked><NativeColorPicker label="Cor do sombreamento" value={value?.foreground} themeColors={themeColors} disabled={none || value?.density === 0} onChange={foreground => change({ foreground })} /></PropertyRow>
  </div>;
  return <InheritanceProperty label={title} scopeLabel={title} source={state.sources.Shd} inheritedSource={state.inheritedSources.Shd} onInherit={() => change(null)}><Island title={title} className="sd-shading-panel" actions={<><Button className="sd-no-shading" aria-pressed={none} onClick={() => change({ none: true })}>{none && <CheckmarkRegular aria-hidden="true" />}Sem fundo</Button>{showOrigin && <PropertyOptions label={title} source={state.sources.Shd} onInherit={() => change(null)} resetLabel="Restaurar herança" />}</>}>
    {colors}
    <div className="sd-shading-density-label">Densidade do sombreamento</div>
    <div role="group" aria-label="Densidade do fundo" className={'sd-shading-densities' + (none ? ' is-disabled' : '')}>{shadingDensities.map((density, index) => <button key={density} type="button" ref={element => { refs.current[index] = element; }} disabled={none} tabIndex={active === index ? 0 : -1} onFocus={() => setActive(index)} aria-label={'Densidade ' + density + '%'} aria-pressed={!none && value.density === density} title={density + '%'} onClick={() => change({ density })} onKeyDown={event => {
      const offsets = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 };
      if (!(event.key in offsets) && !['Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? 24 : (index + offsets[event.key] + 25) % 25;
      refs.current[next]?.focus();
    }}><span className="sd-shading-density-swatch"><span style={{ backgroundColor: shadingSample(value, density) }} /></span>{!none && value.density === density && <span className="sd-shading-density-check" aria-hidden="true">✓</span>}<small>{density}%</small></button>)}</div>
  </Island></InheritanceProperty>;
}

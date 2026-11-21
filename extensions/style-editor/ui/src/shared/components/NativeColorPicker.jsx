import { InheritanceMark, InheritanceTooltip, inheritanceLabel, inheritedProperty, useInheritance, useControlInheritance } from './InheritanceContext.jsx';
import { useId, useRef, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Tooltip } from '@base-ui/react/tooltip';
import { CheckmarkRegular, ChevronDownRegular } from '@fluentui/react-icons';
import { NumericStepper } from './ui.jsx';
import { themeRoles } from '../../paint-state.js';

const fixedColors = ['#333333', '#2047ed', '#b81818', '#287e26', '#ffff00', '#ffffff', '#f78022', '#984873'];
const fixedNames = ['Cinza escuro', 'Azul', 'Vermelho', 'Verde', 'Amarelo', 'Branco', 'Laranja', 'Roxo'];
const paintLabel = value => value?.kind === 'theme' ? (themeRoles.find(([role]) => role === value.theme)?.[1] || value.theme) + (value.tint ? ` ${value.tint > 0 ? '+' : ''}${Number((value.tint * 100).toFixed(3))}%` : value.tint === null ? ' · variação importada' : '') : value?.kind === 'auto' ? 'Automática' : value?.hex?.toUpperCase() || 'Cor importada';

function Samples({ entries, label, selected, onSelect }) {
  const refs = useRef([]);
  const tooltipId = useId();
  const [tooltipIndex, setTooltipIndex] = useState(null);
  const [active, setActive] = useState(() => Math.max(0, entries.findIndex(entry => entry.value === selected)));
  return <div role="group" aria-label={label} className="sd-native-color-samples">{entries.map((entry, index) => <Tooltip.Root key={entry.value} onOpenChange={open => setTooltipIndex(current => open ? index : current === index ? null : current)}>
    <Tooltip.Trigger aria-describedby={tooltipIndex === index ? tooltipId + '-' + index : undefined} render={<button type="button" className="sd-native-color-sample" ref={element => { refs.current[index] = element; }} tabIndex={active === index ? 0 : -1} aria-label={entry.label} aria-pressed={selected === entry.value} onFocus={() => setActive(index)} onClick={() => onSelect(entry.value)} onKeyDown={event => {
      const offsets = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 };
      if (!(event.key in offsets) && !['Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? entries.length - 1 : (index + offsets[event.key] + entries.length) % entries.length;
      refs.current[next]?.focus();
    }} />}><span className="sd-native-color-chip" style={{ backgroundColor: entry.hex }} />{selected === entry.value && <CheckmarkRegular aria-hidden="true" />}</Tooltip.Trigger>
    <Tooltip.Portal container={document.getElementById('root')}><Tooltip.Positioner sideOffset={6}><Tooltip.Popup id={tooltipId + '-' + index} role="tooltip" className="sd-origin-tooltip">{entry.label} · {label}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal>
  </Tooltip.Root>)}</div>;
}

export function NativeColorPicker({ label, value, themeColors = {}, onChange, disabled = false, allowAutomatic = false, none = false, onNone, noneDisabled = false, noneTooltip, inheritance: explicitInheritance }) {
  const context = useInheritance();
  const property = useControlInheritance(explicitInheritance, context);
  const [open, setOpen] = useState(false);
  const [hex, setHex] = useState('');
  const validHex = /^#?[a-f0-9]{6}$/i.test(hex);
  const applyHex = () => { if (validHex) { onChange({ hex: '#' + hex.replace(/^#/, '') }); setOpen(false); } };
  return <Popover.Root open={open} onOpenChange={next => { setOpen(next); if (next) setHex(value?.kind === 'rgb' ? value.hex : ''); }}>
    <InheritanceTooltip property={property}><Popover.Trigger disabled={disabled} className="sd-native-color-trigger" aria-label={label} title={none ? 'Nenhum' : paintLabel(value)}><InheritanceMark property={property} /><span className={'sd-native-color-chip' + (none ? ' is-empty' : '')} style={{ backgroundColor: none ? undefined : value?.hex }} /><span>{['character', 'marker', 'level'].includes(property?.presentation) && inheritedProperty(property) ? inheritanceLabel(property) : none ? 'Nenhum' : ['character', 'marker', 'level'].includes(property?.presentation) && fixedColors.includes(value?.hex?.toLowerCase()) ? fixedNames[fixedColors.indexOf(value.hex.toLowerCase())] : paintLabel(value)}</span><ChevronDownRegular aria-hidden="true" /></Popover.Trigger></InheritanceTooltip>
    <Popover.Portal><Popover.Positioner side="bottom" align={property?.presentation === 'marker' ? 'end' : 'start'} sideOffset={property?.presentation === 'marker' ? 4 : 6} collisionPadding={property?.presentation === 'marker' ? 8 : 12} className="sd-native-color-positioner"><Popover.Popup className="sd-native-color-popup" aria-label={label}>
      {property && <button type="button" className="sd-native-color-special sd-color-inherit" disabled={property.disabled || inheritedProperty(property)} onClick={() => { property.onInherit(); setOpen(false); }}>{inheritanceLabel(property)}</button>}
      {(allowAutomatic || onNone) && <button type="button" className="sd-native-color-special" aria-pressed={allowAutomatic ? value?.kind === 'auto' : none} aria-disabled={!allowAutomatic && noneDisabled || undefined} title={!allowAutomatic ? noneTooltip : undefined} onClick={() => { if (!allowAutomatic && noneDisabled) return; if (allowAutomatic) onChange({ auto: true }); else onNone(); setOpen(false); }}>{allowAutomatic ? 'Automática' : 'Nenhum'}</button>}
      <div className="sd-native-color-label">Cores do tema</div>
      <Samples label="Cor do tema" entries={themeRoles.map(([role, name]) => ({ value: role, label: name, hex: themeColors[role] }))} selected={!none && value?.kind === 'theme' ? value.theme : null} onSelect={theme => onChange({ theme })} />
      <div className="sd-native-color-variation"><span>Variação</span><NumericStepper inheritance={false} label={'Variação de ' + label.toLocaleLowerCase('pt-BR')} value={value?.tint == null ? undefined : Number((value.tint * 100).toFixed(3))} disabled={none || value?.kind !== 'theme'} unit="%" min={-100} max={100} step={1} onValueChange={next => onChange({ tint: next / 100 })} /></div>
      <div className="sd-native-color-label">Cores fixas</div>
      <Samples label="Cor fixa" entries={fixedColors.map((hex, index) => ({ value: hex, hex, label: fixedNames[index] }))} selected={!none && value?.kind === 'rgb' ? value.hex : null} onSelect={hex => { onChange({ hex }); setOpen(false); }} />
      <div className="sd-native-color-hex"><input className="sd-text-input" aria-label={'HEX de ' + label.toLocaleLowerCase('pt-BR')} placeholder="#RRGGBB" value={hex} spellCheck={false} maxLength={7} aria-invalid={Boolean(hex && !validHex)} onChange={event => setHex(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); applyHex(); } }} /><button type="button" className="sd-native-color-use" disabled={!validHex} onClick={applyHex}>Usar</button></div>
    </Popover.Popup></Popover.Positioner></Popover.Portal>
  </Popover.Root>;
}

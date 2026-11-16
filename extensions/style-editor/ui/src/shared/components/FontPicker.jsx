import { useEffect, useRef, useState } from 'react';
import { ChevronDownRegular, SearchRegular } from '@fluentui/react-icons';
import { CatalogPicker } from './CatalogPicker.jsx';
import { InheritanceMark, InheritanceTooltip, inheritanceLabel, inheritedProperty, useInheritance, useControlInheritance } from './InheritanceContext.jsx';
import { nativeFontSource, openNativeFontPicker } from '../../native-font-picker.js';

const nativeEnabled = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('nativeFonts') === '1';

export function FontPicker({ label, value, options, onValueChange, disabled = false, placeholder, appearance = 'select', inheritance }) {
  const property = useControlInheritance(inheritance, useInheritance());
  const ref = useRef(null);
  const cleanup = useRef(null);
  const [open, setOpen] = useState(false);
  const [fallback, setFallback] = useState(false);
  useEffect(() => () => cleanup.current?.(), []);

  const inherited = inheritedProperty(property);
  const showOrigin = inherited && ['character', 'marker', 'level'].includes(property?.presentation);
  const inherit = property && { value: '__inherit__', label: inheritanceLabel(property), disabled: property.disabled || inherited, nonFont: true };
  const selected = showOrigin ? inherit : options.find(item => item.value === value);
  const source = !fallback && nativeEnabled() ? nativeFontSource(window.parent) : null;
  if (!source) return <CatalogPicker {...{ label, value, options, onValueChange, disabled, placeholder, appearance, inheritance }}
    renderOption={option => option.nonFont ? option.label : <span className="sd-font-family-option" style={{ fontFamily: `"${option.label.replaceAll('"', '')}", serif` }}>{option.label}</span>} />;

  function choose() {
    if (cleanup.current) return;
    try {
      const dispose = openNativeFontPicker({
        frame: window.frameElement, anchor: ref.current, source, label, placeholder, value: selected?.value,
        options: inherit ? [inherit, ...options] : options,
        onValueChange: next => next === '__inherit__' ? property.onInherit() : onValueChange(next),
        onClose: () => { cleanup.current = null; setOpen(false); }
      });
      if (dispose) { cleanup.current = dispose; setOpen(true); return; }
    } catch (error) {
      console.error('Seletor nativo de fontes indisponível:', error);
    }
    setFallback(true);
  }
  const displayValue = selected?.label || placeholder || 'Escolher fonte';
  const Icon = appearance === 'search' ? SearchRegular : ChevronDownRegular;
  return <InheritanceTooltip property={property}>
    <button ref={ref} type="button" aria-label={label + ' · ' + displayValue} aria-haspopup="menu" aria-expanded={open} disabled={disabled}
      className={`sd-catalog-control sd-font-picker ${inherited ? 'has-inheritance' : ''}`}
      onClick={choose} onKeyDown={event => {
        if (event.key === 'ArrowDown') { event.preventDefault(); choose(); }
      }}>
      <InheritanceMark property={property} />
      <span className="sd-catalog-input" data-placeholder={!selected || undefined}>{displayValue}</span>
      <span className="sd-catalog-trigger"><Icon aria-hidden="true" /></span>
    </button>
  </InheritanceTooltip>;
}

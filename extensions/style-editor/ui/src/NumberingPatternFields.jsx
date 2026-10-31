import { useEffect, useRef, useState } from 'react';
import { AppSelect } from './shared/components/ui.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { formatNumberingText, parseNumberingText, insertNumberingToken } from './numbering-model.js';

export function NumberingPatternFields({ text, index, format, onChange, showInsert = true }) {
  const [display, setDisplay] = useState(() => formatNumberingText(text));
  const input = useRef(null), selection = useRef(null);
  useEffect(() => {
    if (parseNumberingText(display) !== text) {
      setDisplay(formatNumberingText(text));
      selection.current = null;
    }
  }, [text]);
  const insert = level => {
    const { start = display.length, end = display.length } = selection.current || {};
    const next = insertNumberingToken(display, start, end, level);
    if (next.native.length > 512) return;
    setDisplay(next.display);
    onChange(next.native);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(next.cursor, next.cursor);
    });
  };
  return <>
    <PropertyRow label="Texto da numeração" stacked><input ref={input} className="sd-text-input" aria-label="Texto da numeração" title="⟨1⟩ a ⟨9⟩ representam números de níveis. Para escrever ⟨ como texto, use uma barra invertida antes dele." value={display} maxLength={1536} onSelect={event => { selection.current = { start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd }; }} onChange={event => {
      const next = event.target.value, native = parseNumberingText(next);
      if (native.length <= 512) { setDisplay(next); onChange(native); }
    }} /></PropertyRow>
    {showInsert && <PropertyRow label="Inserir nível" stacked><AppSelect label="Inserir número de nível" disabled={index === 0 || ['bullet', 'none'].includes(format)} value="" options={[{ value: '', label: index ? 'Escolher nível' : '—', disabled: true }, ...Array.from({ length: index }, (_, value) => ({ value: value + 1, label: 'Nível ' + (value + 1) }))]} onValueChange={insert} /></PropertyRow>}
  </>;
}

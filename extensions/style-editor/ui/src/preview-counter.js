/* Origem: SuperDoc/prototypes/editor-de-estilos/src/App.jsx; somente prévia HTML. */
export function previewCounter(value, format) {
  let number = Math.max(1, Math.min(9999, Math.floor(Number(value) || 1)));
  if (format === 'none') return '';
  if (format === 'decimalZero') return String(number).padStart(2, '0');
  if (format === 'lowerLetter' || format === 'upperLetter') {
    let result = '';
    while (number) { number -= 1; result = String.fromCharCode(65 + number % 26) + result; number = Math.floor(number / 26); }
    return format === 'lowerLetter' ? result.toLowerCase() : result;
  }
  if (format === 'lowerRoman' || format === 'upperRoman') {
    let result = '';
    for (const [unit, glyph] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) {
      result += glyph.repeat(Math.floor(number / unit)); number %= unit;
    }
    return format === 'lowerRoman' ? result.toLowerCase() : result;
  }
  return String(number);
}

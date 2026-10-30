export const noteDraft = values => ({ punctuation: '', spacing: 'space', tabMm: 7.5, start: 1, format: 0, restart: 0, mark: '', ...values });
export const tabDisplay = (mm, unit) => unit === 'pt' ? mm * 72 / 25.4 : mm / 10;
export const tabMillimeters = (value, unit) => unit === 'pt' ? value * 25.4 / 72 : value * 10;
export const separatorText = value => value.punctuation + ({ none: '', space: ' ', tab: '\t' }[value.spacing] ?? '');
export function initialNoteType(requested, counts, current = null) {
  if (current) return current;
  if (counts.endnote > 0 && counts.footnote === 0) return 'endnote';
  if (counts.footnote > 0 && counts.endnote === 0) return 'footnote';
  return requested;
}
export function changeNoteDraft(drafts, type, patch) {
  const value = { ...drafts[type], ...patch };
  // The native dialog couples edits to these fields, while imported states
  // remain untouched until either field is explicitly edited.
  if ('restart' in patch && patch.restart !== 0) value.start = 1;
  if ('start' in patch && patch.start > 1) value.restart = 0;
  return { ...drafts, [type]: value };
}
export function validateNote(value, bounds) {
  if (value.format === 'custom' && !value.mark.trim()) return 'Digite a marca personalizada.';
  if (value.format !== 'custom' && (!Number.isInteger(value.start) || value.start < 1 || value.start > 16383)) return 'Início: use um número inteiro de 1 a 16383.';
  if (!['', '.', ')', '-'].includes(value.punctuation) || !['none', 'space', 'tab'].includes(value.spacing)) return 'Separador inválido.';
  if (value.spacing === 'tab' && (!Number.isFinite(value.tabMm) || value.tabMm <= (bounds.markWidthMm ?? 0) || value.tabMm >= bounds.widthMm)) return 'Tabulação: use uma posição após a marca e dentro da área de texto.';
  return '';
}

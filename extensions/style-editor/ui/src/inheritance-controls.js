import { getSteppedValue } from './shared/lib/numeric-step.js';

export function inheritanceChoice(source) {
  if (source?.kind === 'base' && source.name) return `“${source.name}” (base)`;
  if (source?.kind === 'linked' && source.name) return `Do estilo vinculado “${source.name}”`;
  if (source?.kind === 'paragraph') return 'Do parágrafo' + (source.name ? ` “${source.name}”` : '');
  if (source?.kind === 'level') return `Do nível ${source.level + 1} da lista`;
  return 'Padrão do documento';
}

export function inheritedStep(options) {
  if (options.canInherit && !options.inherited && options.direction < 0 && options.value <= options.min) return null;
  if (options.inherited && options.direction < 0 && options.value <= options.min || options.direction > 0 && options.value >= options.max) return options.value;
  return getSteppedValue(options);
}

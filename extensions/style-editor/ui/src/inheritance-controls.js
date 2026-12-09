import { t } from './shared/i18n/index.js';
import { getSteppedValue } from './shared/lib/numeric-step.js';

export function inheritanceChoice(source) {
  if (source?.kind === 'base' && source.name) return `“${source.name}” (base)`;
  if (source?.kind === 'linked' && source.name) return t('inheritance.linkedQuoted', [source.name]);
  if (source?.kind === 'paragraph') return source.name ? t('inheritance.paragraphQuoted', [source.name]) : t('inheritance.paragraph');
  if (source?.kind === 'level') return t('inheritance.listLevelFrom', [source.level + 1]);
  return t('inheritance.document');
}

export function inheritedStep(options) {
  if (options.canInherit && !options.inherited && options.direction < 0 && options.value <= options.min) return null;
  if (options.inherited && options.direction < 0 && options.value <= options.min || options.direction > 0 && options.value >= options.max) return options.value;
  return getSteppedValue(options);
}

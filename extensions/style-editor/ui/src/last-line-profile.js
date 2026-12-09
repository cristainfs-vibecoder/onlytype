import { t } from './shared/i18n/index.js';
// Measurements use integer tenths of a point, with one value inherited as a unit.
export const lastLineDefaults = { enabled: false, words: 3, min: 1, max: 3 };
export const lastLineIntervalError = t('editor.lastLine.intervalError');

export function lastLineProfile(value) {
  if (!value) return { ...lastLineDefaults };
  return {
    enabled: value >= 1000000000,
    words: Math.floor(value / 1000000) % 1000,
    min: Math.floor(value / 1000) % 1000,
    max: value % 1000,
  };
}

export function encodeLastLineProfile({ enabled, words, min, max }) {
  return (enabled ? 1000000000 : 0) + words * 1000000 + min * 1000 + max;
}

export function lastLineError({ min, max }) {
  return min > max ? lastLineIntervalError : '';
}

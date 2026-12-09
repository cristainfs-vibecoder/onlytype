import EN from '../../../../../../locales/en-US.json' with { type: 'json' };

let translations = {}, language = 'en-US';
const plugin = () => typeof window === 'undefined' ? undefined : window.Asc?.plugin;
const normalize = lang => {
  try {
    const tag = Intl.getCanonicalLocales((lang || '').replaceAll('_', '-'))[0];
    return tag && /^(pt|en)(-|$)/.test(tag) && tag !== 'en-EN' ? tag : 'en-US';
  } catch { return 'en-US'; }
};
export const getUILanguage = () => normalize(plugin()?.info?.lang ?? language);
export function setTranslations(dict, lang = 'en-US') { translations = dict || {}; language = lang; }
export function t(key, values = []) {
  const current = plugin();
  return ((current ? current.translateManager?.[key] : translations[key]) ?? EN[key] ?? key)
    .replace(/\{(\d+)\}/g, (match, index) => values[index] ?? match);
}
// Register before init: the SDK may translate synchronously (English) or after a GET.
const translated = new Promise(resolve => {
  const current = plugin();
  if (!current) { resolve(); return; }
  const previous = current.onTranslate;
  current.onTranslate = function (...args) {
    try { previous?.apply(this, args); } finally { resolve(); }
  };
});
export const whenTranslated = () => translated;
export const translateError = (result, fallbackKey) => (result?.error ? t(result.error, (result.errorValues || []).map(value => t(String(value)))) : '') || t(fallbackKey);

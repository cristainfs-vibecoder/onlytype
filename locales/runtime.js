// Serialized by the injected-runtime bundlers; no translation requests at runtime.
export function createTranslator(catalogs, lang) {
  const language = /^pt/i.test(lang || '') ? 'pt-BR' : 'en-US';
  const dict = catalogs[language];
  return { language, dict, t(key, values = []) {
    return (dict[key] ?? catalogs['en-US'][key] ?? key)
      .replace(/\{(\d+)\}/g, (match, index) => values[index] ?? match);
  } };
}

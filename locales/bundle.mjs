import { readFile } from 'node:fs/promises';
import { createTranslator } from './runtime.js';

export async function loadTranslations(prefixes, source = '') {
  const keys = new Set([...source.matchAll(/['"]([A-Za-z][A-Za-z0-9_.]+)['"]/g)].map(match => match[1]));
  for (const match of source.matchAll(/\{\{([A-Za-z][A-Za-z0-9_.]+)\}\}/g)) keys.add(match[1]);
  return Object.fromEntries(await Promise.all(['pt-BR', 'en-US'].map(async lang => {
    const catalog = JSON.parse(await readFile(new URL(`./${lang}.json`, import.meta.url)));
    return [lang, Object.fromEntries(Object.entries(catalog).filter(([key]) => keys.has(key) || prefixes.some(prefix => key.startsWith(prefix))))];
  })));
}
export const translationSource = (catalogs, language) => `(${createTranslator.toString()})(${JSON.stringify(catalogs)}, ${language})`;

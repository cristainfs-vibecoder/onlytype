import { readFile } from 'node:fs/promises';
import { loadTranslations, translationSource } from '../../locales/bundle.mjs';
import { join } from 'node:path';

export async function bundleRuntime(root) {
  const load = path => readFile(join(root, path), 'utf8');
  const [grid, dialog, markup, localCSS, tokens, components, font, icons] = await Promise.all([
    load('extensions/grid/grid.js'), load('extensions/grid/dialog.js'),
    load('extensions/grid/dialog.html'), load('extensions/grid/dialog.css'),
    load('public/components/quill/design-system.css'), load('public/components/quill/components.css'),
    readFile(join(root, 'public/components/quill/fonts/inter-latin-wght-normal.woff2')),
    readFile(join(root, 'public/components/quill/icons.svg')),
  ]);
  const fontRule = components.match(/@font-face\s*\{[^}]+\}/)?.[0];
  if (!fontRule || dialog.split('/* GRID_DIALOG_ASSETS */ null').length !== 2) {
    throw new Error('Grid window components are incompatible.');
  }
  const assets = {
    markup, css: tokens.replaceAll(':root', '.grid-dialog') + '\n' + components.replace(fontRule, '') + '\n' + localCSS,
    font: fontRule.replace('./fonts/inter-latin-wght-normal.woff2', `data:font/woff2;base64,${font.toString('base64')}`),
    icons: icons.toString().replace('<svg ', '<svg aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden" '),
  };
  const translations = await loadTranslations(['grid.', 'engine.'], grid + dialog + markup);
  const i18n = 'var onlytypeGridI18n = ' + translationSource(translations, "typeof Common === 'undefined' ? undefined : Common.Locale?.getCurrentLanguage()") + ';\n';
  return i18n + grid + '\n' + dialog.replace('/* GRID_DIALOG_ASSETS */ null', JSON.stringify(assets));
}

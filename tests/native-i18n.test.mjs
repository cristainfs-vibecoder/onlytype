import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const copy = async lang => JSON.parse(await readFile(new URL(`../locales/${lang}.json`, import.meta.url)));

test('injected translators use the editor UI language, Portuguese subtags and English fallback', async () => {
  const { loadTranslations, translationSource } = await import('../locales/bundle.mjs');
  const dictionaries = await loadTranslations(['grid.'], "t('common.apply')");
  for (const lang of ['pt', 'pt-PT', 'pt_BR', 'en-GB', 'fr', undefined]) {
    const i18n = runInNewContext(translationSource(dictionaries, 'Common.Locale.getCurrentLanguage()'), { Common: { Locale: { getCurrentLanguage: () => lang } } });
    const expected = await copy(/^pt/i.test(lang || '') ? 'pt-BR' : 'en-US');
    assert.equal(i18n.t('grid.title'), expected['grid.title']);
    assert.equal(i18n.t('common.apply'), expected['common.apply']);
    assert.equal(i18n.t('grid.invalidFields', [3]), expected['grid.invalidFields'].replace('{0}', '3'));
  }
});

test('notes, grid and templates embed both catalogs with only their required keys', async () => {
  const { bundleRuntime } = await import('../extensions/grid/bundle.mjs');
  const { bundleTemplates } = await import('../desktop/web-layer.mjs');
  const en = await copy('en-US'), pt = await copy('pt-BR');
  const surfaces = [
    [await readFile(new URL('../extensions/notes/runtime.js', import.meta.url), 'utf8'), ['notes.title', 'notes.footnotes', 'notes.tabPosition', 'common.increaseBy', 'engine.notes.preferenceVersion']],
    [await bundleRuntime(root), ['grid.title', 'grid.showGrid', 'grid.horizontalIncrease', 'grid.invalidFields', 'common.apply']],
    [await bundleTemplates({ token: 'test' }), ['templates.title', 'templates.edit', 'templates.saveFolderFailed', 'templates.choosePrompt']],
  ];
  for (const [source, keys] of surfaces) {
    for (const key of keys) {
      assert.ok(source.includes(key), key);
      assert.ok(source.includes(en[key]), 'English: ' + key);
      assert.ok(source.includes(pt[key]), 'Portuguese: ' + key);
    }
    assert.ok(!source.includes('editor.font.bold'), 'unrelated style catalog must not be embedded');
  }
});

test('style menu uses the editor locale and keeps the native delete caption', async () => {
  const { patchView } = await import('../extensions/style-editor/menu-patch.mjs');
  const source = 'var me=this; this.items=[\n                                editStyleMenuDeleteAll\n];';
  for (const lang of ['en', 'pt-PT', 'fr']) {
    const expected = await copy(lang.startsWith('pt') ? 'pt-BR' : 'en-US');
    const toolbar = { textStyleMenuDelete: 'Native delete' }, messages = [];
    const Common = { Locale: { getCurrentLanguage: () => lang }, UI: {
      MenuItem: class { constructor(options) { Object.assign(this, options); } on(event, click) { this.click = click; return this; } },
      warning: value => messages.push(value.msg),
    } };
    runInNewContext(`(function(){${patchView(source)}}).call(toolbar)`, { toolbar, Common, window: {}, editStyleMenuDeleteAll: {} });
    assert.equal(toolbar.items[1].caption, expected['panel.editStyle']);
    assert.equal(toolbar.items[2].caption, 'Native delete');
    toolbar.items[2].click({ styleTitle: 'Document style' });
    assert.deepEqual(messages, [expected['errors.deleteStyle']]);
    const host = { get editor() { throw Error('engine.openTypeFace'); } };
    // A native recalculation error follows the same warning path as a refused deletion.
    const errorToolbar = {};
    runInNewContext(`(function(){${patchView(source)}}).call(toolbar)`, { toolbar: errorToolbar, Common, window: { Asc: host }, editStyleMenuDeleteAll: {} });
    errorToolbar.items[2].click({ styleTitle: 'Document style' });
    assert.equal(messages.at(-1), expected['engine.openTypeFace']);
  }
});

test('every grid markup caption and accessible name resolves in both catalogs', async () => {
  const markup = await readFile(new URL('../extensions/grid/dialog.html', import.meta.url), 'utf8');
  for (const lang of ['en-US', 'pt-BR']) {
    const catalog = await copy(lang);
    const translated = markup.replace(/\{\{([\w.]+)\}\}/g, (_, key) => { assert.ok(catalog[key], key); return catalog[key]; });
    assert.ok(translated.includes(catalog['grid.title']));
    assert.ok(translated.includes('aria-label="' + catalog['grid.horizontalIncrease'] + '"'));
    assert.ok(translated.includes(catalog['common.apply']));
    assert.doesNotMatch(translated, /\{\{/);
  }
});

test('notes render translated controls, shared stepper labels and note errors outside a plugin', { skip: !existsSync(new URL('../extensions/style-editor/ui/node_modules', import.meta.url)) }, async () => {
  const { createRequire } = await import('node:module');
  const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
  const React = requireUI('react'), { renderToStaticMarkup } = requireUI('react-dom/server');
  const source = await readFile(new URL('../extensions/notes/NotesDialog.jsx', import.meta.url), 'utf8');
  const built = await requireUI('esbuild').build({ stdin: {
    contents: source.replace('function NotesDialog(', 'export function NotesDialog(') + '\nexport {setTranslations};',
    resolveDir: new URL('../extensions/notes/', import.meta.url).pathname, loader: 'jsx',
  }, bundle: true, write: false, format: 'cjs', platform: 'node', packages: 'external', jsx: 'automatic', loader: { '.css': 'empty' },
    define: { 'import.meta.env.DEV': 'false', 'process.env.NODE_ENV': '"production"' } });
  for (const lang of ['en-US', 'pt-BR']) {
    const catalog = await copy(lang), module = { exports: {} };
    const Asc = { c_oAscNumberingFormat: { Decimal: 0, LowerLetter: 1, UpperLetter: 2, LowerRoman: 3, UpperRoman: 4 },
      c_oAscFootnotePos: { PageBottom: 0, BeneathText: 1 }, c_oAscEndnotePos: { DocEnd: 0, SectEnd: 1 }, c_oAscFootnoteRestart: { Continuous: 0, EachSect: 1, EachPage: 2 } };
    const Common = { UI: { Themes: { isDarkTheme: () => false } }, Utils: { Metric: { getCurrentMetric: () => 0, c_MetricUnits: { pt: 1 } } } };
    runInNewContext(built.outputFiles[0].text, { module, exports: module.exports, require: requireUI, Asc, Common, window: {}, document: { getElementById: () => null }, console });
    module.exports.setTranslations(catalog, lang);
    const props = { get_Pos: () => 0, get_NumFormat: () => 0, get_NumStart: () => 1, get_NumRestart: () => 0 };
    const api = { asc_GetEndnoteProps: () => props, asc_GetFootnoteProps: () => props, asc_GetLocalNotePreferences: () => ({ spacing: 'tab' }), asc_GetLocalNoteBounds: () => ({ widthMm: 160, markWidthMm: 2 }) };
    const html = renderToStaticMarkup(React.createElement(module.exports.NotesDialog, { api, activeType: 'footnote', portal: {}, formatter: { format: String } }));
    for (const key of ['notes.title', 'notes.footnotes', 'notes.tabPosition', 'notes.insert', 'common.apply']) assert.ok(html.includes(catalog[key]), key);
    assert.ok(html.includes(catalog['common.increaseBy'].replace('{0}', '0.01 cm')), 'shared stepper translation');
    props.get_NumStart = () => 0;
    const badStart = renderToStaticMarkup(React.createElement(module.exports.NotesDialog, { api, activeType: 'footnote', portal: {}, formatter: { format: String } }));
    assert.ok(badStart.includes(catalog['notes.invalidStart']));
  }
});

test('engine error keys translate through the existing style error boundary', async () => {
  const { translateError, setTranslations } = await import('../extensions/style-editor/ui/src/shared/i18n/index.js');
  try {
    for (const lang of ['en-US', 'pt-BR']) {
      const catalog = await copy(lang);
      setTranslations(catalog, lang);
      for (const key of Object.keys(catalog).filter(key => key.startsWith('engine.'))) {
        assert.equal(translateError({ error: 'errors.updateStyle', errorValues: [key] }), catalog['errors.updateStyle'].replace('{0}', catalog[key]));
      }
    }
  } finally { setTranslations({}, 'en-US'); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const catalog = async lang => JSON.parse(await readFile(new URL(`../locales/${lang}.json`, import.meta.url)));
const moduleURL = new URL('../extensions/style-editor/ui/src/shared/i18n/index.js', import.meta.url);

test('style catalogs have identical nonempty keys and preserve positional placeholders', async () => {
  const pt = await catalog('pt-BR'), en = await catalog('en-US');
  assert.deepEqual(Object.keys(pt).sort(), Object.keys(en).sort());
  assert.ok(Object.keys(en).length > 0);
  for (const key of Object.keys(pt)) {
    assert.ok(typeof pt[key] === 'string' && pt[key].trim(), key);
    assert.ok(typeof en[key] === 'string' && en[key].trim(), key);
    assert.deepEqual([...pt[key].matchAll(/\{\d+\}/g)].map(item => item[0]).sort(), [...en[key].matchAll(/\{\d+\}/g)].map(item => item[0]).sort(), key);
  }
});

test('translation uses native dictionaries, English fallback, normalization and positional values', async () => {
  const previous = globalThis.window;
  try {
    globalThis.window = { Asc: { plugin: { info: { lang: 'pt-pt' }, translateManager: { 'common.apply': 'Aplicar' } } } };
    const i18n = await import(moduleURL.href + '?native');
    assert.equal(i18n.getUILanguage(), 'pt-PT');
    assert.equal(i18n.t('common.apply'), 'Aplicar');
    assert.equal(i18n.t('common.cancel'), 'Cancel');
    assert.equal(i18n.t('common.increaseBy', [2]), 'Increase by 2');
    assert.equal(i18n.t('missing.key'), 'missing.key');
    window.Asc.plugin.info.lang = 'unknown';
    assert.equal(i18n.getUILanguage(), 'en-US');
    window.Asc.plugin.info.lang = 'en-EN';
    assert.equal(i18n.getUILanguage(), 'en-US');
  } finally { globalThis.window = previous; }
});

test('native translation readiness chains existing callbacks and does not resolve before onTranslate', async () => {
  const previous = globalThis.window;
  try {
    let calls = 0, ready = false;
    const plugin = { info: { lang: 'pt-BR' }, onTranslate() { assert.equal(this, plugin); calls++; } };
    globalThis.window = { Asc: { plugin } };
    const { whenTranslated } = await import(moduleURL.href + '?readiness');
    const promise = whenTranslated().then(() => { ready = true; });
    await Promise.resolve();
    assert.equal(ready, false);
    plugin.onTranslate();
    await promise;
    assert.equal(calls, 1);
    assert.equal(ready, true);
  } finally { globalThis.window = previous; }
});

test('shared translation works without a plugin and allows an explicit dictionary', async () => {
  const previous = globalThis.window;
  try {
    delete globalThis.window;
    const { t, getUILanguage, setTranslations, whenTranslated } = await import(moduleURL.href + '?standalone');
    await whenTranslated();
    assert.equal(t('common.apply'), 'Apply');
    assert.equal(getUILanguage(), 'en-US');
    setTranslations({ 'common.apply': 'Aplicar' }, 'pt-br');
    assert.equal(t('common.apply'), 'Aplicar');
    assert.equal(getUILanguage(), 'pt-BR');
    assert.equal(t('common.cancel'), 'Cancel');
  } finally { globalThis.window = previous; }
});

test('native command errors translate keys and positional details at the UI boundary', async () => {
  const { translateError, setTranslations } = await import(moduleURL);
  const pt = await catalog('pt-BR'), en = await catalog('en-US');
  try {
    assert.equal(translateError({ error: 'errors.invalidStyleProperty', errorValues: ['size'] }), en['errors.invalidStyleProperty'].replace('{0}', 'size'));
    setTranslations(pt, 'pt-BR');
    assert.equal(translateError({ error: 'errors.updateStyle', errorValues: ['errors.invalidLevel'] }), pt['errors.updateStyle'].replace('{0}', pt['errors.invalidLevel']));
  } finally { setTranslations({}, 'en-US'); }
});

test('generated pages share the native translation directory and contain no stale panel dialogs', async () => {
  const { readdir } = await import('node:fs/promises');
  const plugin = new URL('../extensions/style-editor/plugin/', import.meta.url);
  const config = JSON.parse(await readFile(new URL('config.json', plugin)));
  const release = JSON.parse(await readFile(new URL('panel/current.json', plugin)));
  assert.equal(config.variations[0].description, (await catalog('en-US'))['panel.title']);
  assert.equal(config.variations[0].descriptionLocale['pt-BR'], (await catalog('pt-BR'))['panel.title']);
  assert.deepEqual(JSON.parse(await readFile(new URL('translations/langs.json', plugin))), ['pt-BR']);
  assert.deepEqual(JSON.parse(await readFile(new URL('translations/pt-BR.json', plugin))), await catalog('pt-BR'));
  assert.deepEqual(await readdir(new URL('panel/', plugin)), ['current.json']);
  const panel = await readFile(new URL(release.url, plugin), 'utf8');
  const dialog = panel.match(/window\.styleDialogUrl="([^"]+)"/)[1];
  for (const page of [config.variations[0].url, release.url, dialog]) {
    assert.ok(!page.includes('/'), page);
    assert.doesNotMatch(await readFile(new URL(page, plugin), 'utf8'), /lang="pt-BR"/);
  }
});

const { existsSync } = await import('node:fs');
const withoutUI = !existsSync(new URL('../extensions/style-editor/ui/node_modules', import.meta.url));
test('dialog and panel imports wait for init and native translation in either order', { skip: withoutUI }, async () => {
  const { createRequire } = await import('node:module');
  const { runInNewContext } = await import('node:vm');
  const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
  const { build } = requireUI('esbuild');
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const pt = await catalog('pt-BR'), en = await catalog('en-US');
  const resolveDir = new URL('../extensions/style-editor/ui/src/', import.meta.url).pathname;
  for (const [entry, component] of [['dialog-entry.js', 'App.jsx'], ['style-panel-entry.js', 'StylePanel.jsx']]) {
    const built = await build({ entryPoints: [resolveDir + entry], bundle: true, write: false, format: 'iife', plugins: [{ name: 'mount-boundary', setup(build) {
      build.onResolve({ filter: /\/App\.jsx$|\/StylePanel\.jsx$/ }, args => args.path.endsWith(component) ? { path: component, namespace: 'mount' } : undefined);
      build.onLoad({ filter: /.*/, namespace: 'mount' }, () => ({ contents: `import { t } from './shared/i18n/index.js'; globalThis.imports++; globalThis.label = t('common.apply'); export function init() { globalThis.mounts++; Asc.plugin.event_onAdvancedEditStyle = name => { globalThis.style = name; }; }`, resolveDir }));
    } }] });
    for (const first of ['init', 'translate']) for (const lang of ['en-EN', 'pt-PT', 'zz-ZZ']) {
      const plugin = { info: { lang } }, context = { Asc: { plugin }, imports: 0, mounts: 0 };
      context.window = context;
      runInNewContext(built.outputFiles[0].text, context);
      const translate = () => { plugin.translateManager = lang === 'pt-PT' ? pt : {}; plugin.onTranslate(); };
      if (entry === 'style-panel-entry.js') plugin.event_onAdvancedEditStyle('Custom style');
      if (first === 'init') { plugin.init(); await tick(); assert.equal(context.imports, 0); translate(); }
      else { translate(); await tick(); assert.equal(context.imports, 0); plugin.init(); }
      await tick();
      assert.equal(context.imports, 1, entry + ': import once');
      assert.equal(context.mounts, 1, entry + ': mount once');
      assert.equal(context.label, lang === 'pt-PT' ? pt['common.apply'] : en['common.apply']);
      if (entry === 'style-panel-entry.js') assert.equal(context.style, 'Custom style');
    }
  }
});

test('font and paragraph controls render catalog captions in English and Portuguese', { skip: withoutUI }, async () => {
  const { createRequire } = await import('node:module');
  const { runInNewContext } = await import('node:vm');
  const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
  const React = requireUI('react'), { renderToStaticMarkup } = requireUI('react-dom/server');
  const built = await requireUI('esbuild').build({ stdin: { contents: "export {FontPanel} from './FontPanel.jsx'; export {ParagraphPanel} from './ParagraphPanel.jsx'; export {featureLabel} from './font-features.js';", resolveDir: new URL('../extensions/style-editor/ui/src/', import.meta.url).pathname }, bundle: true, write: false, platform: 'node', packages: 'external', format: 'cjs', jsx: 'automatic', define: { 'import.meta.env.DEV': 'false' } });
  for (const lang of ['en-US', 'pt-BR']) {
    const copy = await catalog(lang), module = { exports: {} };
    runInNewContext(built.outputFiles[0].text, { module, exports: module.exports, require: requireUI, document: { getElementById: () => null }, window: { Asc: { plugin: { info: { lang }, translateManager: lang === 'pt-BR' ? copy : {} } } } });
    const { FontPanel, ParagraphPanel, featureLabel } = module.exports;
    const font = renderToStaticMarkup(React.createElement(FontPanel, { page: 'effects', values: {}, fonts: [], highlights: [], onChange() {} }));
    const paragraph = renderToStaticMarkup(React.createElement(ParagraphPanel, { section: 'flow', state: { values: {}, sources: {}, inheritedSources: {} }, onChange() {} }));
    assert.ok(font.includes(copy['editor.font.bold']));
    assert.ok(font.includes(copy['editor.font.underline']));
    assert.ok(paragraph.includes(copy['editor.paragraph.widowControl']));
    assert.ok(paragraph.includes(copy['editor.paragraph.keepNext']));
    for (const tag of ['kern', 'onum', 'lnum', 'pnum', 'tnum']) assert.equal(featureLabel({ tag, name: tag }), copy['editor.features.' + tag]);
  }
});

test('error translation supplies the boundary fallback when no error was returned', async () => {
  const { translateError } = await import(moduleURL);
  const en = await catalog('en-US');
  for (const result of [null, undefined, {}, { error: '' }]) assert.equal(translateError(result, 'errors.noDataReturned'), en['errors.noDataReturned']);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { configureAdvanced, replaceOnce, bindOfflinePluginLoader, localizePluginAsset } from '../desktop/web-layer.mjs';
import { digest } from '../desktop/files.mjs';
import { patchHeader } from '../extensions/header/patch.mjs';
import { walkFiles } from '../desktop/platform.mjs';

test('desktop plugin config preserves other plugins and starts Advanced once', () => {
  const source = 'function load(data) { var me = this;\n            me.configPlugins.config = data.config.plugins;\n}';
  const guid = 'asc.{719DD606-10FA-46D6-B135-547E263415B9}';
  const load = vm.runInNewContext('(' + configureAdvanced(source) + ')', { window: { DE: {}, AscDesktopEditor: {} } });
  const target = { configPlugins: {} };
  load.call(target, { config: { plugins: { autostart: ['other', guid], options: { other: { enabled: true } } } } });
  assert.deepEqual(Array.from(target.configPlugins.config.autostart), ['other', guid]);
  assert.equal(target.configPlugins.config.options.other.enabled, true);
  assert.equal(target.configPlugins.config.options[guid].gallery, true);
  load.call(target, { config: {} });
  assert.deepEqual(Array.from(target.configPlugins.config.autostart), [guid]);
});

test('all desktop anchors reject missing and ambiguous input', () => {
  assert.throws(() => replaceOnce('unrecognized', 'anchor', 'patched'), /anchor/);
  assert.throws(() => replaceOnce('anchor anchor', 'anchor', 'patched'), /anchor/);
  assert.throws(() => configureAdvanced('unknown'), /anchor/);
});

test('offline plugin loading retains the controller in asynchronous callbacks', async () => {
  const source = `({
        loadPlugins: function() {
            this.configPlugins.plugins =
            this.serverPlugins.plugins = undefined;
            if (!this.offline) { var me = this; }
            return Promise.resolve(['Advanced']).then(function(loaded) { me.configPlugins.plugins = loaded; });
        }
  })`;
  const controller = vm.runInNewContext(bindOfflinePluginLoader(source), { Common: { Controllers: { Desktop: { isActive: () => true, isOffline: () => true } } } });
  controller.offline = true;
  controller.configPlugins = {};
  controller.serverPlugins = {};
  await controller.loadPlugins();
  assert.equal(controller.configPlugins.plugins[0], 'Advanced');
  assert.equal(controller.serverPlugins.plugins, false);
});

test('desktop header seeds preferences while the server keeps its original policy', () => {
  for (const onlyMissingPreferences of [true, false]) {
    const html = patchHeader('<html><head></head></html>', { force: !onlyMissingPreferences });
    const script = html.match(/<script id="onlyoffice-local-editor-preferences">([\s\S]*?)<\/script>/)[1];
    const values = new Map([['de-settings-unit', '0']]);
    vm.runInNewContext(script, { localStorage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) } });
    assert.equal(values.get('de-settings-unit'), onlyMissingPreferences ? '0' : '1');
    assert.equal(values.get('de-quick-access-undo'), '1');
  }
});

test('plugin assets resolve from their own script or stylesheet directory on desktop', () => {
  const css = Buffer.from('@font-face{src:url(/sdkjs-plugins/local-style-editor/fonts/inter-latin-wght-normal.woff2)}');
  const js = Buffer.from('function icon(e){return "url(/sdkjs-plugins/local-style-editor/border-glyphs/"+e+".svg)"}');
  const pins = { 'style.css': digest(css), 'view.js': digest(js) };
  assert.equal(localizePluginAsset('style.css', css, pins).toString(), '@font-face{src:url(./fonts/inter-latin-wght-normal.woff2)}');
  const context = { URL, document: { currentScript: { src: 'file:///app/plugin/view.js' } } };
  vm.runInNewContext(localizePluginAsset('view.js', js, pins).toString(), context);
  assert.equal(context.icon('Left'), 'url(file:///app/plugin/border-glyphs/Left.svg)');
  assert.throws(() => localizePluginAsset('view.js', Buffer.from('changed'), pins), /Unknown/);
  assert.throws(() => localizePluginAsset('new.css', css, pins), /Unpinned/);
});

test('desktop plugin pins match the current bundles and cover every server URL localization', async () => {
  const { pluginSourcePins } = JSON.parse(await readFile(new URL('../desktop/manifest.json', import.meta.url), 'utf8'));
  const root = new URL('../extensions/style-editor/plugin/', import.meta.url);
  for (const [name, hash] of Object.entries(pluginSourcePins))
    assert.equal(digest(await readFile(new URL(name, root))), hash, name);
  for await (const name of walkFiles(root.pathname)) {
    if (!/\.(?:js|css|html)$/.test(name)) continue;
    const bytes = await readFile(new URL(name, root));
    const localized = localizePluginAsset(name, bytes, pluginSourcePins);
    assert.equal(localized.includes('/sdkjs-plugins/local-style-editor/'), false, name);
  }
});

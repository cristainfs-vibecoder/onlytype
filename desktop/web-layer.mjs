import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { loadTranslations, translationSource } from '../locales/bundle.mjs';
import { patchDocumentHolder } from '../extensions/wheel-zoom/patch.mjs';
import { patchHeader } from '../extensions/header/patch.mjs';
import { patchController as patchGrid } from '../extensions/grid/patch.mjs';
import { bundleRuntime } from '../extensions/grid/bundle.mjs';
import { patchNotesController } from '../extensions/notes/patch.mjs';
import { patchView, patchController, patchDimensionPicker, guid } from '../extensions/style-editor/menu-patch.mjs';
import { digest } from './files.mjs';
import { walkFiles } from './platform.mjs';
import { buildTemplateReader } from './templates-native/build.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const prefix = 'Contents/Resources/editors/';
export function replaceOnce(source, anchor, value) {
  if (source.split(anchor).length !== 2) throw Error('Desktop anchor missing or ambiguous');
  return source.replace(anchor, () => value);
}
export function patchStartPage(source) {
  source = replaceOnce(source, '</head>', '<link rel="stylesheet" href="./my-templates.css"><script src="./my-templates.js"></script></head>');
  // Pinned 10.0.0 login bundle: rg is /templates; H registers owner cleanup.
  // UC() is the current locale signal, initialized from URL lang by pm()/Ms().
  const anchor = 'function rg(){';
  return replaceOnce(source, anchor, anchor + 'if(window.onlyofficeMyTemplates)return window.onlyofficeMyTemplates.page(H,UC());');
}
export async function bundleTemplates(config) {
  const source = await readFile(join(root, 'desktop/templates-ui.js'), 'utf8');
  const translations = await loadTranslations(['templates.'], source);
  const prefix = 'window.onlyofficeTemplatesConfig=' + JSON.stringify(config) + ';\n' +
    'function onlytypeTemplatesI18n(language) { return ' + translationSource(translations, 'language') + '; }\n';
  return prefix + source;
}
export function configureAdvanced(source) {
  return replaceOnce(source, '            me.configPlugins.config = data.config.plugins;', `            me.configPlugins.config = data.config.plugins;
            if (window.DE && window.AscDesktopEditor) {
                var localConfig = me.configPlugins.config || {};
                me.configPlugins.config = Object.assign({}, localConfig, {
                    autostart: Array.from(new Set([].concat(localConfig.autostart || [], '${guid}'))),
                    options: Object.assign({}, localConfig.options, { '${guid}': { gallery: true } })
                });
            }`);
}
export function bindOfflinePluginLoader(source) {
  source = replaceOnce(source, '        loadPlugins: function() {\n', '        loadPlugins: function() {\n            var me = this;\n');
  return replaceOnce(source, '            this.configPlugins.plugins =\n            this.serverPlugins.plugins = undefined;', `            this.configPlugins.plugins = undefined;
            this.serverPlugins.plugins = Common.Controllers.Desktop.isActive() && Common.Controllers.Desktop.isOffline() ? false : undefined;`);
}
export function localizePluginAsset(name, bytes, pins) {
  const prefix = '/sdkjs-plugins/local-style-editor/';
  if (!pins[name]) {
    if (['.js', '.css', '.html'].some(ext => name.endsWith(ext)) && bytes.includes(prefix)) throw Error('Unpinned server URL in plugin asset: ' + name);
    return bytes;
  }
  if (digest(bytes) !== pins[name]) throw Error('Unknown plugin asset: ' + name);
  if (name.endsWith('.css')) return Buffer.from(replaceOnce(bytes.toString(), prefix + 'fonts/', './fonts/'));
  const script = replaceOnce(bytes.toString(), '"url(' + prefix + 'border-glyphs/"', '"url("+onlyofficeDesktopStyleBase+"border-glyphs/"');
  const result = 'var onlyofficeDesktopStyleBase = new URL("./", document.currentScript.src).href;\n' + script;
  new Script(result, { filename: name });
  return Buffer.from(result);
}
export async function webLayer(app, pin, originalRead = path => readFile(join(app, path))) {
  const desired = {};
  const transform = async (relative, fn, base = prefix + 'web-apps/apps/') => {
    const path = base + relative;
    const bytes = await originalRead(path);
    if (digest(bytes) !== pin.originals[path]) throw Error('Unknown original web file: ' + path);
    const result = fn(bytes.toString());
    if (path.endsWith('.js')) new Script(result, { filename: path });
    desired[path] = Buffer.from(result);
  };
  const main = 'documenteditor/main/';
  const login = 'Contents/Resources/login/';
  await transform('index.html', patchStartPage, login);
  const templateConfig = JSON.parse(await readFile(join(root, 'desktop/templates-config.json'), 'utf8'));
  if (typeof templateConfig.root !== 'string' || !/^(\/|~\/)/.test(templateConfig.root) || templateConfig.root.includes('\0')) throw Error('Invalid templates root');
  if (templateConfig.exclude !== undefined && (!Array.isArray(templateConfig.exclude) || templateConfig.exclude.some(name => typeof name !== 'string' || !name.length || /[/\0]/.test(name)))) throw Error('Invalid templates exclusions');
  templateConfig.token = randomBytes(32).toString('hex');
  const native = 'Contents/Resources/editors/desktop-sdk-plugins/advanced-templates/';
  if (digest(await originalRead(pin.templateHost.path)) !== pin.templateHost.sha256) throw Error('Unknown native template host');
  const build = await mkdtemp(join(tmpdir(), 'onlyoffice-template-reader-'));
  try {
    const { dylib } = await buildTemplateReader(build);
    desired[native + 'advanced-templates.dylib'] = await readFile(dylib);
  } finally { await rm(build, { recursive: true, force: true }); }
  desired[native + 'templates.json'] = Buffer.from(JSON.stringify(templateConfig));
  desired[login + 'my-templates.js'] = Buffer.from(await bundleTemplates(templateConfig));
  desired[login + 'my-templates.css'] = await readFile(join(root, 'desktop/templates.css'));
  await transform(main + 'app/controller/DocumentHolder.js', patchDocumentHolder);
  await transform(main + 'app/controller/ViewTab.js', source => patchGrid(source, gridRuntime));
  await transform(main + 'app/controller/Links.js', source => patchNotesController(source, notesRuntime));
  await transform(main + 'app/controller/Toolbar.js', patchController);
  await transform(main + 'app/view/Toolbar.js', patchView);
  await transform('common/main/lib/component/DimensionPicker.js', patchDimensionPicker);
  await transform('common/main/lib/controller/Plugins.js', source => bindOfflinePluginLoader(configureAdvanced(source)));
  await transform(main + 'index.html', patchHeader);
  const pluginRoot = join(root, 'extensions/style-editor/plugin');
  for await (const path of walkFiles(pluginRoot))
    desired[prefix + 'sdkjs-plugins/{719DD606-10FA-46D6-B135-547E263415B9}/' + path] = localizePluginAsset(path, await readFile(join(pluginRoot, path)), pin.pluginSourcePins);
  for (const path of Object.keys(pin.originals)) {
    if (pin.removePlugins.some(g => path.startsWith(prefix + 'sdkjs-plugins/' + g + '/'))) desired[path] = null;
  }
  return desired;
}
const gridRuntime = await bundleRuntime(root);
const notesRuntime = await readFile(join(root, 'extensions/notes/runtime.js'), 'utf8');

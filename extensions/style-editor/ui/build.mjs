import { build } from 'esbuild';
import { readFile, rm, readdir, mkdir, chmod } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { atomicWrite } from '../../../server/files.mjs';
import { guid } from '../menu-patch.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'plugin');
const pt = JSON.parse(await readFile(new URL('../../../locales/pt-BR.json', import.meta.url)));
const en = JSON.parse(await readFile(new URL('../../../locales/en-US.json', import.meta.url)));
const publish = async (path, bytes) => { await atomicWrite(path, bytes); await chmod(path, 0o644); };
const compiled = await build({ entryPoints: [fileURLToPath(new URL('src/dialog-entry.js', import.meta.url))], bundle: true, external: ['/sdkjs-plugins/local-style-editor/fonts/*'], minify: true, write: false, outfile: 'ui.js', format: 'iife', jsx: 'automatic', target: 'safari17', define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false', 'import.meta.hot': 'false' }, legalComments: 'eof' });
const javascript = compiled.outputFiles.find(file => file.path.endsWith('.js')).contents;
const css = compiled.outputFiles.find(file => file.path.endsWith('.css')).contents;
const commands = await readFile(join(output, 'commands.js'));
const hash = createHash('sha256').update(javascript).update(css).update(commands).update(JSON.stringify(pt)).digest('hex').slice(0, 16);
const lock = fileURLToPath(new URL('../../../data/extensions-install.lock', import.meta.url));
await mkdir(fileURLToPath(new URL('../../../data/', import.meta.url)), { recursive: true, mode: 0o700 });
await promisify(execFile)('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock]);
try {
await publish(join(output, `ui-${hash}.js`), javascript);
await publish(join(output, `ui-${hash}.css`), css);
await publish(join(output, `commands-${hash}.js`), commands);
await publish(join(output, `dialog-${hash}.html`), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OnlyType</title><link rel="stylesheet" href="ui-${hash}.css"><script src="../v1/plugins.js"></script></head><body style="margin:0"><main id="root"></main><script src="commands-${hash}.js"></script><script src="ui-${hash}.js"></script></body></html>`);
const panel = await build({ entryPoints: [fileURLToPath(new URL('src/style-panel-entry.js', import.meta.url))], bundle: true, external: ['/sdkjs-plugins/local-style-editor/fonts/*'], minify: true, write: false, outfile: 'panel-ui.js', format: 'iife', jsx: 'automatic', target: 'safari17', define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false', 'import.meta.hot': 'false' }, legalComments: 'eof' });
const panelJS = panel.outputFiles.find(file => file.path.endsWith('.js')).contents;
const panelCSS = panel.outputFiles.find(file => file.path.endsWith('.css')).contents;
const panelCommands = await readFile(join(output, 'panel-commands.js'));
const shell = await build({ entryPoints: [join(root, 'ui/src/panel-entry.js')], bundle: true, minify: true, write: false, format: 'iife', target: 'safari17' });
const panelEntry = shell.outputFiles[0].text;
const panelHash = createHash('sha256').update(panelJS).update(panelCSS).update(panelCommands).update(panelEntry).update(hash).update(await readFile(fileURLToPath(import.meta.url))).digest('hex').slice(0, 16);
await publish(join(output, `panel-ui-${panelHash}.js`), panelJS);
await publish(join(output, `panel-ui-${panelHash}.css`), panelCSS);
await publish(join(output, `panel-commands-${panelHash}.js`), panelCommands);
await mkdir(join(output, 'panel'), { recursive: true });
await publish(join(output, `panel-${panelHash}.html`), `<!doctype html><html data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OnlyType</title><link rel="stylesheet" href="panel-ui-${panelHash}.css"><script src="../v1/plugins.js"></script></head><body><div id="root" class="app-shell style-editor-root"></div><script>window.styleDialogUrl="dialog-${hash}.html";</script><script src="panel-commands-${panelHash}.js"></script><script src="panel-ui-${panelHash}.js"></script></body></html>`);
await publish(join(output, 'panel/current.json'), JSON.stringify({ revision: panelHash, url: `panel-${panelHash}.html` }) + '\n');
await publish(join(output, 'advanced.html'), `<!doctype html><html><head><meta charset="utf-8"><title>OnlyType</title></head><body><script>${panelEntry}</script></body></html>`);
await publish(join(output, 'config.json'), JSON.stringify({
  name: 'OnlyType', guid, version: '3.0.0',
  variations: [{
    description: en['panel.title'], descriptionLocale: { 'pt-BR': pt['panel.title'] }, url: 'advanced.html', type: 'panelRight', isViewer: false,
    EditorsSupport: ['word'], initDataType: 'none', initData: '',
    initOnSelectionChanged: false, buttons: [], icons: ['panel-icon.svg'], events: ['onAdvancedEditStyle'],
  }],
}, null, 2) + '\n');
await mkdir(join(output, 'translations'), { recursive: true });
await publish(join(output, 'translations/langs.json'), JSON.stringify(['pt-BR']) + '\n');
await publish(join(output, 'translations/pt-BR.json'), JSON.stringify(pt, null, 2) + '\n');
await rm(join(output, 'panel-config.json'), { force: true });
// Both live iframes are in plugin/, so only that relative translations/ is used.
await rm(join(output, 'panel/translations'), { recursive: true, force: true });
for (const name of await readdir(output)) if (/^panel(?:-ui|-commands)?-[a-f0-9]{16}\.(?:html|js|css)$/.test(name) && !name.includes(panelHash)) await rm(join(output, name));
for (const name of await readdir(join(output, 'panel'))) if (/^(?:panel|dialog)-[a-f0-9]{16}\.html$/.test(name)) await rm(join(output, 'panel', name));
console.log(`Panel compiled: ${panelHash}; JS ${panelJS.length} bytes; CSS ${panelCSS.length} bytes.`);
for (const name of await readdir(output)) if (/^(?:dialog|ui|commands)-[a-f0-9]{16}\.(?:html|js|css)$/.test(name) && !name.includes(hash)) await rm(join(output, name));
} finally { await rm(lock, { force: true }); }
console.log(`Window compiled: ${hash}; JS ${javascript.length} bytes; CSS ${css.length} bytes.`);

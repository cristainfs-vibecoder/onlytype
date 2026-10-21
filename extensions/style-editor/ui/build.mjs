import { build } from 'esbuild';
import { readFile, rm, readdir, mkdir, chmod } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { atomicWrite } from '../../../server/files.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'plugin');
const publish = async (path, bytes) => { await atomicWrite(path, bytes); await chmod(path, 0o644); };
const compiled = await build({ entryPoints: [fileURLToPath(new URL('src/App.jsx', import.meta.url))], bundle: true, minify: true, write: false, outfile: 'ui.js', format: 'iife', jsx: 'automatic', target: 'safari17', define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false', 'import.meta.hot': 'false' }, legalComments: 'eof' });
const javascript = compiled.outputFiles.find(file => file.path.endsWith('.js')).contents;
const css = compiled.outputFiles.find(file => file.path.endsWith('.css')).contents;
const commands = await readFile(join(output, 'commands.js'));
const hash = createHash('sha256').update(javascript).update(css).update(commands).digest('hex').slice(0, 16);
const lock = fileURLToPath(new URL('../../../data/extensions-install.lock', import.meta.url));
await mkdir(fileURLToPath(new URL('../../../data/', import.meta.url)), { recursive: true, mode: 0o700 });
await promisify(execFile)('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock]);
try {
await publish(join(output, `ui-${hash}.js`), javascript);
await publish(join(output, `ui-${hash}.css`), css);
await publish(join(output, `commands-${hash}.js`), commands);
await publish(join(output, `dialog-${hash}.html`), `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Modificar estilo</title><link rel="stylesheet" href="ui-${hash}.css"><script src="../v1/plugins.js"></script></head><body style="margin:0"><div id="root" class="app-shell style-editor-root"></div><script src="commands-${hash}.js"></script><script src="ui-${hash}.js"></script></body></html>`);
const configuration = JSON.parse(await readFile(join(output, 'config.json')));
configuration.version = '2.0.0';
configuration.name = 'Modificar estilo';
configuration.variations[0].description = 'Modificar estilo';
configuration.variations[0].url = `dialog-${hash}.html`;
configuration.variations[0].size = [1040, 704];
await publish(join(output, 'config.json'), JSON.stringify(configuration, null, 2) + '\n');
for (const name of await readdir(output)) if (/^(?:dialog|ui|commands)-[a-f0-9]{16}\.(?:html|js|css)$/.test(name) && !name.includes(hash)) await rm(join(output, name));
} finally { await rm(lock, { force: true }); }
console.log(`Janela compilada: ${hash}; JS ${javascript.length} bytes; CSS ${css.length} bytes.`);

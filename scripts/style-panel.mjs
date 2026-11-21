import { layout, assertEngineRoot } from '../server/paths.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWrite, readJSON } from '../server/files.mjs';
import { nativeFontPickerSupported } from '../extensions/style-editor/native-font-compat.mjs';

assertEngineRoot();
const root = fileURLToPath(new URL('../', import.meta.url));
const path = join(layout.dataRoot, 'style-panel/state.json');
const execute = promisify(execFile);
const docker = (...args) => execute('docker', ['--context', layout.context, ...args], { timeout: 15000 });
const operation = process.argv[2] || 'status';
const previous = await readJSON(path).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
if (operation === 'status') { console.log(JSON.stringify(previous || { ready: false, enabled: false })); }
else if (operation === 'disable') {
  await mkdir(join(layout.dataRoot, 'style-panel'), { recursive: true, mode: 0o700 });
  const lock = join(layout.dataRoot, 'extensions-install.lock');
  await execute('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock]);
  try { await atomicWrite(path, JSON.stringify({ ...previous, ready: false, enabled: false, documents: [] })); }
  finally { await rm(lock, { force: true }); }
  console.log('Painel desativado para as próximas aberturas. Não é necessário reiniciar o motor.');
} else if (operation === 'enable' || operation === 'sync') {
  if (operation === 'sync' && !previous?.ready) process.exit(0);
  const test = process.argv.indexOf('--test');
  const documents = operation === 'sync' ? previous.documents : test >= 0 ? [process.argv[test + 1]] : [];
  if (documents.some(id => !/^[a-f0-9-]{36}$/.test(id || ''))) throw Error('Identificador de teste inválido.');
  await mkdir(join(layout.dataRoot, 'style-panel'), { recursive: true, mode: 0o700 });
  const lock = join(layout.dataRoot, 'extensions-install.lock');
  await execute('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock]);
  try {
    const version = (await docker('exec', layout.container, 'dpkg-query', '-W', '-f=${Version}', 'onlyoffice-documentserver')).stdout.trim();
    if (version !== '10.0.0-169') {
      await atomicWrite(path, JSON.stringify({ ...previous, ready: false, enabled: false }));
      throw Error('Painel desativado: versão do motor não verificada.');
    }
    const config = JSON.parse(await readFile(join(root, 'extensions/style-editor/plugin/config.json'), 'utf8'));
    const release = JSON.parse(await readFile(join(root, 'extensions/style-editor/plugin/panel/current.json'), 'utf8'));
    const match = /^panel-([a-f0-9]{16})\.html$/.exec(release.url);
    if (config.variations[0].url !== 'advanced.html' || match?.[1] !== release.revision) throw Error('Entrada do painel incompatível.');
    if (!match) throw Error('Compile o painel antes de instalar.');
    await atomicWrite(path, JSON.stringify({ ...previous, ready: false, enabled: false }));
    await docker('exec', layout.container, 'mkdir', '-p', '/var/www/onlyoffice/documentserver/sdkjs-plugins/local-style-editor');
    await docker('cp', `${join(root, 'extensions/style-editor/plugin')}/.`, layout.container + ':/var/www/onlyoffice/documentserver/sdkjs-plugins/local-style-editor/');
    await docker('exec', layout.container, 'find', '/var/www/onlyoffice/documentserver/sdkjs-plugins/local-style-editor', '-type', 'f', '-name', '*.gz', '-delete');
    await docker('exec', layout.container, 'chmod', '-R', 'a+rX', '/var/www/onlyoffice/documentserver/sdkjs-plugins/local-style-editor');
    await atomicWrite(path, JSON.stringify({ ready: true, enabled: operation === 'sync' ? previous.enabled : test < 0, documents, version, revision: match[1],
      nativeFontPicker: await nativeFontPickerSupported(docker, layout.container) }));
    console.log('Painel instalado sem modificar arquivos internos do motor.');
  } finally { await rm(lock, { force: true }); }
} else { throw Error('Use enable [--test ID], disable, sync ou status.'); }

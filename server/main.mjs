import { join } from 'node:path';
import { layout } from './paths.mjs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { revisionForEngine } from '../extensions/contextual-indent/cache-tag.mjs';
import { createApp } from './app.mjs';
import { removeBundledPlugins } from './bundled-plugins.mjs';
import { FontSync } from './fonts.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const syncHeader = () => promisify(execFile)(process.execPath, [fileURLToPath(new URL('../scripts/header.mjs', import.meta.url)), 'sync'], { timeout: 20000 })
  .catch(error => console.error(`Cabeçalho simplificado indisponível: ${error.message}`));

async function initializeEngine() {
  const verifiedTypography = JSON.parse((await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../extensions/font-features/install.mjs', import.meta.url)), 'verify'], { timeout: 60000, maxBuffer: 65536 })).stdout);
  if (!verifiedTypography.verified || verifiedTypography.recoveryRequired) throw Error('Recupere a instalação dos recursos tipográficos antes de iniciar a ponte.');
  const verifiedEngine = JSON.parse((await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../extensions/contextual-indent/install.mjs', import.meta.url)), 'verify'], { timeout: 30000, maxBuffer: 65536 })).stdout);
  if (!verifiedEngine.verified || verifiedEngine.recoveryRequired) throw Error('Confira ou recupere os assets do motor antes de iniciar a ponte.');
  const engineState = await readFile(join(layout.dataRoot, 'contextual-indent/state.json'), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
  const engineRevision = revisionForEngine(engineState);
  await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../scripts/agent-plugin.mjs', import.meta.url)), 'sync'], { timeout: 30000 })
    .catch(error => console.error(`Edição assistida indisponível: ${error.message}`));

  await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../scripts/style-editor.mjs', import.meta.url)), 'sync'], { timeout: 20000 })
    .catch(error => console.error(`Extensão de estilos indisponível: ${error.message}`));
  await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../scripts/style-panel.mjs', import.meta.url)), 'sync'], { timeout: 20000 })
    .catch(error => console.error(`Painel de estilos indisponível: ${error.message}`));
  await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../scripts/grid.mjs', import.meta.url)), 'sync'], { timeout: 20000 })
    .catch(error => console.error(`Grade de referência indisponível: ${error.message}`));
  await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../extensions/notes/install.mjs', import.meta.url)), 'sync'], { timeout: 30000 });
  await syncHeader();
  await removeBundledPlugins(layout);
  return engineRevision;
}

const environment = await readFile(join(layout.packaged ? layout.dataRoot : layout.codeRoot, '.env'), 'utf8');
const jwtSecret = environment.split('\n').find(line => line.startsWith('JWT_SECRET='))?.slice(11);
const fonts = new FontSync({ root: join(layout.dataRoot, 'mac-fonts'), onChange: syncHeader });
let stopping = false;
const synchronize = engineReady => !stopping && fonts.sync({ engineReady }).then(result => {
  if (result.changed) {
    console.log(`Fontes do Mac sincronizadas: ${result.fontFiles} arquivos.`);
  }
}).catch(error => console.error(`Sincronização de fontes pendente: ${error.message}`));
const startup = (async () => {
  const engineRevision = await initializeEngine();
  const app = await createApp({ root: layout.dataRoot, jwtSecret, fonts, engineRevision });
  console.log(`ONLYOFFICE local: ${await app.listen()}`);
  return app;
})();
const initialFontSync = synchronize(startup);
const app = await startup.catch(async error => {
  // Let local preparation release the font lock before exiting on startup failure.
  await initialFontSync;
  throw error;
});
const fontTimer = setInterval(synchronize, 120000);
fontTimer.unref();
app.server.on('close', () => { stopping = true; clearInterval(fontTimer); });
const stop = async () => {
  stopping = true;
  clearInterval(fontTimer);
  await fonts.inflight?.catch(() => {});
  app.server.close();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';
import { FontSync } from './fonts.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../scripts/style-editor.mjs', import.meta.url)), 'sync'], { timeout: 20000 })
  .catch(error => console.error(`Extensão de estilos indisponível: ${error.message}`));
await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../scripts/style-panel.mjs', import.meta.url)), 'sync'], { timeout: 20000 })
  .catch(error => console.error(`Painel de estilos indisponível: ${error.message}`));
await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../scripts/grid.mjs', import.meta.url)), 'sync'], { timeout: 20000 })
  .catch(error => console.error(`Grade de referência indisponível: ${error.message}`));
const syncHeader = () => promisify(execFile)(process.execPath, [fileURLToPath(new URL('../scripts/header.mjs', import.meta.url)), 'sync'], { timeout: 20000 })
  .catch(error => console.error(`Cabeçalho simplificado indisponível: ${error.message}`));
await syncHeader();
const environment = await readFile(new URL('../.env', import.meta.url), 'utf8');
const jwtSecret = environment.split('\n').find(line => line.startsWith('JWT_SECRET='))?.slice(11);
const fonts = new FontSync({ root: fileURLToPath(new URL('../data/mac-fonts/', import.meta.url)) });
const app = await createApp({ root: fileURLToPath(new URL('../data/', import.meta.url)), jwtSecret, fonts, onFontChange: syncHeader });
console.log(`ONLYOFFICE local: ${await app.listen()}`);
let stopping = false;
const synchronize = () => !stopping && fonts.sync().then(async result => {
  if (result.changed) {
    await syncHeader();
    console.log(`Fontes do Mac sincronizadas: ${result.fontFiles} arquivos.`);
  }
}).catch(error => console.error(`Sincronização de fontes pendente: ${error.message}`));
synchronize();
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

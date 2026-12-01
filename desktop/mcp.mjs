import { desktopConfig } from './agent-config.mjs';
import { ensureDesktopBridge } from './agent-launch.mjs';
const config = desktopConfig();
process.env.ONLYOFFICE_URL = config.origin;
process.env.ONLYOFFICE_DATA = config.data;
const { startMcp } = await import('../tools/onlyoffice-mcp/server.mjs');
await startMcp({ ensure: () => ensureDesktopBridge(config), mode: {
  instructions: 'Desktop: auto usa o editor conectado ou Builder para DOCX fechado. editor abre o aplicativo; builder exige arquivo fechado. Aguarde a conexão do caminho exato e use referências da leitura atual. Resultados identificam o modo.',
  open: 'Selecionar modo: auto usa o editor conectado ou Builder para DOCX fechado; editor abre o aplicativo; builder exige arquivo fechado.',
} });

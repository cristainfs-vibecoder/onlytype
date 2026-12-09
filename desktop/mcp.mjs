import { desktopConfig } from './agent-config.mjs';
import { ensureDesktopBridge } from './agent-launch.mjs';
const config = desktopConfig();
process.env.ONLYOFFICE_URL = config.origin;
process.env.ONLYOFFICE_DATA = config.data;
const { startMcp } = await import('../tools/onlyoffice-mcp/server.mjs');
await startMcp({ ensure: () => ensureDesktopBridge(config), mode: {
  instructions: 'Desktop: auto uses a connected editor or Builder for a closed DOCX. editor opens the app; builder requires a closed file. Wait for the exact path to connect and use references from the latest read. Results identify the mode.',
  open: 'Choose a mode: auto uses a connected editor or Builder for a closed DOCX; editor opens the app; builder requires a closed file.',
} });

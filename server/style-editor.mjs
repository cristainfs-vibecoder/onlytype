import { join } from 'node:path';
import { readJSON } from './files.mjs';

import { guid, version } from '../extensions/style-editor/menu-patch.mjs';

async function activeStyles(root, feature, session) {
  const state = await readJSON(join(root, feature, 'state.json')).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (state?.ready && state.version === version && (state.enabled || state.documents?.includes(session.id))) return state;
}

export async function styleEditorPlugin(root, session, origin) {
  if (!['docx', 'dotx'].includes(session.extension)) return;
  const [gallery, panel] = await Promise.all([
    activeStyles(root, 'style-editor', session),
    activeStyles(root, 'style-panel', session),
  ]);
  const config = { pluginsData: [] };
  if (gallery || panel) {
    const revision = [gallery?.revision, panel?.revision].filter(Boolean).join('-');
    config.pluginsData.push(`${origin}/sdkjs-plugins/local-style-editor/config.json?v=${encodeURIComponent(revision)}`);
    config.options = { [guid]: { gallery: Boolean(gallery),
      ...((panel || gallery).nativeFontPicker ? { nativeFontPicker: true } : {}) } };
    if (panel) config.autostart = [guid];
  }
  return config.pluginsData.length ? config : undefined;
}

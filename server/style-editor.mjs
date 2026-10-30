import { join } from 'node:path';
import { readJSON } from './files.mjs';

export async function styleEditorPlugin(root, session, origin) {
  if (!['docx', 'dotx'].includes(session.extension)) return;
  const config = { pluginsData: [] };
  try {
    const state = await readJSON(join(root, 'style-editor', 'state.json'));
    if (state.ready && state.version === '10.0.0-169' && (state.enabled || state.documents?.includes(session.id))) {
      config.pluginsData.push(`${origin}/sdkjs-plugins/local-style-editor/config.json?v=${encodeURIComponent(state.revision)}`);
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  try {
    const state = await readJSON(join(root, 'style-panel', 'state.json'));
    if (state.ready && state.version === '10.0.0-169' && (state.enabled || state.documents?.includes(session.id))) {
      config.pluginsData.push(`${origin}/sdkjs-plugins/local-style-editor/panel/config.json?v=${encodeURIComponent(state.revision)}`);
      config.autostart = ['asc.{3D37F290-C754-4F5A-AB7C-12E533CDBA63}'];
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  try {
    const state = await readJSON(join(root, 'paragraph-composer', 'state.json'));
    if (state.ready && state.version === '10.0.0-169' && /^[a-f0-9]{16}$/.test(state.revision)
      && (state.enabled || state.documents?.includes(session.id))) {
      config.pluginsData.push(`${origin}/sdkjs-plugins/paragraph-composer/${state.revision}/config.json`);
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return config.pluginsData.length ? config : undefined;
}

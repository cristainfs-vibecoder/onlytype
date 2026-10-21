import { join } from 'node:path';
import { readJSON } from './files.mjs';

export async function styleEditorPlugin(root, session, origin) {
  if (session.extension !== 'docx') return;
  try {
    const state = await readJSON(join(root, 'style-editor', 'state.json'));
    if (state.ready && state.version === '10.0.0-169' && (state.enabled || state.documents?.includes(session.id))) {
      return { pluginsData: [`${origin}/sdkjs-plugins/local-style-editor/config.json?v=${encodeURIComponent(state.revision)}`] };
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

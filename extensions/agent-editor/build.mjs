import { MAX_RESPONSE } from '../../shared/agent-contract.mjs';
import { readFile } from 'node:fs/promises';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
let cached;
export function nativeBundle() { return cached ??= buildNativeBundle(); }
async function buildNativeBundle() {
  const hash=(await read('../../shared/agent-fingerprint.mjs')).replace('export function','function');
  const common=(await read('../../shared/agent-range.mjs')).replaceAll('export function','function')+'\n'+await read('./native-common.js')+'\n'+await read('./native-links.js');
  const table=(await read('../../shared/agent-table.mjs')).replace('export function','function');
  const query='const agentMaxResponse='+MAX_RESPONSE+';\n'+await read('./native-query.js'),text=await read('./native-text.js');
  const objects=table+'\n'+await read('./native-objects.js'),styles=await read('./native-styles.js');
  // Embed the existing style functions from their source, not a generated UI
  // build. callCommand serializes each function, so its helpers must travel in
  // the same closure; regular text reads do not carry the style implementation.
  const styleSource=await read('../style-editor/plugin/commands.js');
  return `window.agentNativeQuery = function(){${hash}\n${common}\n${query}\nreturn agentRun(agentQuery);};\nwindow.agentNativeText = function(){${hash}\n${common}\n${text}\nreturn agentRun(agentText);};\nwindow.agentNativeObjects = function(){${hash}\n${common}\n${objects}\nreturn agentRun(agentObjects);};\nwindow.agentNativeStyle = function(){${hash}\n${common}\n${styleSource}\n${styles}\nreturn agentRun(agentStyles);};`;
}

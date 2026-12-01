import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { userSecret, assertSecret } from './user-files.mjs';
import { nativeBundle } from '../extensions/agent-editor/build.mjs';
import { nativeReceipt } from '../public/agent-receipt.mjs';
import { AGENT_GUID, nativeEntry } from '../shared/agent-contract.mjs';
export async function agentLayer(config) {
  const secret=config.secret??await userSecret(join(config.data,'agent'));
  assertSecret(secret);
  const prefix='Contents/Resources/editors/sdkjs-plugins/'+AGENT_GUID.replace(/^asc\./,'')+'/';
  const files={
    'config.json':JSON.stringify({name:'Local agent',guid:AGENT_GUID,version:'1.0.0',variations:[{description:'Local agent',url:'index.html',type:'system',isSystem:true,isVisual:false,isViewer:false,EditorsSupport:['word'],initDataType:'none',initData:'',buttons:[]}]}),
    'index.html':'<!doctype html><meta charset="utf-8"><script src="../v1/plugins.js"></script><script src="config.js"></script><script src="runtime.js"></script><script src="plugin.js"></script>',
    'config.js':'window.desktopAgentConfig='+JSON.stringify({origin:config.origin,secret})+';',
    'runtime.js':'window.desktopNativeEntry='+nativeEntry.toString()+';\nwindow.desktopAgentReceipt='+nativeReceipt.toString()+';\n'+await nativeBundle(),
    'plugin.js':await readFile(new URL('./agent-plugin.js',import.meta.url),'utf8'),
  };
  return Object.fromEntries(Object.entries(files).map(([name,bytes])=>[prefix+name,Buffer.from(bytes)]));
}

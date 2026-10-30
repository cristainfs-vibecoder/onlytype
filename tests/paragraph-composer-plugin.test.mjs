import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {styleEditorPlugin} from '../server/style-editor.mjs';
test('composition plugin is registered only for verified Word test documents',async t=>{
 const root=await mkdtemp(join(tmpdir(),'paragraph-plugin-'));t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(join(root,'paragraph-composer'));
 const path=join(root,'paragraph-composer/state.json');
 const state={ready:true,enabled:false,version:'10.0.0-169',revision:'1234567890abcdef',documents:['own']};await writeFile(path,JSON.stringify(state));
 assert.deepEqual(await styleEditorPlugin(root,{extension:'docx',id:'own'},'http://engine'),{pluginsData:['http://engine/sdkjs-plugins/paragraph-composer/1234567890abcdef/config.json']});
 assert.equal(await styleEditorPlugin(root,{extension:'docx',id:'other'},'http://engine'),undefined);
 assert.equal(await styleEditorPlugin(root,{extension:'xlsx',id:'own'},'http://engine'),undefined);
 state.ready=false;await writeFile(path,JSON.stringify(state));assert.equal(await styleEditorPlugin(root,{extension:'docx',id:'own'},'http://engine'),undefined);
});

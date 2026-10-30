import test from 'node:test';import assert from 'node:assert/strict';import{patchNotesController}from'../extensions/notes/patch.mjs';
import {runInNewContext} from 'node:vm';
test('native note view waits for Window before it can load AdvancedSettingsWindow',()=>{
 let configuration,declared=false;
 const source="define([\n    'core',\n    'documenteditor/main/app/view/Links'\n], function () {\n    DE.Controllers.Links = {};\n});";
 runInNewContext(patchNotesController(source,''),{require:{config(value){assert.equal(declared,false);configuration=value;}},define(){declared=true;}});
 assert.equal(configuration?.shim?.['documenteditor/main/app/view/NoteSettingsDialog']?.deps?.[0],'common/main/lib/component/Window');
});
test('notes loads the original view and native Window before replacing only the settings dialog',()=>{
 const source="define([\n    'core',\n    'documenteditor/main/app/view/Links'\n], function () {\n    'use strict';\n\n    DE.Controllers.Links = Backbone.Controller.extend({onNotesClick(){}});\n});";
 const result=patchNotesController(source,'INSTALL_NOTES();');
 assert.match(result,/'documenteditor\/main\/app\/view\/NoteSettingsDialog'/);assert.match(result,/'common\/main\/lib\/component\/Window'/);assert.ok(result.indexOf('INSTALL_NOTES();')<result.indexOf('DE.Controllers.Links ='));assert.match(result,/onNotesClick\(\)/);
 assert.throws(()=>patchNotesController('unknown','x'),/incompatível/);
});

test('bundled runtime is inserted literally, including replacement metacharacters',()=>{
 const runtime = 'const literal = "$& $`";';
 const result=patchNotesController("    'core',\n    DE.Controllers.Links = {};",runtime);
 assert.ok(result.includes(runtime));
});

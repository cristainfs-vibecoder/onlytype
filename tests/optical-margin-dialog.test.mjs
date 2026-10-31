import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
function dialog(config){
 const controls={enabled:{disabled:true},optical:{disabled:true},error:{textContent:''}},calls=[],closed=[];
 const cx={document:{getElementById:id=>controls[id],body:{dataset:{}}},Asc:{scope:{},plugin:{executeCommand:(...args)=>closed.push(args),callCommand(fn,a,b,cb){calls.push(fn);cb(config);}}}};
 cx.window=cx;vm.runInNewContext(readFileSync('extensions/paragraph-composer/plugin/dialog.js','utf8'),cx);cx.Asc.plugin.init();
 return {cx,controls,calls,closed};
}
test('dialog exposes both independent document options and Cancel sends no mutation',()=>{
 const {cx,controls,calls,closed}=dialog({composer:{enabled:true,unsupported:false},optical:{enabled:false,unsupported:false}});
 assert.equal(controls.enabled.checked,true);assert.equal(controls.optical.checked,false);assert.equal(controls.optical.disabled,false);
 cx.Asc.plugin.button(1);assert.equal(calls.length,1);assert.deepEqual(closed,[['close','']]);
});
test('incompatible metadata disables only its own control and is omitted from Apply',()=>{
 const {cx,controls}=dialog({composer:{enabled:false,unsupported:true},optical:{enabled:true,unsupported:false}});
 assert.equal(controls.enabled.disabled,true);assert.equal(controls.optical.disabled,false);assert.match(controls.error.textContent,/preservad/i);
 let scope;cx.Asc.plugin.callCommand=(fn,a,b,cb)=>{scope={...cx.Asc.scope};cb({composer:{enabled:false,unsupported:true},optical:{enabled:false,unsupported:false}});};
 controls.optical.checked=false;cx.Asc.plugin.button(0);assert.equal(scope.paragraphComposerEnabled,undefined);assert.equal(scope.opticalMarginEnabled,false);
});
test('Apply sends both choices in one command and reports a locked document without closing',()=>{
 const config={composer:{enabled:false,unsupported:false},optical:{enabled:false,unsupported:false}};
 const {cx,controls,calls,closed}=dialog(config);controls.enabled.checked=true;controls.optical.checked=true;
 cx.Asc.plugin.button(0);assert.equal(calls.length,2);assert.equal(cx.Asc.scope.paragraphComposerEnabled,true);assert.equal(cx.Asc.scope.opticalMarginEnabled,true);
 assert.equal(closed.length,0);assert.match(controls.error.textContent,/permissão/i);assert.equal(controls.enabled.disabled,false);assert.equal(controls.optical.disabled,false);
});

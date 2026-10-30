import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
let verifySources;try{({verifySources}=await import('../extensions/paragraph-composer/profile.mjs'));}catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;}
const hash=b=>createHash('sha256').update(b).digest('hex');
test('install refuses either source or native hook patch changed after the SDK build',()=>{
 assert.equal(typeof verifySources,'function');const engine=Buffer.from('engine'),patch=Buffer.from('hooks');
 const manifest={version:'10.0.0-169',sourceHashes:{'../paragraph-composer/engine.js':hash(engine),'../paragraph-composer/sdkjs.patch':hash(patch)}};
 assert.doesNotThrow(()=>verifySources(manifest,{engine,patch}));
 assert.throws(()=>verifySources(manifest,{engine,patch:Buffer.from('different hooks')}));
 assert.throws(()=>verifySources(manifest,{engine:Buffer.from('different engine'),patch}));
});

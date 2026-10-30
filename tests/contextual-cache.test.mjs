import test from'node:test';import assert from'node:assert/strict';import{revisionForEngine,nativeCacheTag}from'../extensions/contextual-indent/cache-tag.mjs';
const state=(main='a',base='b')=>({version:'10.0.0-169',enabled:true,installing:false,built:{'sdk-all.js':main.repeat(64),'sdk-all-min.js':base.repeat(64)}});
test('changing either SDK changes both session revision and browser cache namespace',()=>{for(const next of [state('c','b'),state('a','c')]){assert.notEqual(revisionForEngine(state()),revisionForEngine(next));assert.notEqual(nativeCacheTag(state()),nativeCacheTag(next))}});
test('an interrupted or incompatible engine cannot acquire a ready cache namespace',()=>{for(const invalid of [{...state(),installing:true},{...state(),version:'future'},{...state(),built:{'sdk-all.js':'invalid'}}])assert.throws(()=>nativeCacheTag(invalid))});
test('the original engine has a stable separate session revision and an explicit stock cache suffix',()=>{assert.match(nativeCacheTag({enabled:false}),/^_stock_[a-f0-9]{16}$/);assert.notEqual(revisionForEngine({enabled:false}),revisionForEngine(state()))});
test('a native font converter revision invalidates session and browser caches even when the SDK bytes stay the same',()=>{
 const first={...state(),fontFeaturesRevision:'c'.repeat(64)},next={...state(),fontFeaturesRevision:'d'.repeat(64)};
 assert.notEqual(revisionForEngine(first),revisionForEngine(next));assert.notEqual(nativeCacheTag(first),nativeCacheTag(next));
 assert.throws(()=>revisionForEngine({...state(),fontFeaturesRevision:'invalid'}));
});

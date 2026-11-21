import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePaths } from '../server/paths.mjs';
test('packaged layout preserves Unicode and separates immutable code from user state',()=>{
 const p=resolvePaths({codeRoot:'/Aplicativos/Peça à vista.app/Contents/Resources/app',flavor:'production',home:'/Usuários/José'});
 assert.equal(p.dataRoot,'/Usuários/José/Library/Application Support/OnlyOffice');
 assert.equal(p.helpersRoot,'/Aplicativos/Peça à vista.app/Contents/Helpers');
 assert.equal(p.engineAssetsRoot,'/Aplicativos/Peça à vista.app/Contents/Resources/engine');
 assert.equal(p.volumePrefix,'onlyoffice'); assert.equal(p.container,'onlyoffice-local'); assert.equal(p.bridgePort,4319);
});
test('test override keeps test identity and refuses shared production locations',()=>{
 const p=resolvePaths({codeRoot:'/tmp/arbitrário',flavor:'test',dataRoot:'/tmp/dados teste',cacheRoot:'/tmp/cache'});
 assert.equal(p.container,'onlyoffice-desktop-test');assert.equal(p.enginePort,8102);
 assert.equal(p.dataRoot,'/tmp/dados teste');
 assert.throws(()=>resolvePaths({codeRoot:'/tmp/a',flavor:'test',dataRoot:'/Applications/OnlyOffice/data'}));
 assert.throws(()=>resolvePaths({codeRoot:'/tmp/a',flavor:'test',dataRoot:'/Users/a/Library/Application Support/OnlyOffice'}));
});
test('layout refuses relative, overlapping and ambiguous identity roots',()=>{
 for(const options of [{codeRoot:'relative',flavor:'test'},{codeRoot:'/tmp/a',flavor:'unknown'},
 {codeRoot:'/tmp/a',flavor:'production',dataRoot:'/tmp/a/data',packaged:true},
 {codeRoot:'/tmp/a',flavor:'test',dataRoot:'/tmp/b',cacheRoot:'/tmp/b'}]) assert.throws(()=>resolvePaths(options));
});

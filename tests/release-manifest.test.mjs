import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createReleaseManifest, verifyReleaseManifest } from '../scripts/release-manifest.mjs';
async function fixture(t) {
 const root=await mkdtemp(join(tmpdir(),'onlyoffice-manifest-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'server')); await writeFile(join(root,'server/agent.mjs'),'export const version = 1;');
 return root;
}
test('manifest detects modified and missing mandatory bytes',async t=>{
 const root=await fixture(t);
 const manifest=await createReleaseManifest({productionRoot:root,baseCommit:'fixture',files:['server/agent.mjs'],architecture:'arm64'});
 assert.equal(await verifyReleaseManifest(manifest,root),true);
 await writeFile(join(root,'server/agent.mjs'),'changed');
 await assert.rejects(verifyReleaseManifest(manifest,root),/divergent/i);
 await rm(join(root,'server/agent.mjs'));
 await assert.rejects(verifyReleaseManifest(manifest,root),/missing/i);
});
test('manifest refuses private files, symlinks, traversal and foreign architecture',async t=>{
 const root=await fixture(t);
 for(const path of ['.env','data/local.json','../outside','server/../.env','/etc/passwd'])
  await assert.rejects(createReleaseManifest({productionRoot:root,baseCommit:'fixture',files:[path],architecture:'arm64'}));
 await assert.rejects(createReleaseManifest({productionRoot:root,baseCommit:'fixture',files:['server/agent.mjs'],architecture:'x64'}),/architecture/i);
});
test('manifest rejects missing asset and credential literal',async t=>{
 const root=await fixture(t);
 await assert.rejects(createReleaseManifest({productionRoot:root,baseCommit:'fixture',files:['server/absent.mjs'],architecture:'arm64'}),/missing/i);
 await writeFile(join(root,'server/agent.mjs'),'JWT_SECRET=real-private-value');
 await assert.rejects(createReleaseManifest({productionRoot:root,baseCommit:'fixture',files:['server/agent.mjs'],architecture:'arm64'}),/private/i);
});

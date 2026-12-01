import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nativePayload } from '../desktop/native-layer.mjs';
import { digest } from '../desktop/files.mjs';
test('native payload rejects modified build outputs before deployment',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'native-pins-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 await writeFile(join(dir,'x2t'),'good');
 const pin={native:{files:[{source:'x2t',path:'Contents/x2t',sha256:digest('good'),original:digest('official')}]}};
 assert.equal((await nativePayload(dir,pin)).desired['Contents/x2t'].toString(),'good');
 await writeFile(join(dir,'x2t'),'bad');await assert.rejects(nativePayload(dir,pin),/hash/);
});

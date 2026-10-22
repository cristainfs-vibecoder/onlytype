import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { transform } from '../style-editor/ui/node_modules/esbuild/lib/main.js';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
await mkdir(root+'validation/engine-built',{recursive:true});
for(const name of ['sdk-all-min.js','sdk-all.js']){
 const source=await readFile(root+'validation/upstream/sdkjs/deploy/sdkjs/word/'+name,'utf8');
 const result=await transform(source,{minify:true,target:'es2015',legalComments:'eof'});
 await writeFile(root+'validation/engine-built/'+name,result.code);
 console.log(name,Buffer.byteLength(result.code),createHash('sha256').update(result.code).digest('hex'));
}

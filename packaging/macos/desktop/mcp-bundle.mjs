import { mkdir, readFile, readdir, cp } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function bundleMcp(repo,destination,pin) {
 let build;
 const setup='Run npm ci in tools/onlyoffice-mcp and extensions/style-editor/ui before building the desktop package.';
 try {({build}=await import(pathToFileURL(join(repo,'extensions/style-editor/ui/node_modules/esbuild/lib/main.js')).href));}
 catch(error){throw Error('MCP bundler unavailable. '+setup,{cause:error});}
 let result;
 try {
  result=await build({absWorkingDir:repo,entryPoints:['tools/onlyoffice-mcp/server.mjs'],outfile:destination,bundle:true,platform:'node',format:'esm',target:'node'+pin.version,
   external:['../../server/paths.mjs'],legalComments:'inline',logLevel:'silent',metafile:true});
 } catch(error){throw Error('MCP bundle failed: '+error.message+' '+setup,{cause:error});}
 const packages=new Set();
 for(const input of Object.keys(result.metafile.inputs)){
  const match=input.match(/^(.*\bnode_modules\/(?:@[^/]+\/)?[^/]+)\//);
  if(match)packages.add(resolve(repo,match[1]));
 }
 const licenses=join(dirname(destination),'licenses');await mkdir(licenses,{recursive:true});
 for(const root of [...packages].sort()){
  const {name,version}=JSON.parse(await readFile(join(root,'package.json'))),files=(await readdir(root,{withFileTypes:true})).filter(file=>file.isFile()&&/^(?:licen[cs]e|notice|copying)(?:[._-].*)?$/i.test(file.name));
  if(!files.some(file=>/^(?:licen[cs]e|copying)(?:[._-].*)?$/i.test(file.name)))throw Error('Bundled MCP package has no license file: '+name);
  for(const file of files)await cp(join(root,file.name),join(licenses,name.replace(/[^a-zA-Z0-9._-]/g,'-')+'-'+version+'-'+file.name+'.txt'));
 }
 return result;
}

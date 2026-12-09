import { bundleNode, nodeScript } from './node-runtime.mjs';
import { composeLayer } from '../../../desktop/layer.mjs';
import { sha256 } from '../../../scripts/release-manifest.mjs';
import { mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { digest } from '../../../desktop/files.mjs';
import { inventory } from '../../../desktop/installer.mjs';
import { builderFontLists } from '../../../desktop/builder-fonts.mjs';
import { assertPortablePayload } from './portable-payload.mjs';
import { packageName, version } from './package-name.mjs';
import { componentPackage, distribution } from './distribution.mjs';
const run=promisify(execFile),repo=fileURLToPath(new URL('../../../',import.meta.url));
if (!process.argv[2]) throw Error('Pass the explicit build directory');
const build=resolve(process.argv[2]),out=join(build,'pkg');
const pin=JSON.parse(await readFile(join(repo,'desktop/manifest.json'))),work=join(out,'stage6-package'),payload=join(work,'payload');
await mkdir(out,{recursive:true,verbatimSymlinks:true});await rm(work,{recursive:true,force:true});await mkdir(payload,{recursive:true,verbatimSymlinks:true});
const nodePin=JSON.parse(await readFile(join(repo,'desktop/node-runtime.json')));
await bundleNode(build,join(payload,'runtime'),nodePin);
const renderScript=async name=>nodeScript(await readFile(join(repo,'packaging/macos/desktop/scripts',name),'utf8'),nodePin);
await writeFile(join(payload,'runtime/check-node.sh'),await renderScript('check-node.sh'));
const official=join(build,'official/ONLYOFFICE.app');
const {desired}=await composeLayer({app:official,pin,sdk:join(build,'sdk-desktop-output')});
const manifest={};for(const [path,bytes]of Object.entries(desired)){
 manifest[path]={sha256:bytes===null?null:digest(bytes),original:pin.originals[path]??null};
 if(bytes!==null){await mkdir(dirname(join(payload,'web',path)),{recursive:true,verbatimSymlinks:true});await writeFile(join(payload,'web',path),bytes);}
}
await writeFile(join(payload,'web-manifest.json'),JSON.stringify(manifest));
for(const name of ['converter','sdkjs'])await cp(join(build,'out-patched',name),join(payload,'native',name),{recursive:true,verbatimSymlinks:true});
await cp(join(build,'out-patched/documentbuilder'),join(payload,'builder'),{recursive:true,verbatimSymlinks:true});
// The native generator records scanned paths verbatim; initialize at install time.
for(const name of builderFontLists)await rm(join(payload,name),{force:true});
// Pinned: the installer runs this binary as root against the Builder frameworks.
const fontsGenerator=join(payload,'builder/allfontsgen'),fontsGeneratorSha256='715e50cdaff89e2391f190043f5cbf6ef6f570b735444e606ec529f357dcad68';
await cp(join(build,'src/core/build/bin/mac_arm64/allfontsgen'),fontsGenerator);
if(await sha256(fontsGenerator)!==fontsGeneratorSha256)throw Error('Unexpected allfontsgen build; review it and update the pin');
const {stdout:loads}=await run('/usr/bin/otool',['-l',fontsGenerator],{maxBuffer:1<<20});
if(!/path @executable_path \(/.test(loads))await run('/usr/bin/install_name_tool',['-add_rpath','@executable_path',fontsGenerator]);
await run('/usr/bin/codesign',['--force','--sign','-','--timestamp=none',fontsGenerator]);
await run('/usr/bin/xcrun',['swiftc','-O',join(repo,'native/Files.swift'),'-o',join(payload,'onlyoffice-files')],{timeout:120000});
const code=join(payload,'code');
for(const name of ['desktop','server','shared','extensions/agent-editor','tools/onlyoffice-mcp'])await cp(join(repo,name),join(code,name),{recursive:true,verbatimSymlinks:true,filter:path=>!path.includes('/.git')});
await mkdir(join(code,'public'),{recursive:true});await cp(join(repo,'public/agent-receipt.mjs'),join(code,'public/agent-receipt.mjs'));
await mkdir(join(code,'scripts'),{recursive:true});await cp(join(repo,'scripts/release-manifest.mjs'),join(code,'scripts/release-manifest.mjs'));
await mkdir(join(code,'extensions/style-editor/plugin'),{recursive:true});await cp(join(repo,'extensions/style-editor/plugin/commands.js'),join(code,'extensions/style-editor/plugin/commands.js'));
await writeFile(join(payload,'payload-hashes.json'),JSON.stringify(await inventory(payload)));
const scripts=join(work,'scripts');await cp(join(repo,'packaging/macos/desktop/scripts'),scripts,{recursive:true,verbatimSymlinks:true});
for(const name of ['check-node.sh','preinstall'])await writeFile(join(scripts,name),await renderScript(name));
await cp(join(payload,'runtime'),join(scripts,'runtime'),{recursive:true,verbatimSymlinks:true});
await assertPortablePayload([payload,scripts]);
await run('/usr/bin/tar',['-czf',join(scripts,'payload.tar.gz'),'-C',work,'payload'],{timeout:120000,maxBuffer:65536});
const pkg=join(out,packageName);
await run('/usr/bin/pkgbuild',['--nopayload','--identifier','local.onlyoffice.retail.layer','--version',version,'--scripts',scripts,join(work,componentPackage)],{timeout:120000,maxBuffer:65536});
const distributionFile=join(work,'Distribution.xml');await writeFile(distributionFile,distribution(version));
await run('/usr/bin/productbuild',['--distribution',distributionFile,'--resources',join(repo,'packaging/macos/desktop/resources'),'--package-path',work,pkg],{timeout:120000,maxBuffer:65536});
await writeFile(join(out,'SHA256SUMS'),await sha256(pkg)+'  '+pkg.split('/').at(-1)+'\n');console.log(pkg);

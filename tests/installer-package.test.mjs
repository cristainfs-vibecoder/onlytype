import { spawnSync } from 'node:child_process';
import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('tools/onlyoffice-mcp/node_modules', 'extensions/style-editor/ui/node_modules');
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, symlink, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inspectPayload } from '../scripts/build-installer.mjs';
test('payload inspection refuses unlisted private material and symlinks before packaging',async t=>{const root=await mkdtemp(join(tmpdir(),'onlyoffice-payload-'));t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(join(root,'Contents/Resources/app'),{recursive:true});const good='Contents/Resources/app/main.mjs';await writeFile(join(root,good),'export const ready=true;');assert.equal((await inspectPayload(root,[good])).length,1);await writeFile(join(root,'Contents/Resources/app/.env'),'JWT_SECRET=fixture');await assert.rejects(inspectPayload(root,[good]),/private|unlisted/i);await rm(join(root,'Contents/Resources/app/.env'));await symlink('/tmp',join(root,'Contents/Resources/app/linked'));await assert.rejects(inspectPayload(root,[good]),/link/i);});
test('payload inspection refuses missing required assets and sensitive content',async t=>{const root=await mkdtemp(join(tmpdir(),'onlyoffice-payload-'));t.after(()=>rm(root,{recursive:true,force:true}));await assert.rejects(inspectPayload(root,['Contents/MacOS/launcher']),/missing/i);await mkdir(join(root,'Contents/Resources'),{recursive:true});await writeFile(join(root,'Contents/Resources/config.json'),'-----BEGIN PRIVATE KEY-----');await assert.rejects(inspectPayload(root,['Contents/Resources/config.json']),/private/i);});
// The legacy server installer checks for its container tools before anything else.
const legacyTools=['node','docker','colima','limactl'].every(tool=>spawnSync('/usr/bin/which',[tool]).status===0);
test('Installer preflight refuses symlinks and pending saved-state files without replacing files',{skip:!legacyTools&&'requires node, docker, colima and limactl on PATH (legacy server installer)'},async t=>{
 const root=await mkdtemp(join(tmpdir(),'onlyoffice-preflight-'));t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(join(root,'Applications'));
 const {execFile}=await import('node:child_process'),{promisify}=await import('node:util');const run=promisify(execFile);const script=join(root,'preinstall');
 const source=await readFile(new URL('../packaging/macos/scripts/preinstall',import.meta.url),'utf8');
 await writeFile(script,source.replace('/usr/sbin/lsof','/usr/bin/false').replace('/usr/bin/pgrep','/usr/bin/false'),{mode:0o700});
 await symlink('/tmp',join(root,'Applications/OnlyOffice.app'));await assert.rejects(run(script,['fixture.pkg','/Applications',root]));await rm(join(root,'Applications/OnlyOffice.app'));
 const sessions=join(root,'Users/fixture/Library/Application Support/OnlyOffice/sessions/one');await mkdir(sessions,{recursive:true});await writeFile(join(sessions,'session.json'),JSON.stringify({closed:true,version:2,committed:1}));
 await assert.rejects(run(script,['fixture.pkg','/Applications',root]));
 await writeFile(join(sessions,'session.json'),JSON.stringify({closed:true,version:2,committed:2}));await run(script,['fixture.pkg','/Applications',root]);
 for(const extra of [{stage:{version:2}},{pendingCandidate:{version:2}}]){await writeFile(join(sessions,'session.json'),JSON.stringify({closed:true,version:2,committed:2,recovered:0,...extra}));await assert.rejects(run(script,['fixture.pkg','/Applications',root]));}
});
test('payload refuses a hardcoded personal home path in runtime resources',async t=>{
 const root=await mkdtemp(join(tmpdir(),'onlyoffice-home-path-'));t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(join(root,'Contents/Resources/app'),{recursive:true});const file='Contents/Resources/app/compatibility.mjs';await writeFile(join(root,file),"export const legacy='/Users/private-person/Developer/OnlyOffice';");await assert.rejects(inspectPayload(root,[file]),/private|personal/i);
});

test('bundled MCP starts without node_modules and its manifest covers generated layout and licenses', { skip }, async t => {
  const { bundleMcp } = await import('../scripts/build-installer.mjs');
  const { createReleaseManifest, verifyReleaseManifest } = await import('../scripts/release-manifest.mjs');
  const { Client } = await import('../tools/onlyoffice-mcp/node_modules/@modelcontextprotocol/client/dist/index.mjs');
  const { StdioClientTransport } = await import('../tools/onlyoffice-mcp/node_modules/@modelcontextprotocol/client/dist/stdio.mjs');
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-bundled-mcp-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'tools/onlyoffice-mcp'), { recursive: true });
  await mkdir(join(root, 'server'));
  await writeFile(join(root, 'server/paths.mjs'), await readFile(new URL('../server/paths.mjs', import.meta.url)));
  await writeFile(join(root, 'packaging-layout.json'), JSON.stringify({ flavor: 'production', packaged: true }));
  const licenses = await bundleMcp(root);
  assert.deepEqual(licenses.sort(), ['licenses/modelcontextprotocol_core-LICENSE.txt',
    'licenses/modelcontextprotocol_server-LICENSE.txt', 'licenses/zod-LICENSE.txt']);
  const files = ['tools/onlyoffice-mcp/server.mjs', 'server/paths.mjs', 'packaging-layout.json', ...licenses];
  assert.equal((await inspectPayload(root, files)).length, 6);
  const manifest = await createReleaseManifest({ productionRoot: root, files, baseCommit: 'fixture',
    releaseVersion: '2026.11.20.1', build: '2026112001', architecture: 'arm64' });
  assert.equal(manifest.releaseVersion, '2026.11.20.1');
  assert.equal(manifest.build, '2026112001');
  assert.equal(await verifyReleaseManifest(manifest, root), true);
  const client = new Client({ name: 'packaging-test', version: '1.0.0' });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({ command: process.execPath,
    args: [join(root, 'tools/onlyoffice-mcp/server.mjs')], stderr: 'pipe',
    env: { ...process.env, ONLYOFFICE_DATA: join(root, 'state'), ONLYOFFICE_URL: 'http://127.0.0.1:1' } }));
  const catalog = await client.listTools();
  assert.ok(catalog.tools.some(tool => tool.name === 'onlyoffice_documents'));
  assert.ok(catalog.tools.some(tool => tool.name === 'onlyoffice_link_update'));
});

// Keep the installer, filesystem journal and rollback real. Replace only OS/app
// services so the fixture never signs, launches or modifies an installed app.
import { registerHooks } from 'node:module';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, rm, realpath, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installPaths } from '../../desktop/installer.mjs';

let sequence = 0;
export async function installerFixture(t) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'installer-race-'));
  const key = '__installerRace' + (++sequence), url = new URL('../../desktop/installer.mjs', import.meta.url).href + '?' + key;
  const p = installPaths(root), payload = join(root, 'incoming');
  const state = {running: false, checks: 0, userActions: []};
  const run = promisify(execFile);
  const fakeExec = () => { throw Error('Use promisified execFile'); };
  fakeExec[promisify.custom] = async (file, args, options) => {
    if (file.endsWith('/builder/allfontsgen')) {
      if (state.failFonts) throw Error('Font generation failed');
      const common=join(p.payload,'builder/sdkjs/common'),fonts=join(p.payload,'builder/fonts');
      await writeFile(join(common,'AllFonts.js'),'generated font list');
      await writeFile(join(common,'font_selection.bin'),'generated selection');
      await writeFile(join(common,'fonts.log'),'ONLYOFFICE_FONTS_VERSION_15\n'+fonts+'/sample.ttf\n'+fonts+'/sample.ttf\n');
      return {stdout:'',stderr:''};
    }
    if (file === '/usr/bin/plutil') return {stdout: JSON.stringify({CFBundleIdentifier:'asc.onlyoffice.ONLYOFFICE',CFBundleShortVersionString:'10.0.0',CFBundleVersion:'564'}), stderr:''};
    if (file === '/usr/bin/codesign') return {stdout:'',stderr:'TeamIdentifier='+(args.at(-1) === p.backup && state.backupTeam || '2WH24U26GJ')};
    if (file === process.execPath || file.endsWith('/runtime/node')) {
      const {action} = JSON.parse(args[1]); state.userActions.push(action);
      return {stdout: JSON.stringify(action === 'prepare' ? {secret:'a'.repeat(64)} : {}), stderr:''};
    }
    return run(file, args, options);
  };
  globalThis[key] = {
    execFile: fakeExec,
    assertAppClosed: async app => { if (app !== p.app) throw Error('Unexpected app path'); state.checks++; if (state.running) throw Error('Quit ONLYOFFICE normally before changing or verifying its layer.'); },
    composeLayer: async () => ({}),
    applyLayer: async ({app}) => writeFile(join(app,'layer'), 'candidate'),
    acquireProcessLock: async lock => { await mkdir(lock); return () => rm(lock,{recursive:true}); },
    agentLayer: async () => ({'Contents/agent/config.js':'fixture credential'}),
  };
  const module = (source) => 'data:text/javascript,' + encodeURIComponent(source);
  const platform = new URL('../../desktop/platform.mjs', import.meta.url).href;
  const mocks = {
    './platform.mjs': `export {noLinks,inventory,officialDmg} from ${JSON.stringify(platform)}; export const assertAppClosed=globalThis.${key}.assertAppClosed,verifySignature=async()=>{},adhocSign=async()=>{};`,
    './layer.mjs': `export const {composeLayer,applyLayer}=globalThis.${key};`,
    './agent-layer.mjs': `export const {agentLayer}=globalThis.${key};`,
    './process-lock.mjs': `export const {acquireProcessLock}=globalThis.${key};`,
    'node:child_process': `export const {execFile}=globalThis.${key};`,
  };
  const hook = registerHooks({resolve(specifier, context, next) {
    return context.parentURL === url && mocks[specifier] ? {url:module(mocks[specifier]),shortCircuit:true} : next(specifier,context);
  }});
  t.after(async () => { hook.deregister(); delete globalThis[key]; await rm(root,{recursive:true,force:true}); });
  await mkdir(join(p.app,'Contents'),{recursive:true}); await writeFile(join(p.app,'Contents/Info.plist'),'official');
  await mkdir(join(payload,'runtime'),{recursive:true}); await writeFile(join(payload,'runtime/check-node.sh'),'# fixture\n');
  await mkdir(join(payload,'builder/sdkjs/common'),{recursive:true});
  await writeFile(join(payload,'payload-hashes.json'),JSON.stringify({'runtime/check-node.sh':'faa5b4816800b8cbe1595e5533fe36c53f396c0c26a3a876dd3e4085232348a1'}));
  const {install} = await import(url);
  return {root,p,payload,state,install: options => install({root,payload,...options}),read: path => readFile(path,'utf8')};
}

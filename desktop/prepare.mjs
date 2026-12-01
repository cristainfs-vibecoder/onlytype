import { desktopPaths } from './paths.mjs';
import { officialDmg, adhocSign, verifySignature } from './platform.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir, lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { isolateInfo } from './identity.mjs';

const run = promisify(execFile);
const pin = JSON.parse(await readFile(new URL('./manifest.json', import.meta.url)));
if (!process.argv[2]) throw Error('Usage: node desktop/prepare.mjs /explicit/test-root');
const base = desktopPaths({ root: process.argv[2] }).test;
const app = join(base, 'ONLYOFFICE.app');
const dmg = join(base, 'ONLYOFFICE-arm.dmg');
if (await lstat(app).catch(e => { if (e.code !== 'ENOENT') throw e; })) throw Error('Test app already exists; refusing to replace it');
await mkdir(base, { recursive: true });
await officialDmg({ dmg, mount: join(base, '.mount-preparation'), pin, use: async source => {
  const original = await readFile(join(source, 'Contents/Info.plist'));
  const isolated = isolateInfo(original, pin);
  await run('ditto', [source, app], { maxBuffer: 65536 });
  await writeFile(join(base, 'official-Info.plist'), original, { flag: 'wx' });
  await writeFile(join(app, 'Contents/Info.plist'), isolated);
  await adhocSign(app);
  await verifySignature(app);
  console.log(JSON.stringify({ app, bundleId: pin.testBundleId, dmg: pin.dmg.sha256 }));
} });

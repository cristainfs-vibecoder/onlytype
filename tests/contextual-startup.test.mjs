import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
async function boot(t, verdict) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-startup-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const path of ['server', 'scripts', 'data/contextual-indent', 'extensions/contextual-indent']) await mkdir(join(root, path), { recursive: true });
  await writeFile(join(root, 'server/main.mjs'), await readFile(new URL('../server/main.mjs', import.meta.url)));
  await writeFile(join(root, 'extensions/contextual-indent/cache-tag.mjs'), await readFile(new URL('../extensions/contextual-indent/cache-tag.mjs', import.meta.url)));
  await writeFile(join(root, '.env'), 'JWT_SECRET=synthetic-test-secret\n');
  await writeFile(join(root, 'data/contextual-indent/state.json'), JSON.stringify({ enabled: true, version: '10.0.0-169', built: { 'sdk-all.js': 'a'.repeat(64), 'sdk-all-min.js': 'b'.repeat(64) } }));
  const log = join(root, 'order.log');
  const mark = `import {appendFileSync} from 'node:fs';const mark=s=>appendFileSync(${JSON.stringify(log)},s+'\\n');`;
  await writeFile(join(root, 'server/fonts.mjs'), mark + `export class FontSync { constructor(){mark('fonts')} sync(){return Promise.resolve({changed:false})} }`);
  await writeFile(join(root, 'server/app.mjs'), mark + `export async function createApp(){mark('app');return{server:{on(){},close(){}},async listen(){mark('listen');return'fake'}}}`);
  for (const name of ['style-editor', 'style-panel', 'grid', 'header']) await writeFile(join(root, 'scripts', name + '.mjs'), mark + `mark('${name}');`);
  await writeFile(join(root, 'extensions/contextual-indent/install.mjs'), mark + `mark('verify:'+process.argv[2]);${verdict === 'error' ? "throw Error('SDK differs from enabled fork')" : `console.log(JSON.stringify(${JSON.stringify(verdict)}));`}`);
  const result = await run(process.execPath, [join(root, 'server/main.mjs')], { timeout: 5000 }).then(value => ({ ...value, failed: false }), error => ({ failed: true, stderr: error.stderr }));
  const order = await readFile(log, 'utf8').catch(() => '');
  return { ...result, order: order.trim().split('\n') };
}
test('startup verifies actual SDK assets before extension sync, fonts or listening', async t => {
  const result = await boot(t, { verified: true });
  assert.equal(result.failed, false, result.stderr);
  assert.equal(result.order[0], 'verify:verify');
  assert.ok(result.order.includes('fonts') && result.order.includes('listen'));
});
for (const verdict of ['error', { recoveryRequired: true }]) test('startup refuses readiness when actual assets mismatch or need recovery: ' + JSON.stringify(verdict), async t => {
  const result = await boot(t, verdict);
  assert.equal(result.failed, true);
  assert.deepEqual(result.order, ['verify:verify']);
});

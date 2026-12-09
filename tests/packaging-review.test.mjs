import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as paths from '../server/paths.mjs';
const run = promisify(execFile);

test('PR41 production: source checkout rejects production flavor including env override', async () => {
  assert.throws(() => paths.resolvePaths({ codeRoot: '/tmp/source', flavor: 'production', packaged: false }), /packaged/i);
  await assert.rejects(run(process.execPath, ['--input-type=module', '-e', 'await import("./server/paths.mjs")'], { env: { ...process.env, ONLYOFFICE_FLAVOR: 'production' } }), /packaged/i);
});

test('PR41 APFS: test data and cache guards ignore case', () => {
  for (const path of ['/applications/onlyoffice/DATA', '/Users/a/library/application support/ONLYOFFICE/sub', '/Users/a/LIBRARY/caches/onlyoffice']) {
    for (const key of ['dataRoot', 'cacheRoot']) assert.throws(() => paths.resolvePaths({ codeRoot: '/tmp/source', flavor: 'test', [key]: path }), /production/);
  }
});

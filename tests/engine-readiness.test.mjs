import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

test('desktop readiness waits for native font/cache initialization even when health and old gzip assets exist', async t => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-readiness-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'word'));
  await writeFile(join(root, 'word/sdk-all.js.gz'), 'prior cached asset');
  await writeFile(join(root, 'word/sdk-all-min.js.gz'), 'prior cached asset');
  await writeFile(join(root, 'busy'), 'initializing');
  await writeFile(join(root, 'pgrep'), `#!/bin/sh\ntest -f '${join(root, 'busy')}'\n`, { mode: 0o700 });
  const source = await readFile(new URL('../onlyoffice.command', import.meta.url), 'utf8');
  const condition = source.match(/sh -ec \\\n\s*'([^']*sdk-all[^']*)'/)?.[1];
  assert.ok(condition, 'Executar o mesmo predicado de prontidão do launcher');
  const command = condition.replaceAll('/var/www/onlyoffice/documentserver/sdkjs', root);
  const execute = () => promisify(execFile)('/bin/sh', ['-ec', command], { env: { ...process.env, PATH: `${root}:${process.env.PATH}` } });
  await assert.rejects(execute(), 'Assets da partida anterior não provam o fim da inicialização atual');
  await rm(join(root, 'busy'));
  await execute();
});

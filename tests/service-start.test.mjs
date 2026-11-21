import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, utimes, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

test('concurrent cold starts share one bridge and await plugin initialization longer than ten seconds', async t => {
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-service-start-'));
  t.after(async () => {
    for (const pid of (await readFile(join(root, 'started'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean)) {
      try { process.kill(Number(pid), 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
    await rm(root, { recursive: true, force: true });
  });
  for (const folder of ['scripts', 'native', 'server', 'bin/ONLYOFFICE Files.app/Contents/MacOS']) await mkdir(join(root, folder), { recursive: true });
  const source = await readFile(new URL('../scripts/service.mjs', import.meta.url), 'utf8');
  await writeFile(join(root, 'scripts/service.mjs'), source.replace('`http://localhost:${layout.bridgePort}`', JSON.stringify(`http://127.0.0.1:${port}`)));
  await writeFile(join(root, 'server/paths.mjs'), await readFile(new URL('../server/paths.mjs', import.meta.url)));
  await writeFile(join(root, 'native/Files.swift'), 'fixture');
  await writeFile(join(root, 'scripts/build-native.mjs'), 'throw Error("Unexpected rebuild")');
  const future = new Date(Date.now() + 60000);
  for (const name of ['bin/onlyoffice-files', 'bin/ONLYOFFICE Files.app/Contents/MacOS/onlyoffice-files', 'bin/ONLYOFFICE Files.app/Contents/Info.plist']) {
    await writeFile(join(root, name), 'fixture'); await utimes(join(root, name), future, future);
  }
  await writeFile(join(root, 'server/main.mjs'), `import {createServer} from 'node:http';import {appendFileSync} from 'node:fs';
appendFileSync(${JSON.stringify(join(root, 'started'))},String(process.pid)+'\\n');
setTimeout(()=>createServer((q,s)=>s.end(JSON.stringify({app:'onlyoffice-desktop-test-files',ready:true}))).listen(${port},'127.0.0.1'),11000);
`);
  const execute = promisify(execFile);
  const results = await Promise.allSettled([1,2].map(() => execute(process.execPath, [join(root, 'scripts/service.mjs'), 'start'], { timeout: 30000 })));
  const failures = results.filter(result => result.status === 'rejected');
  assert.equal(failures.length, 0, 'A inicialização deve aguardar a ponte mesmo quando os plugins levam mais de dez segundos');
  assert.equal((await readFile(join(root, 'started'), 'utf8')).trim().split('\n').length, 1, 'Inicializações simultâneas não podem criar duas pontes');
});

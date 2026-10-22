import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';

const desktop = await import('../scripts/desktop-service.mjs').catch(() => ({}));

async function fixture(t, status = 200, body = { stopped: true }) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-desktop-'));
  await mkdir(join(root, 'data'));
  await writeFile(join(root, 'data/local.json'), JSON.stringify({ secret: 'synthetic-desktop-secret' }));
  t.after(() => rm(root, { recursive: true, force: true }));
  const requests = [];
  const server = createServer((req, res) => {
    requests.push({ url: req.url, method: req.method, auth: req.headers.authorization });
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return { root, origin: `http://127.0.0.1:${server.address().port}`, requests };
}

test('desktop startup invokes the existing launcher from the configured installation', async t => {
  assert.equal(typeof desktop.startDesktop, 'function');
  const f = await fixture(t);
  const { readFile } = await import('node:fs/promises');
  await writeFile(join(f.root, 'onlyoffice.command'), '#!/bin/zsh\nprintf "%s" "$1" > "$PWD/started"\n', { mode: 0o700 });
  await desktop.startDesktop({ root: f.root });
  assert.equal(await readFile(join(f.root, 'started'), 'utf8'), 'start');
});

for (const error of ['UNSAVED', 'EDITOR_OPEN', 'FONT_SYNC_ACTIVE']) test(`desktop shutdown preserves services when the bridge reports ${error}`, async t => {
  assert.equal(typeof desktop.stopDesktop, 'function');
  const f = await fixture(t, 409, { error, message: 'Preserve a sessão em uso.' });
  let commands = 0;
  await assert.rejects(desktop.stopDesktop({ ...f, execute: async () => { commands++; } }), { code: error });
  assert.equal(commands, 0, 'A recusa da ponte precisa impedir qualquer parada de processo ou contêiner');
  assert.deepEqual(f.requests, [{ url: '/api/shutdown', method: 'POST', auth: 'Bearer synthetic-desktop-secret' }]);
});

test('desktop shutdown stops only its motor and never stops the shared virtual machine', async t => {
  assert.equal(typeof desktop.stopDesktop, 'function');
  const f = await fixture(t);
  const commands = [];
  await desktop.stopDesktop({ ...f, execute: async (program, args) => {
    commands.push([program, ...args]);
    return { stdout: args.includes('ps') ? 'other-test\n' : '' };
  } });
  assert.deepEqual(commands, [
    ['docker', '--context', 'colima-onlyoffice', 'stop', '--timeout', '60', 'onlyoffice-local'],
  ]);
});

test('desktop shutdown cannot race a new container starting in the shared VM', async t => {
  assert.equal(typeof desktop.stopDesktop, 'function');
  const f = await fixture(t);
  const commands = [];
  await desktop.stopDesktop({ ...f, execute: async (program, args) => {
    commands.push([program, ...args]);
    return { stdout: '' };
  } });
  assert.equal(commands.length, 1, 'Nenhuma decisão sobre a VM pode se basear num snapshot de contêineres');
  assert.equal(commands[0][0], 'docker');
});

test('a failed motor stop reports partial shutdown so the app can restore the bridge', async t => {
  const f = await fixture(t);
  await assert.rejects(desktop.stopDesktop({ ...f, execute: async () => { throw new Error('Docker indisponível'); } }),
    error => error.code === 'PARTIAL_STOP' && error.bridgeStopped === true && /Docker indisponível/.test(error.message));
});

test('an unavailable bridge cannot authorize a destructive shutdown', async t => {
  assert.equal(typeof desktop.stopDesktop, 'function');
  const f = await fixture(t);
  let commands = 0;
  await assert.rejects(desktop.stopDesktop({ ...f, origin: 'http://127.0.0.1:1', execute: async () => { commands++; } }));
  assert.equal(commands, 0);
});

test('an unexpected successful shutdown response cannot authorize stopping the motor', async t => {
  assert.equal(typeof desktop.stopDesktop, 'function');
  const f = await fixture(t, 200, { ready: true });
  let commands = 0;
  await assert.rejects(desktop.stopDesktop({ ...f, execute: async () => { commands++; } }));
  assert.equal(commands, 0);
});

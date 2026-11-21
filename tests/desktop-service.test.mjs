import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, realpath, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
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
    const answer = typeof body === 'function' ? body(requests.length) : { status, body };
    res.writeHead(answer.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(answer.body));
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
  assert.equal(commands.length, 2);
  assert.deepEqual(commands[0].slice(0, 7), ['docker', '--context', 'colima-onlyoffice', 'exec', 'onlyoffice-desktop-test', 'sh', '-ec']);
  assert.match(commands[0][7], /supervisorctl shutdown/);
  assert.match(commands[0][7], /test ! -e \/var\/run\/supervisord.pid/);
  assert.deepEqual(commands[1], ['docker', '--context', 'colima-onlyoffice', 'stop', '--timeout', '60', 'onlyoffice-desktop-test']);
});

test('desktop shutdown cannot race a new container starting in the shared VM', async t => {
  assert.equal(typeof desktop.stopDesktop, 'function');
  const f = await fixture(t);
  const commands = [];
  await desktop.stopDesktop({ ...f, execute: async (program, args) => {
    commands.push([program, ...args]);
    return { stdout: '' };
  } });
  assert.equal(commands.length, 2, 'Somente o supervisor e o contêiner desta instalação podem ser parados');
  assert.ok(commands.every(command => command[0] === 'docker' && command.includes('onlyoffice-desktop-test')));
});

test('a failed supervisor shutdown reports partial stop without forcing the container down', async t => {
  const f = await fixture(t);
  const calls = [];
  await assert.rejects(desktop.stopDesktop({ ...f, execute: async (_, args) => { calls.push(args); throw new Error('Docker indisponível'); } }),
    error => error.code === 'PARTIAL_STOP' && error.bridgeStopped === true && /Docker indisponível/.test(error.message));
  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes('exec'));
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

async function runStopCommand(f) {
  await mkdir(join(f.root, 'scripts'));
  await mkdir(join(f.root, 'server'));
  await writeFile(join(f.root, 'server/paths.mjs'), await readFile(new URL('../server/paths.mjs', import.meta.url)));
  await mkdir(join(f.root, 'bin'));
  const source = (await readFile(new URL('../scripts/desktop-service.mjs', import.meta.url), 'utf8')).replace("origin: `http://localhost:${layout.bridgePort}`", `origin: '${f.origin}'`);
  const script = join(f.root, 'scripts/desktop-service.mjs');
  await writeFile(script, source);
  await writeFile(join(f.root, 'bin/docker'), '#!/bin/sh\nexit 0\n', { mode: 0o700 });
  return promisify(execFile)(process.execPath, [await realpath(script), 'stop'], {
    timeout: 10000, env: { ...process.env, PATH: `${join(f.root, 'bin')}:${process.env.PATH}` },
  });
}

test('the native shutdown command waits for an ongoing font sync before stopping services', async t => {
  const f = await fixture(t, 409, count => count < 3
    ? { status: 409, body: { error: 'FONT_SYNC_ACTIVE', message: 'Aguarde as fontes.' } }
    : { status: 200, body: { stopped: true } });
  const result = await runStopCommand(f);
  assert.equal(result.stderr, '');
  assert.equal(f.requests.length, 3, 'A parada só continua após a ponte confirmar que as fontes terminaram');
});

test('native quit stops retrying promptly when another editor stays connected', async t => {
  const f = await fixture(t, 409, { error: 'EDITOR_OPEN', message: 'Outro editor está aberto.' });
  await assert.rejects(runStopCommand(f), { code: 1, stderr: /Outro editor está aberto/ });
  assert.ok(f.requests.length >= 2, 'Allow native disconnect callbacks to arrive before giving up');
  assert.ok(f.requests.length <= 5, 'Do not hold the desktop process open for a different editor');
});

test('desktop shutdown checks promptly after the supervisor releases its PID', async t => {
  const f = await fixture(t);
  const commands = join(f.root, 'commands');await mkdir(commands);
  const pid = join(f.root, 'supervisor.pid');await writeFile(pid, 'synthetic');
  const elapsed = join(f.root, 'elapsed');
  await writeFile(join(commands, 'supervisorctl'), '#!/bin/sh\nexit 0\n', {mode:0o700});
  await writeFile(join(commands, 'sleep'), `#!/bin/sh
before=0
[ ! -f "$VIRTUAL_ELAPSED" ] || before=$(cat "$VIRTUAL_ELAPSED")
after=$(awk -v before="$before" -v step="$1" 'BEGIN { print before + step * 1000 }')
printf '%s' "$after" > "$VIRTUAL_ELAPSED"
if [ "$after" -ge 150 ]; then rm -f "$SUPERVISOR_PID"; fi
`, {mode:0o700});
  await desktop.stopDesktop({...f, execute:async(program,args,options)=>{
    if(args.includes('stop')){
      assert.equal(await readFile(pid).catch(e=>e.code), 'ENOENT');
      assert.ok(Number(await readFile(elapsed,'utf8')) <= 300, 'A parada não deve esperar um segundo inteiro depois da saída do supervisor');
      return {stdout:''};
    }
    const script=args.at(-1).replaceAll('/var/run/supervisord.pid',pid);
    return promisify(execFile)('/bin/sh',['-ec',script],{...options,env:{...process.env,PATH:commands+':'+process.env.PATH,VIRTUAL_ELAPSED:elapsed,SUPERVISOR_PID:pid}});
  }});
});

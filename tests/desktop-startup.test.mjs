import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

for (const explicitRuntime of [false, true]) test(`cold engine readiness protects bridge startup with ${explicitRuntime ? 'an explicit Node runtime' : 'Node from PATH'}`, async t => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-cold-start-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const commands = join(root, 'commands');
  await mkdir(commands);
  await mkdir(join(root, 'server'));
  await writeFile(join(root, 'server/paths.mjs'), await readFile(new URL('../server/paths.mjs', import.meta.url)));
  const source = await readFile(new URL('../onlyoffice.command', import.meta.url), 'utf8');
  await writeFile(join(root, 'onlyoffice.command'), source.replace(/export PATH=.*/, `export PATH="${commands}:/usr/bin:/bin"`), { mode: 0o700 });
  await writeFile(join(commands, 'curl'), '#!/bin/sh\necho true\n', { mode: 0o700 });
  await writeFile(join(commands, 'sleep'), '#!/bin/sh\nexit 0\n', { mode: 0o700 });
  await writeFile(join(commands, 'docker'), `#!/bin/sh
case "$*" in
  *"test -s"*) count=0; [ ! -f "$FIXTURE_ROOT/checks" ] || count=$(cat "$FIXTURE_ROOT/checks"); count=$((count + 1)); echo "$count" > "$FIXTURE_ROOT/checks"; [ "$count" -ge 3 ]; exit $?;;
esac
exit 0
`, { mode: 0o700 });
  await writeFile(join(commands, 'node'), `#!/bin/sh\nif [ \"$1\" = \"--input-type=module\" ]; then exec '${process.execPath}' \"$@\"; fi\nif [ -f "$FIXTURE_ROOT/checks" ]; then cat "$FIXTURE_ROOT/checks"; else echo 0; fi > "$FIXTURE_ROOT/bridge-started-at"\n`, { mode: 0o700 });
  let runtime;
  if (explicitRuntime) {
    const { rename } = await import('node:fs/promises');
    runtime = join(root, 'configured-node');
    await rename(join(commands, 'node'), runtime);
    await writeFile(join(commands, 'node'), '#!/bin/sh\nexit 72\n', { mode: 0o700 });
  }
  await promisify(execFile)('/bin/zsh', [join(root, 'onlyoffice.command'), 'start'], { env: { ...process.env, FIXTURE_ROOT: root, ONLYOFFICE_TEST_ROOT: root,
    ...(runtime ? { ONLYOFFICE_NODE: runtime } : {}) }, timeout: 10000 });
  assert.ok(Number(await readFile(join(root, 'bridge-started-at'), 'utf8')) >= 3);
});

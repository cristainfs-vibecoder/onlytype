import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('bin/onlyoffice-files');
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, readFile, writeFile, rm, stat, symlink, chmod, rename, truncate, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const execute = promisify(execFile);
const binary = resolve('bin/onlyoffice-files');

test('native helper diagnostics identify process/protocol failures without logging file contents or paths', async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-helper-failure-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'bin'));
  await mkdir(join(root, 'server'));
  await writeFile(join(root, 'server/paths.mjs'), await readFile(new URL('../server/paths.mjs', import.meta.url)));
  await writeFile(join(root, 'server/files.mjs'), await readFile(new URL('../server/files.mjs', import.meta.url)));
  const helper = join(root, 'bin/onlyoffice-files');
  const harness = `import {native} from './server/files.mjs'; try { await native('snapshot','/private/document.docx','/private/copy.docx'); } catch(e) { console.log(JSON.stringify({code:e.code,message:e.message})); }`;
  for (const [script, expected] of [
    [`process.stderr.write('/private/document.docx: confidential');process.exitCode=17`, { code: 17, stdoutBytes: 0 }],
    [`process.stdout.write('confidential /private/document.docx')`, { stdoutBytes: 35 }],
  ]) {
    await writeFile(helper, `#!/usr/bin/env node\n${script}\n`, { mode: 0o700 });
    const result = await execute(process.execPath, ['--input-type=module', '-e', harness], { cwd: root });
    assert.equal(JSON.parse(result.stdout).code, 'FILE_ERROR');
    const diagnostic = JSON.parse(result.stderr.slice(result.stderr.indexOf('{')).trim());
    assert.equal(diagnostic.operation, 'snapshot');
    for (const [key, value] of Object.entries(expected)) assert.equal(diagnostic[key], value);
    assert.doesNotMatch(result.stderr, /confidential|\/private\/document/);
  }
});

test('native font discovery accepts a large catalog in one helper invocation', async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-large-fonts-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'bin'));
  await mkdir(join(root, 'server'));
  await writeFile(join(root, 'server/paths.mjs'), await readFile(new URL('../server/paths.mjs', import.meta.url)));
  const modulePath = join(root, 'server/files.mjs');
  await writeFile(modulePath, await readFile(new URL('../server/files.mjs', import.meta.url)));
  await writeFile(join(root, 'bin/onlyoffice-files'), '#!/usr/bin/env node\nconst paths=Array.from({length:24000},(_,i)=>"/Library/Fonts/Diagnostic collection/Typeface "+i+" Regular.otf");process.stdout.write(JSON.stringify({paths}));\n', { mode: 0o700 });
  const { native: invoke } = await import(pathToFileURL(modulePath));
  const catalog = await invoke('font-catalog');
  assert.equal(catalog.paths.length, 24000);
  assert.equal(catalog.paths[23999], '/Library/Fonts/Diagnostic collection/Typeface 23999 Regular.otf');
});

test('Finder reveal rejects missing originals and malformed arguments without opening Finder', { skip }, async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-reveal-native-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  await assert.rejects(native('reveal', join(root, 'missing.docx')), { error: 'NOT_FOUND' });
  await assert.rejects(native('reveal'), { error: 'INVALID_ARGUMENTS' });
  await assert.rejects(native('reveal', 'relative.docx'), { error: 'INVALID_ARGUMENTS' });
  await assert.rejects(native('reveal', root), { error: 'INVALID_FILE' });
});
async function native(...args) {
  try {
    const { stdout } = await execute(binary, args, { timeout: 60000 });
    return JSON.parse(stdout);
  } catch (error) {
    if (error.stdout) throw Object.assign(new Error(JSON.parse(error.stdout).message), JSON.parse(error.stdout));
    throw error;
  }
}
async function fixture(context) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-files-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const original = join(root, 'Peça com acentuação.docx');
  const snapshot = join(root, 'snapshot.docx');
  const candidate = join(root, 'candidate.docx');
  await writeFile(original, 'original');
  await writeFile(candidate, 'alterado');
  return { root, original, snapshot, candidate };
}

test('the complete Mac font catalog is one coherent snapshot compatible with pagination', { skip }, async () => {
  const catalog = await native('font-catalog');
  const first = await native('fonts', '0', '10');
  assert.equal(catalog.paths.length, first.total);
  assert.deepEqual(catalog.paths.slice(0, 10), first.paths);
  assert.equal(catalog.revision, first.revision);
  assert.ok(catalog.paths.every(path => path.startsWith('/')));
  assert.equal(new Set(catalog.paths).size, catalog.paths.length);
});

test('the active Mac font catalog is paginated and contains installed Equity fonts', { skip }, async () => {
  const first = await native('fonts', '0', '10');
  assert.ok(first.total > 10);
  assert.equal(first.paths.length, 10);
  const next = await native('fonts', '10', '10');
  assert.equal(first.revision, next.revision);
  assert.equal(new Set([...first.paths, ...next.paths]).size, 20);
  const all = [];
  for (let offset = 0; offset < first.total; offset += 100) {
    const page = await native('fonts', String(offset), '100');
    assert.equal(page.revision, first.revision);
    all.push(...page.paths);
  }
  assert.ok(all.some(path => path.includes('Equity OT B Regular.otf')));
  assert.ok(all.every(path => path.startsWith('/')));
});

test('snapshot reads the chosen file without changing the original', { skip }, async context => {
  const files = await fixture(context);
  const metadata = await native('snapshot', files.original, files.snapshot);
  assert.equal(await readFile(files.snapshot, 'utf8'), 'original');
  assert.equal(await readFile(files.original, 'utf8'), 'original');
  assert.match(metadata.hash, /^[a-f0-9]{64}$/);
  assert.ok(metadata.identity);
});

test('replace writes the same original and preserves its file permissions', { skip }, async context => {
  const files = await fixture(context);
  await chmod(files.original, 0o640);
  const opened = await native('snapshot', files.original, files.snapshot);
  const saved = await native('replace', files.original, files.candidate, opened.hash, opened.identity);
  assert.equal(await readFile(files.original, 'utf8'), 'alterado');
  assert.notEqual(saved.hash, opened.hash);
  assert.equal((await stat(files.original)).mode & 0o777, 0o640);
});

test('external modification blocks overwrite and retains both documents', { skip }, async context => {
  const files = await fixture(context);
  const opened = await native('snapshot', files.original, files.snapshot);
  await writeFile(files.original, 'edição externa');
  await assert.rejects(native('replace', files.original, files.candidate, opened.hash, opened.identity), { error: 'CONFLICT' });
  assert.equal(await readFile(files.original, 'utf8'), 'edição externa');
  assert.equal(await readFile(files.candidate, 'utf8'), 'alterado');
});

test('a deleted original is never silently recreated', { skip }, async context => {
  const files = await fixture(context);
  const opened = await native('snapshot', files.original, files.snapshot);
  await rm(files.original);
  await assert.rejects(native('replace', files.original, files.candidate, opened.hash, opened.identity), { error: 'CONFLICT' });
  await assert.rejects(stat(files.original), { code: 'ENOENT' });
});

test('another file replacing the original is a conflict even with identical bytes', { skip }, async context => {
  const files = await fixture(context);
  const opened = await native('snapshot', files.original, files.snapshot);
  const other = join(files.root, 'other.docx');
  await writeFile(other, 'original');
  await rename(other, files.original);
  await assert.rejects(native('replace', files.original, files.candidate, opened.hash, opened.identity), { error: 'CONFLICT' });
});

test('a symlink substituted after opening cannot redirect a save', { skip }, async context => {
  const files = await fixture(context);
  const opened = await native('snapshot', files.original, files.snapshot);
  const other = join(files.root, 'other.docx');
  await writeFile(other, 'original');
  await rm(files.original);
  await symlink(other, files.original);
  await assert.rejects(native('replace', files.original, files.candidate, opened.hash, opened.identity), { error: 'CONFLICT' });
  assert.equal(await readFile(other, 'utf8'), 'original');
});

test('a read-only original is preserved and the candidate is retained', { skip }, async context => {
  const files = await fixture(context);
  const opened = await native('snapshot', files.original, files.snapshot);
  await chmod(files.original, 0o400);
  await assert.rejects(native('replace', files.original, files.candidate, opened.hash, opened.identity), { error: 'WRITE_FAILED' });
  assert.equal(await readFile(files.original, 'utf8'), 'original');
  assert.equal(await readFile(files.candidate, 'utf8'), 'alterado');
});

test('oversize files are rejected before being loaded into memory', { skip }, async context => {
  const files = await fixture(context);
  await truncate(files.original, 104857601);
  await assert.rejects(native('snapshot', files.original, files.snapshot), { error: 'TOO_LARGE' });
});

test('recovery copy creates a new file and refuses to replace an existing destination', { skip }, async context => {
  const files = await fixture(context);
  const copy = join(files.root, 'Recuperação.docx');
  await native('copy', copy, files.candidate);
  assert.equal(await readFile(copy, 'utf8'), 'alterado');
  await assert.rejects(native('copy', files.original, files.candidate), { error: 'EXISTS' });
  assert.equal(await readFile(files.original, 'utf8'), 'original');
});

test('an external edit during replacement preparation is detected before committing', { skip, timeout: 30000 }, async context => {
  const files = await fixture(context);
  await writeFile(files.candidate, Buffer.alloc(99 * 1024 * 1024, 65));
  let observed = false;
  for (let attempt = 0; attempt < 3 && !observed; attempt += 1) {
    await writeFile(files.original, 'original');
    const opened = await native('snapshot', files.original, files.snapshot);
    const temporaryRoot = join(tmpdir(), 'TemporaryItems');
    const existing = new Set(await readdir(temporaryRoot));
    const operation = execute(binary, ['replace', files.original, files.candidate, opened.hash, opened.identity]);
    const child = operation.child;
    let finished = false;
    const completion = operation.then(result => ({ result }), error => ({ error })).finally(() => { finished = true; });
    while (!finished && !observed) {
      const directories = (await readdir(temporaryRoot)).filter(name => name.startsWith('NSIRD_' + basename(binary) + '_') && !existing.has(name));
      let preparing;
      for (const directory of directories) {
        if (await stat(join(temporaryRoot, directory, 'document.tmp')).catch(() => null)) preparing = directory;
      }
      if (!preparing) continue;
      child.kill('SIGSTOP');
      try {
        const paused = await execute('/usr/sbin/lsof', ['-a', '-p', String(child.pid), '-Fn']).catch(() => ({ stdout: '' }));
        if (paused.stdout.includes(`/${preparing}/document.tmp`)) {
          await writeFile(files.original, 'Edição externa durante a preparação');
          observed = true;
        }
      } finally { child.kill('SIGCONT'); }
    }
    const { error } = await completion;
    if (observed) {
      assert.equal(JSON.parse(error?.stdout || '{}').error, 'CONFLICT');
      assert.equal(await readFile(files.original, 'utf8'), 'Edição externa durante a preparação');
    }
  }
  assert.equal(observed, true, 'A preparação precisa ser observada para exercitar a corrida real');
});

import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('bin/onlyoffice-files');
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { docx } from './helpers.mjs';
import { validateDocument } from '../server/files.mjs';
import { SessionStore } from '../server/sessions.mjs';

const execute = promisify(execFile);
async function fixture(context) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-document-integrity-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const original = await docx(root, 'original.docx', 'Original preservado · ação');
  const edited = await docx(root, 'edited.docx', 'Alteração válida');
  return { root, original, edited };
}
async function replacePart(root, file, part, bytes) {
  const directory = await mkdtemp(join(root, 'part-'));
  await mkdir(dirname(join(directory, part)), { recursive: true });
  await writeFile(join(directory, part), bytes);
  await execute('/usr/bin/zip', ['-q', file, part], { cwd: directory });
}

for (const [part, bytes] of [
  ['word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'],
  ['[Content_Types].xml', '<Types'],
]) {
  test(`a CRC-valid DOCX with malformed ${part} is rejected`, async context => {
    const files = await fixture(context);
    const invalid = join(files.root, 'invalid.docx');
    await copyFile(files.edited, invalid);
    await replacePart(files.root, invalid, part, bytes);
    await execute('/usr/bin/unzip', ['-tq', invalid]);
    await assert.rejects(validateDocument(invalid), { code: 'FORMAT' });
  });
}

test('a malformed XML save preserves the original and last recovery, and a valid retry still saves', { skip }, async context => {
  const files = await fixture(context);
  const store = new SessionStore({ root: join(files.root, 'sessions') });
  await store.init();
  const session = await store.open(files.original);
  const accept = async path => {
    await store.dirty(session.id);
    const ticket = await store.beginSave(session.id);
    return store.accept(session.id, session.key, {
      key: session.key, status: 6, filetype: 'docx', userdata: JSON.stringify(ticket),
    }, await readFile(path));
  };
  await accept(files.edited);
  const saved = await readFile(files.original);
  const recovery = await readFile(store.recoveryPath(session.id));
  const invalid = join(files.root, 'invalid-save.docx');
  await copyFile(files.edited, invalid);
  await replacePart(files.root, invalid, 'word/document.xml', '<broken');
  await assert.rejects(accept(invalid), { code: 'FORMAT' });
  assert.deepEqual(await readFile(files.original), saved);
  assert.deepEqual(await readFile(store.recoveryPath(session.id)), recovery);
  assert.equal(store.status(session.id).pending, true);
  const latest = await docx(files.root, 'latest.docx', 'Nova edição depois da falha');
  await accept(latest);
  assert.deepEqual(await readFile(files.original), await readFile(latest));
  assert.equal(store.status(session.id).pending, false);
});

test('well-formed UTF-16 main XML remains accepted without rewriting its bytes', { skip }, async context => {
  const files = await fixture(context);
  const xml = '<?xml version="1.0" encoding="UTF-16"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Ação 漢字</w:t></w:r></w:p></w:body></w:document>';
  await replacePart(files.root, files.edited, 'word/document.xml', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(xml, 'utf16le')]));
  const before = await readFile(files.edited);
  await validateDocument(files.edited);
  assert.deepEqual(await readFile(files.edited), before);
});

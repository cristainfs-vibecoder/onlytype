import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { open, rename, rm, readFile, mkdtemp } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, extname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const execute = promisify(execFile);
const helper = fileURLToPath(new URL('../bin/onlyoffice-files', import.meta.url));
const panelApp = fileURLToPath(new URL('../bin/ONLYOFFICE Files.app', import.meta.url));
export const formats = { docx: 'word', dotx: 'word', xlsx: 'cell', pptx: 'slide', pdf: 'pdf' };
export function failure(code, message, status = 400) {
  return Object.assign(new Error(message), { code, status });
}
export async function native(...args) {
  let temporary;
  let stdout;
  try {
    const interactive = ['choose', 'choose-copy', 'choose-new', 'choose-folder'].includes(args[0]);
    if (interactive) {
      temporary = await mkdtemp(join(tmpdir(), 'onlyoffice-panel-'));
      const output = join(temporary, 'result.json');
      const handle = await open(output, 'wx', 0o600);
      await handle.close();
      await execute('/usr/bin/open', ['-W', '-n', '--stdout', output, '--stderr', '/dev/null', '-a', panelApp, '--args', ...args], { timeout: 0, maxBuffer: 65536 });
      stdout = await readFile(output, 'utf8');
    } else {
      ({ stdout } = await execute(helper, args, { timeout: 120000, maxBuffer: args[0] === 'font-catalog' ? 33554432 : 65536 }));
    }
  } catch (error) {
    if (!error.stdout) throw failure('FILE_ERROR', 'Não foi possível acessar o arquivo pelo macOS.');
    stdout = error.stdout;
  } finally {
    if (temporary) await rm(temporary, { recursive: true, force: true });
  }
  let result;
  try { result = JSON.parse(stdout); }
  catch { throw failure('FILE_ERROR', 'Não foi possível acessar o arquivo pelo macOS.'); }
  if (result.error) throw failure(result.error, result.message, result.error === 'CONFLICT' ? 409 : 400);
  return result;
}
export async function atomicWrite(path, bytes) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  let handle;
  try {
    handle = await open(temporary, 'wx', 0o600);
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    handle = null;
    await rename(temporary, path);
    const directory = await open(dirname(path), 'r');
    try { await directory.sync(); } finally { await directory.close(); }
  } finally {
    await handle?.close();
    await rm(temporary, { force: true });
  }
}
export async function validateDocument(path, extension = extname(path).slice(1).toLowerCase()) {
  if (!formats[extension]) throw failure('FORMAT', 'Use DOCX, DOTX, XLSX, PPTX ou PDF para editar o original sem conversão de formato.');
  if (extension === 'pdf') {
    const handle = await open(path, 'r');
    try {
      const header = Buffer.alloc(5);
      await handle.read(header, 0, 5, 0);
      if (header.toString() !== '%PDF-') throw failure('FORMAT', 'O resultado recebido não é um PDF válido.');
    } finally { await handle.close(); }
    return;
  }
  try {
    await execute('/usr/bin/unzip', ['-tq', resolve(path)], { timeout: 15000, maxBuffer: 65536 });
    const part = { docx: 'word/document.xml', dotx: 'word/document.xml', xlsx: 'xl/workbook.xml', pptx: 'ppt/presentation.xml' }[extension];
    const { stdout } = await execute('/usr/bin/unzip', ['-Z1', resolve(path)], { timeout: 15000, maxBuffer: 1048576 });
    const entries = stdout.split('\n');
    if (!entries.includes('[Content_Types].xml') || !entries.includes(part)) throw new Error('missing parts');
    if (extension === 'dotx') {
      const { stdout: types } = await execute('/usr/bin/unzip', ['-p', resolve(path), '\\[Content_Types\\].xml'], { timeout: 15000, maxBuffer: 1048576 });
      const main = types.match(/<Override\b(?=[^>]*\bPartName=["']\/word\/document\.xml["'])[^>]*>/)?.[0];
      if (!main || !/\bContentType=["']application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.template\.main\+xml["']/.test(main)) throw new Error('not a DOTX template');
    }
  } catch {
    throw failure('FORMAT', 'O resultado recebido não é um arquivo Office íntegro do formato original. O original foi preservado.');
  }
}
export async function readJSON(path) { return JSON.parse(await readFile(path, 'utf8')); }

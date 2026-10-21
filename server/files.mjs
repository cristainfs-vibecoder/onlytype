import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { open, rename, rm, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const execute = promisify(execFile);
const helper = fileURLToPath(new URL('../bin/onlyoffice-files', import.meta.url));
export const formats = { docx: 'word', xlsx: 'cell', pptx: 'slide', pdf: 'pdf' };
export function failure(code, message, status = 400) {
  return Object.assign(new Error(message), { code, status });
}
export async function native(...args) {
  try {
    const { stdout } = await execute(helper, args, { timeout: 120000, maxBuffer: 65536 });
    return JSON.parse(stdout);
  } catch (error) {
    if (error.stdout) {
      const detail = JSON.parse(error.stdout);
      throw failure(detail.error, detail.message, detail.error === 'CONFLICT' ? 409 : 400);
    }
    throw failure('FILE_ERROR', 'Não foi possível acessar o arquivo pelo macOS.');
  }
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
  if (!formats[extension]) throw failure('FORMAT', 'Use DOCX, XLSX, PPTX ou PDF para editar o original sem conversão de formato.');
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
    const part = { docx: 'word/document.xml', xlsx: 'xl/workbook.xml', pptx: 'ppt/presentation.xml' }[extension];
    const { stdout } = await execute('/usr/bin/unzip', ['-Z1', resolve(path)], { timeout: 15000, maxBuffer: 1048576 });
    const entries = stdout.split('\n');
    if (!entries.includes('[Content_Types].xml') || !entries.includes(part)) throw new Error('missing parts');
  } catch {
    throw failure('FORMAT', 'O resultado recebido não é um arquivo Office íntegro do formato original. O original foi preservado.');
  }
}
export async function readJSON(path) { return JSON.parse(await readFile(path, 'utf8')); }

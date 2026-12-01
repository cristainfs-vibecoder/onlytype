import { layout } from './paths.mjs';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { open, rename, rm, readFile, mkdtemp } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, extname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const execute = promisify(execFile);
const helper = join(layout.helpersRoot, 'onlyoffice-files');
const panelApp = join(layout.helpersRoot, 'ONLYOFFICE Files.app');
export const formats = { docx: 'word', dotx: 'word', xlsx: 'cell', pptx: 'slide', pdf: 'pdf' };
export function failure(code, message, status = 400) {
  return Object.assign(new Error(message), { code, status });
}
export async function native(...args) { return nativeWithHelper(helper, args); }
export async function nativeWithHelper(helperPath, args) {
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
      ({ stdout } = await execute(helperPath, args, { timeout: 120000, maxBuffer: args[0] === 'font-catalog' ? 33554432 : 65536 }));
    }
  } catch (error) {
    console.error('Falha no helper nativo:', JSON.stringify({ operation: args[0], code: error.code, signal: error.signal,
      killed: Boolean(error.killed), stdoutBytes: Buffer.byteLength(error.stdout || ''), stderrBytes: Buffer.byteLength(error.stderr || '') }));
    if (!error.stdout) throw failure('FILE_ERROR', 'Não foi possível acessar o arquivo pelo macOS.');
    stdout = error.stdout;
  } finally {
    if (temporary) await rm(temporary, { recursive: true, force: true });
  }
  let result;
  try { result = JSON.parse(stdout); }
  catch {
    console.error('Resposta inválida do helper nativo:', JSON.stringify({ operation: args[0], stdoutBytes: Buffer.byteLength(stdout || '') }));
    throw failure('FILE_ERROR', 'Não foi possível acessar o arquivo pelo macOS.');
  }
  if (result.error) throw failure(result.error, result.message, result.error === 'CONFLICT' ? 409 : 400);
  return result;
}
export async function atomicWrite(path, bytes, beforeRename, { mode = 0o600 } = {}) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  let handle;
  try {
    handle = await open(temporary, 'wx', mode);
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    handle = null;
    await beforeRename?.();
    await rename(temporary, path);
    const directory = await open(dirname(path), 'r');
    try { await directory.sync(); } finally { await directory.close(); }
  } finally {
    await handle?.close();
    await rm(temporary, { force: true });
  }
}
async function validateXMLPart(path, part) {
  // Stream the part through the system parser without buffering the inflated XML.
  // Keep parser limits and disable network access; never expand external entities.
  const extraction = spawn('/usr/bin/unzip', ['-p', resolve(path), part], {
    stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000, killSignal: 'SIGKILL',
  });
  const parsing = spawn('/usr/bin/xmllint', ['--stream', '--nonet', '--noout', '-'], {
    stdio: ['pipe', 'ignore', 'ignore'], timeout: 15000, killSignal: 'SIGKILL',
  });
  const completed = child => new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(new Error('XML inválido.')));
  });
  const jobs = [completed(extraction), completed(parsing), pipeline(extraction.stdout, parsing.stdin)];
  try { await Promise.all(jobs); }
  catch (error) {
    extraction.kill('SIGKILL');
    parsing.kill('SIGKILL');
    await Promise.allSettled(jobs);
    throw error;
  }
}
export async function validateDocument(path, extension = extname(path).slice(1).toLowerCase(), { opening = false } = {}) {
  if (!formats[extension]) throw failure('FORMAT', 'Use DOCX, DOTX, XLSX, PPTX ou PDF para editar o original sem conversão de formato.');
  if (extension === 'pdf') {
    const invalid = () => failure('FORMAT', 'O resultado recebido não é um PDF válido.');
    const handle = await open(path, 'r');
    try {
      const header = Buffer.alloc(5);
      await handle.read(header, 0, 5, 0);
      if (header.toString() !== '%PDF-') throw invalid();
      // Leave compatibility with existing PDFs to the editor when opening.
      // The macOS parser also opens some truncated PDFs, so check the footer before writing.
      if (opening) return;
      const { size } = await handle.stat();
      const length = Math.min(size, 4096);
      const tail = Buffer.alloc(length);
      const { bytesRead } = await handle.read(tail, 0, length, size - length);
      const footer = /(?:^|[\r\n])startxref[\x00\t\n\f\r ]+(\d+)[\x00\t\n\f\r ]+%%EOF[\x00\t\n\f\r ]*$/.exec(tail.toString('latin1', 0, bytesRead));
      if (!footer) throw invalid();
      const offset = Number(footer[1]);
      if (!Number.isSafeInteger(offset) || offset < header.length || offset >= size - length + footer.index) throw invalid();
      const target = Buffer.alloc(Math.min(size - offset, 65536));
      const reference = await handle.read(target, 0, target.length, offset);
      const xref = target.toString('latin1', 0, reference.bytesRead);
      if (xref.startsWith('xref')) {
        if (!/^xref[\r\n]+\d+[\t ]+\d+[\r\n]+\d{10} \d{5} [nf]/.test(xref)) throw invalid();
      } else {
        const dictionary = /^\d+[\x00\t\n\f\r ]+\d+[\x00\t\n\f\r ]+obj[\x00\t\n\f\r ]*<<(.*?)>>[\x00\t\n\f\r ]*stream\b/s.exec(xref)?.[1];
        const names = dictionary?.replace(/\/[^\x00\t\n\f\r ()<>\[\]{}/%]+/g, name =>
          name.replace(/#([\da-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16))));
        if (!names || !/\/Type[\x00\t\n\f\r ]*\/XRef(?=$|[\x00\t\n\f\r ()<>\[\]{}/%])/.test(names)) throw invalid();
      }
    } finally { await handle.close(); }
    await native('validate-pdf', path);
    return;
  }
  try {
    await execute('/usr/bin/unzip', ['-tq', resolve(path)], { timeout: 15000, maxBuffer: 65536 });
    const part = { docx: 'word/document.xml', dotx: 'word/document.xml', xlsx: 'xl/workbook.xml', pptx: 'ppt/presentation.xml' }[extension];
    const { stdout } = await execute('/usr/bin/unzip', ['-Z1', resolve(path)], { timeout: 15000, maxBuffer: 1048576 });
    const entries = stdout.split('\n');
    if (!entries.includes('[Content_Types].xml') || !entries.includes(part)) throw new Error('missing parts');
    await validateXMLPart(path, '\\[Content_Types\\].xml');
    await validateXMLPart(path, part);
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

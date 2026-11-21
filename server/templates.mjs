import { layout } from './paths.mjs';
import { readdir, mkdir, mkdtemp, readFile, writeFile, copyFile, rm, realpath, stat, lstat } from 'node:fs/promises';
import { join, basename, dirname, extname, isAbsolute } from 'node:path';
import { homedir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';
import { atomicWrite, native, validateDocument, failure } from './files.mjs';

const execute = promisify(execFile);
const templateType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml';
const documentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const defaultFolder = join(homedir(), 'Library/Mobile Documents/com~apple~CloudDocs/Documents/Pessoal/Modelos');
const hash = value => createHash('sha256').update(value).digest('hex');
function validPreview(bytes) {
  if (bytes.length < 45 || bytes.length > 2097152 || !bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return false;
  let offset = 8;
  let hasImage = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const end = offset + length + 12;
    if (end > bytes.length || crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) return false;
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    if (offset === 8) {
      if (type !== 'IHDR' || length !== 13 || bytes.readUInt32BE(16) < 1 || bytes.readUInt32BE(16) > 1024 || bytes.readUInt32BE(20) < 1 || bytes.readUInt32BE(20) > 1024) return false;
    } else if (type === 'IHDR') return false;
    if (type === 'IDAT') hasImage = true;
    if (type === 'IEND') return length === 0 && end === bytes.length && hasImage;
    offset = end;
  }
  return false;
}

export class Templates {
  constructor({ root, folder = layout.packaged ? null : defaultFolder, checkDestination = async () => {}, renderPreview }) {
    this.root = root;
    this.folder = folder;
    this.checkDestination = checkDestination;
    this.renderPreview = renderPreview;
    this.previewing = new Map();
    this.previewQueue = Promise.resolve();
    this.settingsQueue = Promise.resolve();
  }
  async settings() {
    const settings = await readFile(join(this.root, 'settings.json'), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return { workFolder: null }; throw error; });
    if (!settings.templateFolder) {
      const legacy = await readFile(join(this.root, 'legacy-default.json'), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
      if (legacy?.folder) settings.templateFolder = legacy.folder;
    }
    return settings;
  }
  updateSettings(patch) {
    const operation = this.settingsQueue.then(async () => {
      await mkdir(this.root, { recursive: true, mode: 0o700 });
      await atomicWrite(join(this.root, 'settings.json'), JSON.stringify({ ...(await this.settings()), ...patch }));
    });
    this.settingsQueue = operation.catch(() => {});
    return operation;
  }
  async list(directory = '') {
    if (typeof directory !== 'string' || isAbsolute(directory) || directory.includes('\0') || directory && directory.split('/').some(part => !part || part.startsWith('.') || part.startsWith('~$'))) {
      throw failure('PATH', 'Escolha uma subpasta da pasta de modelos.');
    }
    const settings = await this.settings();
    const configured = settings.templateFolder || this.folder;
    if (!configured) return { ...settings, folder: null, directory: '', templates: [], folders: [] };
    const folder = await realpath(configured);
    if (!(await lstat(configured)).isDirectory() || settings.templateFolder && folder.normalize('NFC') !== configured.normalize('NFC')) {
      throw failure('PATH', 'A pasta de modelos mudou. Escolha a pasta novamente.');
    }
    let current = folder;
    for (const part of directory ? directory.split('/') : []) {
      current = join(current, part);
      if (!(await lstat(current)).isDirectory() || (await realpath(current)).normalize('NFC') !== current.normalize('NFC')) {
        throw failure('PATH', 'Atalhos de pasta não são permitidos no catálogo.');
      }
    }
    const entries = (await readdir(current, { withFileTypes: true })).filter(entry => !entry.name.startsWith('.') && !entry.name.startsWith('~$'));
    const templates = entries.filter(entry => entry.isFile() && extname(entry.name).toLowerCase() === '.dotx')
      .map(entry => ({ id: join(directory, entry.name), name: basename(entry.name, extname(entry.name)) }))
      .sort((first, second) => first.name.localeCompare(second.name, 'pt-BR'));
    const folders = entries.filter(entry => entry.isDirectory())
      .map(entry => ({ id: join(directory, entry.name), name: entry.name }))
      .sort((first, second) => first.name.localeCompare(second.name, 'pt-BR'));
    return { ...settings, folder, directory, templates, folders };
  }
  async matrix(id) {
    if (typeof id !== 'string' || !id || id.includes('\0') || isAbsolute(id)) throw failure('TEMPLATE', 'Modelo não encontrado.', 404);
    const catalog = await this.list(dirname(id) === '.' ? '' : dirname(id));
    const template = catalog.templates.find(item => item.id === id);
    if (!template) throw failure('TEMPLATE', 'Modelo não encontrado. Atualize a lista.', 404);
    return { catalog, template, path: join(catalog.folder, id) };
  }
  async setTemplateFolder(path) {
    if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0')) throw failure('PATH', 'Informe uma pasta absoluta.');
    const canonical = await realpath(path);
    if (!(await stat(canonical)).isDirectory()) throw failure('PATH', 'Escolha uma pasta de modelos.');
    await this.updateSettings({ templateFolder: canonical });
    return { templateFolder: canonical };
  }
  async setWorkFolder(path) {
    if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0')) throw failure('PATH', 'Informe uma pasta absoluta.');
    const canonical = await realpath(path);
    if (!(await stat(canonical)).isDirectory()) throw failure('PATH', 'Escolha uma pasta de trabalho.');
    await this.updateSettings({ workFolder: canonical });
    return { workFolder: canonical };
  }
  preview(id, version = '') {
    const previous = this.previewing.get(id);
    if (previous) return previous.then(() => this.preview(id, version));
    const operation = this.buildPreview(id, version).finally(() => this.previewing.delete(id));
    this.previewing.set(id, operation);
    return operation;
  }
  async buildPreview(id, version) {
    const matrix = await this.matrix(id);
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const temporary = await mkdtemp(join(this.root, 'preview-'));
    try {
      const source = join(temporary, 'matrix.dotx');
      const snapshot = await native('snapshot', matrix.path, source);
      if ((await realpath(snapshot.path)).normalize('NFC') !== matrix.path.normalize('NFC')) {
        throw failure('TEMPLATE', 'O modelo foi substituído por um atalho. Atualize a lista.');
      }
      await validateDocument(source, 'docx');
      const directory = join(this.root, 'previews');
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const image = join(directory, `${hash(matrix.path)}.png`);
      const manifest = join(directory, `${hash(matrix.path)}.json`);
      const revision = `${snapshot.hash}:${version}:1`;
      try {
        const metadata = JSON.parse(await readFile(manifest, 'utf8'));
        if (metadata.revision === revision) {
          const cached = await readFile(image);
          if (validPreview(cached) && hash(cached) === metadata.hash) return cached;
        }
      } catch {}
      if (!this.renderPreview) throw failure('PREVIEW', 'O gerador de prévias não está disponível.', 503);
      const conversion = this.previewQueue.then(async () => {
        const bytes = await this.renderPreview(source);
        if (!validPreview(bytes)) throw failure('PREVIEW', 'O motor não retornou uma miniatura PNG válida.', 503);
        await atomicWrite(image, bytes);
        await atomicWrite(manifest, JSON.stringify({ revision, hash: hash(bytes) }));
        return bytes;
      });
      this.previewQueue = conversion.then(() => {}, () => {});
      return await conversion;
    } finally { await rm(temporary, { recursive: true, force: true }); }
  }
  async create({ id, path }) {
    let temporary;
    try {
      const matrix = await this.matrix(id);
      const { catalog, template } = matrix;
      if (path === undefined) {
        path = (await native('choose-new', `${template.name}.docx`, catalog.workFolder || '')).path;
        if (!path) return { cancelled: true };
      }
      if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0') || extname(path).toLowerCase() !== '.docx') {
        throw failure('PATH', 'Escolha um novo arquivo DOCX para o documento.');
      }
      await this.checkDestination(path);
      await mkdir(this.root, { recursive: true, mode: 0o700 });
      temporary = await mkdtemp(join(this.root, 'create-'));
      const source = join(temporary, 'matrix.dotx');
      const snapshot = await native('snapshot', matrix.path, source);
      if ((await realpath(snapshot.path)).normalize('NFC') !== matrix.path.normalize('NFC')) throw failure('TEMPLATE', 'O modelo foi substituído por um atalho. Atualize a lista.');
      await validateDocument(source, 'docx');
      const { stdout: entries } = await execute('/usr/bin/unzip', ['-Z1', source], { maxBuffer: 65536 });
      if (entries.split('\n').filter(entry => entry === '[Content_Types].xml').length !== 1 || /_xmlsignatures\/|vbaProject/i.test(entries)) {
        throw failure('TEMPLATE', 'Use um DOTX sem macros ou assinatura digital. A matriz foi preservada.');
      }
      const { stdout: manifest } = await execute('/usr/bin/unzip', ['-p', source, '\\[Content_Types\\].xml'], { maxBuffer: 65536 });
      const main = manifest.match(/<Override\b[^>]*\bPartName=["']\/word\/document\.xml["'][^>]*>/g);
      if (main?.length !== 1 || !main[0].includes(`ContentType="${templateType}"`) && !main[0].includes(`ContentType='${templateType}'`)) {
        throw failure('TEMPLATE', 'O arquivo não é uma matriz DOTX válida.');
      }
      await writeFile(join(temporary, '[Content_Types].xml'), manifest.replace(main[0], main[0].replace(templateType, documentType)), { mode: 0o600 });
      const document = join(temporary, 'document.docx');
      await copyFile(source, document);
      await execute('/usr/bin/zip', ['-q', document, '[Content_Types].xml'], { cwd: temporary, timeout: 15000, maxBuffer: 65536 });
      await validateDocument(document);
      return await native('copy', path, document);
    } finally {
      if (temporary) await rm(temporary, { recursive: true, force: true });
    }
  }
}

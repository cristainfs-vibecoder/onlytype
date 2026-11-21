import { mkdir, readdir, lstat, readFile, writeFile, copyFile, link, rm, realpath, chmod } from 'node:fs/promises';
import { join, resolve, dirname, isAbsolute } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { sha256 } from './release-manifest.mjs';
import { atomicWrite } from '../server/files.mjs';

const run = promisify(execFile);
export async function assertIdle(sourceDataRoot, { execute = run, bridgePort = 4319 } = {}) {
  try {
    const { stdout } = await execute('/usr/sbin/lsof', ['-t', `-iTCP:${bridgePort}`, '-sTCP:LISTEN'], { timeout: 10000, maxBuffer: 65536 });
    if (String(stdout).trim()) throw Error('Active bridge; close the application safely first.');
  } catch (error) { if (error.code !== 1) throw error; }
  for (const entry of await readdir(join(sourceDataRoot, 'sessions'), { withFileTypes: true }).catch(e => { if (e.code === 'ENOENT') return []; throw e; })) {
    if (!entry.isDirectory()) continue;
    const state = JSON.parse(await readFile(join(sourceDataRoot, 'sessions', entry.name, 'session.json'), 'utf8'));
    if (typeof state.closed !== 'boolean' || !Number.isFinite(state.version) || !state.closed || state.activeEditors || state.inflight || state.pendingCandidate || state.stage && (!Number.isFinite(state.stage.version) || state.stage.version > (state.recovered || 0)) || state.version > Math.max(state.committed || 0, state.recovered || 0)) throw Error('Active or pending session; migration refused.');
  }
}
async function inventory(sourceRoot) {
  const entries = [];
  async function walk(directory, prefix = '') {
    for (const item of await readdir(directory, { withFileTypes: true }).catch(e => { if (e.code === 'ENOENT') return []; throw e; })) {
      if (/\.lock$/.test(item.name)) continue;
      const path = prefix + item.name, absolute = join(directory, item.name);
      if (item.isSymbolicLink()) throw Error('Linked migration data refused.');
      if (item.isDirectory()) await walk(absolute, path + '/');
      else if (item.isFile()) entries.push({ path, source: 'data/' + path, sha256: await sha256(absolute) });
      else throw Error('Unsupported migration entry.');
    }
  }
  await walk(join(sourceRoot, 'data'));
  const env = await lstat(join(sourceRoot, '.env')).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
  if (env) {
    if (!env.isFile() || env.isSymbolicLink()) throw Error('Invalid source credentials.');
    entries.push({ path: '.env', source: '.env', sha256: await sha256(join(sourceRoot, '.env')) });
  }
  return entries.sort((a, b) => a.path.localeCompare(b.path, 'en'));
}
export async function migrateInstallation({ sourceRoot, targetDataRoot, execute = run, bridgePort = 4319, afterCopy = async () => {}, legacyTemplateFolder }) {
  sourceRoot = resolve(sourceRoot); targetDataRoot = resolve(targetDataRoot);
  if (targetDataRoot === sourceRoot || targetDataRoot.startsWith(sourceRoot + '/') || sourceRoot.startsWith(targetDataRoot + '/')) throw Error('Migration roots overlap.');
  await assertIdle(join(sourceRoot, 'data'), { execute, bridgePort });
  const entries = await inventory(sourceRoot);
  await mkdir(targetDataRoot, { recursive: true, mode: 0o700 });
  if (!(await lstat(targetDataRoot)).isDirectory()) throw Error('Invalid migration target.');
  const lock = join(targetDataRoot, '.migration.lock');
  await execute('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock], { timeout: 10000 }).catch(e => { if (e.code === 1) throw Error('Migration already active.'); throw e; });
  const journalPath = join(targetDataRoot, '.migration-journal.json');
  try {
    let journal = await readFile(journalPath, 'utf8').then(JSON.parse).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
    const resumed = Boolean(journal);
    if (journal && JSON.stringify(journal.entries) !== JSON.stringify(entries)) throw Error('Migration source changed; preserve both states.');
    // Refuse conflicts before writing any credential or data file.
    for (const entry of entries) {
      const path = join(targetDataRoot, entry.path);
      const current = await lstat(path).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
      if (current && (!current.isFile() || current.isSymbolicLink() || await sha256(path) !== entry.sha256)) throw Error('Migration destination conflict.');
    }
    if (!journal) {
      journal = { version: 1, status: 'copying', entries };
      await atomicWrite(journalPath, JSON.stringify(journal));
    }
    for (const entry of entries) {
      const destination = join(targetDataRoot, entry.path);
      const temporary = destination + '.' + randomUUID() + '.tmp';
      const parents = entry.path.split('/').slice(0, -1);
      let parent = targetDataRoot;
      for (const part of parents) {
        parent = join(parent, part); await mkdir(parent, { mode: 0o700 }).catch(e => { if (e.code !== 'EEXIST') throw e; });
        if (!(await lstat(parent)).isDirectory()) throw Error('Linked migration parent refused.');
      }
      if (!await lstat(destination).catch(e => { if (e.code === 'ENOENT') return null; throw e; })) {
        try {
          await copyFile(join(sourceRoot, entry.source), temporary);
          await chmod(temporary, 0o600);
          if (await sha256(temporary) !== entry.sha256) throw Error('Migration source changed.');
          // link publishes without replacing a file that appeared concurrently.
          await link(temporary, destination);
        } finally { await rm(temporary, { force: true }); }
        await afterCopy();
      }
      if (await sha256(destination) !== entry.sha256) throw Error('Migration verification failed.');
    }
    if (JSON.stringify(await inventory(sourceRoot)) !== JSON.stringify(entries)) throw Error('Migration source changed.');
    await assertIdle(join(sourceRoot, 'data'), { execute, bridgePort });
    if (legacyTemplateFolder) {
      if (!isAbsolute(legacyTemplateFolder)) throw Error('Invalid legacy template folder.');
      const directory = join(targetDataRoot, 'templates');
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const settings = await readFile(join(directory, 'settings.json'), 'utf8').then(JSON.parse).catch(e => { if (e.code === 'ENOENT') return {}; throw e; });
      if (!settings.templateFolder) {
        const path = join(directory, 'legacy-default.json');
        const value = JSON.stringify({ folder: legacyTemplateFolder });
        const current = await readFile(path, 'utf8').catch(e => { if (e.code === 'ENOENT') return null; throw e; });
        if (current !== null && current !== value) throw Error('Template migration conflict.');
        if (current === null) await writeFile(path, value, { mode: 0o600, flag: 'wx' });
      }
    }
    const already = journal.status === 'complete';
    await atomicWrite(journalPath, JSON.stringify({ ...journal, status: 'complete' }));
    return { status: already ? 'already-migrated' : resumed ? 'resumed' : 'ready', journalPath };
  } finally { await rm(lock, { force: true }); }
}

// Deliberately edits only an existing, matching Codex entry. No new permission or server is created.
export async function updateMcpEntry({ configurationPath, sourceRoot, codeRoot, dataRoot, serverName = 'onlyoffice', write = atomicWrite }) {
  if (!/^[a-zA-Z0-9_-]+$/.test(serverName)) throw Error('Invalid MCP entry name.');
  const initial = await lstat(configurationPath).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
  if (!initial) return { updated: false };
  if (initial.isSymbolicLink() || !initial.isFile()) throw Error('Linked MCP configuration refused.');
  const original = await readFile(configurationPath, 'utf8').catch(e => { if (e.code === 'ENOENT') return null; throw e; });
  if (original === null) return { updated: false };
  const lines = original.split('\n');
  const start = lines.findIndex(line => line.trim() === `[mcp_servers.${serverName}]`);
  if (start < 0) return { updated: false };
  let end = start + 1;
  while (end < lines.length && (!/^\s*\[/.test(lines[end]) || lines[end].trim() === `[mcp_servers.${serverName}.env]`)) end++;
  const argsIndex = lines.findIndex((line, i) => i > start && i < end && /^\s*args\s*=/.test(line));
  if (argsIndex < 0) throw Error('MCP entry has no recognized argument array.');
  let args;
  try { args = JSON.parse(lines[argsIndex].replace(/^\s*args\s*=\s*/, '')); }
  catch { throw Error('MCP arguments require a manual migration; configuration preserved.'); }
  const target = join(codeRoot, 'tools/onlyoffice-mcp/server.mjs');
  const alreadyMigrated = args.length === 1 && args[0] === target;
  if (args.length !== 1 || typeof args[0] !== 'string' || !args[0].endsWith('/tools/onlyoffice-mcp/server.mjs')) throw Error('Foreign MCP arguments; no change.');
  const oldRoot = resolve(dirname(args[0]), '../..');
  if (!alreadyMigrated && oldRoot !== resolve(sourceRoot) && await realpath(oldRoot).catch(() => '') !== await realpath(sourceRoot)) throw Error('Foreign MCP installation; no change.');
  const envIndex = lines.findIndex((line, i) => i > start && i < end && line.trim() === `[mcp_servers.${serverName}.env]`);
  if (envIndex < 0) throw Error('MCP environment needs manual migration; configuration preserved.');
  const dataIndex = lines.findIndex((line, i) => i > envIndex && i < end && /^\s*ONLYOFFICE_DATA\s*=/.test(line));
  if (dataIndex < 0) throw Error('MCP data location unrecognized; configuration preserved.');
  lines[argsIndex] = 'args = ' + JSON.stringify([target]);
  lines[dataIndex] = 'ONLYOFFICE_DATA = ' + JSON.stringify(dataRoot);
  const urlIndex = lines.findIndex((line, i) => i > envIndex && i < end && /^\s*ONLYOFFICE_URL\s*=/.test(line));
  if (urlIndex >= 0) lines[urlIndex] = lines[urlIndex].replace(/(^\s*ONLYOFFICE_URL\s*=\s*["']http:\/\/)127\.0\.0\.1(?=[:/"'])/, '$1localhost');
  const updated = lines.join('\n');
  if (updated === original) return { updated: false };
  const backupPath = configurationPath + '.onlyoffice-' + randomUUID() + '.backup';
  await writeFile(backupPath, original, { flag: 'wx', mode: 0o600 });
  await write(configurationPath, updated, async () => {
    const current = await lstat(configurationPath);
    if (current.isSymbolicLink() || !current.isFile()) throw Error('Linked MCP configuration refused.');
    if (['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs'].some(key => current[key] !== initial[key]) || await readFile(configurationPath, 'utf8') !== original) {
      throw Error('MCP configuration changed concurrently; no overwrite.');
    }
  });
  return { updated: true, backupPath };
}

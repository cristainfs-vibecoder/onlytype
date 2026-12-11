import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, mkdir, open, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { sdkPatches, isDesktopPatch } from '../extensions/font-features/sdk-patches.mjs';
import { patchDocumentHolder } from '../extensions/wheel-zoom/patch.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = promisify(execFile);
const repo = 'https://github.com/ONLYOFFICE/';
const git = (cwd, ...args) => run('git', ['-C', cwd, ...args], { maxBuffer: 100 * 1024 });
const dmgUrl = tag => `${repo}DesktopEditors/releases/download/${tag}/ONLYOFFICE-arm.dmg`;
const rebuildPaths = new Set(['Contents/Resources/editors/sdkjs/word/sdk-all.js',
  'Contents/Resources/editors/sdkjs/word/sdk-all-min.js', 'Contents/Info.plist']);

export function parseTag(tag) {
  const match = /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/.exec(tag);
  if (!match) throw Error('Invalid release version: ' + tag);
  return match[1];
}
export function compareVersions(a, b) {
  const left = parseTag(a).split('.').map(BigInt), right = parseTag(b).split('.').map(BigInt);
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  return 0;
}
export function extractSdkHeader(source) {
  const start = source.indexOf('Version:');
  const header = start < 0 ? '' : source.slice(start, source.indexOf(')', start) + 1);
  const match = /^Version:\s*(\d+\.\d+\.\d+)\s*\(build:\s*(\d+)\)$/.exec(header);
  if (!match) throw Error('Missing or invalid SDK Version header');
  const [, version, build] = match;
  return { header, version: parseTag(version), build, tag: `v${version}.${build}` };
}
export function featureSummary(checks) {
  if (checks.some(check => ['fails', 'changed', 'missing'].includes(check.status))) return 'needs work';
  return checks.length && checks.every(check => ['applies', 'unchanged'].includes(check.status)) ? 'fits' : 'unknown';
}
export function selectCoreTag(tags, version, sdkTag) {
  return sdkTag.startsWith(`v${version}.`) && tags.includes(sdkTag) ? sdkTag : null;
}
export function cloneDirectory(work, name, tag) {
  return join(work, `${name}-${tag}`);
}
export function originalCheck(path, expected, actual) {
  return { path, expected, actual, status: actual === null ? 'missing' : actual === expected ? 'unchanged' : rebuildPaths.has(path) ? 'rebuild' : 'changed' };
}
export function featureChecks(name, patches, originals) {
  return [...patches.filter(item => item.path.startsWith(name + '/')),
    ...originals.filter(item => originalFeatures(item.path).includes(name))];
}
export function patchFailure(path, error, results) {
  const earlier = results.find(item => item.status === 'fails');
  const detail = (error.stderr || error.message).trim().split('\n').slice(0, 5).join('\n');
  return { path, status: 'fails', detail: detail + (earlier ? `\nmay follow earlier failure: ${earlier.path}` : '') };
}

async function sha256(path) {
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(path)) hash.update(bytes);
  return hash.digest('hex');
}
async function exists(path) {
  try { await stat(path); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}
async function check(manifest, json) {
  const headers = { Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const response = await fetch('https://api.github.com/repos/ONLYOFFICE/DesktopEditors/releases/latest', { headers });
  if (!response.ok) throw Error(`GitHub latest release failed (${response.status} ${response.statusText})`);
  const release = await response.json();
  const latest = parseTag(release.tag_name);
  if (!release.html_url) throw Error('GitHub release has no URL');
  const result = {
    current: manifest.version, latest, newer: compareVersions(latest, manifest.version) > 0,
    releaseUrl: release.html_url,
    dmgUrl: release.assets?.find(asset => asset.name === 'ONLYOFFICE-arm.dmg')?.browser_download_url ?? dmgUrl(release.tag_name),
  };
  console.log(json ? JSON.stringify(result) : `ONLYOFFICE atual ${result.current}, última ${latest} — ${result.newer ? 'nova versão disponível' : 'sem versão mais nova'}. ${result.releaseUrl}`);
}
async function download(url, destination) {
  if (await exists(destination)) return;
  const partial = destination + '.part';
  try {
    console.error('Downloading ' + url);
    const response = await fetch(url);
    if (!response.ok) throw Error(`DMG download failed (${response.status} ${response.statusText})`);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));
    await rename(partial, destination);
  } finally { await rm(partial, { force: true }); }
}
async function clone(work, name, tag) {
  const directory = cloneDirectory(work, name, tag), url = `${repo}${name}.git`;
  if (!await exists(directory)) {
    console.error(`Cloning ${name} ${tag}`);
    await run('git', ['clone', '--filter=blob:none', '--depth', '1', '--branch', tag, url, directory], { maxBuffer: 100 * 1024 });
  }
  // Never reset an unrelated checkout or discard pre-existing local work.
  if (await realpath((await git(directory, 'rev-parse', '--show-toplevel')).stdout.trim()) !== await realpath(directory) ||
      (await git(directory, 'remote', 'get-url', 'origin')).stdout.trim() !== url ||
      (await git(directory, 'rev-parse', 'HEAD')).stdout !== (await git(directory, 'rev-parse', `refs/tags/${tag}^{commit}`)).stdout)
    throw Error(`Expected a dedicated ${name} clone at ${tag} in ${directory}`);
  if ((await git(directory, 'status', '--porcelain', '--untracked-files=all')).stdout.trim())
    throw Error('Clone must be clean; preserve local work before retrying: ' + directory);
  return directory;
}
async function checkPatches(directory, patches, sdk = false) {
  const results = [];
  let shaperPrepared = false;
  try {
    for (const path of patches) {
      // The real desktop build supplies this generated companion before its desktop patches.
      if (sdk && isDesktopPatch(path) && !shaperPrepared) {
        await copyFile(join(root, 'extensions/font-features/assets/shaper.js'), join(directory, 'common/libfont/engine/opentype.js'));
        shaperPrepared = true;
      }
      const patch = join(root, 'extensions', path);
      try { await git(directory, 'apply', '--check', patch); }
      catch (error) {
        if (error.code !== 1) throw error;
        results.push(patchFailure(path, error, results));
        continue;
      }
      await git(directory, 'apply', patch);
      results.push({ path, status: 'applies' });
    }
  } finally {
    await git(directory, 'checkout', '--', '.');
    await git(directory, 'clean', '-fdq');
  }
  return results;
}

function originalFeatures(path) {
  if (rebuildPaths.has(path)) return [];
  if (path.includes('/sdkjs/word/')) return [...new Set(sdkPatches.map(name => name.split('/')[0]))];
  if (path.endsWith('/DocumentHolder.js')) return ['wheel-zoom'];
  if (path.endsWith('/ViewTab.js')) return ['grid'];
  if (path.endsWith('/Links.js')) return ['notes'];
  if (/\/(Toolbar|DimensionPicker|Plugins)\.js$/.test(path)) return ['style-editor'];
  if (path.endsWith('/documenteditor/main/index.html')) return ['header'];
  return ['desktop'];
}
function markdown(report) {
  const lines = [
    '# Compatibilidade com ONLYOFFICE', '',
    `Versão atual ${report.current} → candidata ${report.version}`, '',
    `DMG ${report.dmg.url}`, '', `SHA256 \`${report.dmg.sha256}\``, '',
    `SDK ${report.sdk.header} · tag ${report.sdk.tag}`, '',
    `Core ${report.coreTag ?? 'unknown — sem tag correspondente ao build do SDK e à versão da release'}`, '',
    'Triagem estática, sem build ou validação funcional. O shaper já gerado é copiado antes dos patches desktop, como no build real.', '',
  ];
  const cell = value => String(value ?? '').replaceAll('|', '\\|').replaceAll('\n', '<br>');
  lines.push('## Refazer build e pins', '', '| Original | Status | SHA256 esperado | SHA256 atual |', '| --- | --- | --- | --- |');
  for (const item of report.rebuild) lines.push(`| ${cell(item.path)} | ${item.status} | ${cell(item.expected)} | ${cell(item.actual)} |`);
  lines.push('');
  for (const feature of report.features) {
    lines.push(`## ${feature.name}`, '', '| Patch ou original | Status | Detalhe |', '| --- | --- | --- |');
    for (const item of feature.checks) lines.push(`| ${cell(item.path)} | ${item.status} | ${cell(item.detail)} |`);
    lines.push('', `${feature.name} — ${feature.summary}`, '');
  }
  return lines.join('\n');
}
function assertWorkPath(path) {
  if (/(^|\/)Applications(\/|$)|\.app(\/|$)|\/Library(\/|$)/i.test(path))
    throw Error('Use a dedicated temporary work directory outside installed applications');
}
export async function prepareWork(work) {
  assertWorkPath(work);
  await mkdir(work, { recursive: true });
  work = await realpath(work);
  assertWorkPath(work);
  const entries = await readdir(work, { withFileTypes: true });
  if (entries.length && !entries.some(entry => entry.name === '.onlytype-upstream-work' && entry.isFile()))
    throw Error('Refusing non-empty work directory without .onlytype-upstream-work marker file: ' + work);
  if (!entries.length) await writeFile(join(work, '.onlytype-upstream-work'), 'OnlyType upstream compatibility work directory\n');
  return work;
}
async function compat(manifest, version, work) {
  if (process.platform !== 'darwin') throw Error('compat requires macOS and hdiutil');
  version = parseTag(version);
  work = await prepareWork(work);
  const reportPaths = ['report.md', 'report.json'].map(name => join(work, name));
  // A failed rerun must not leave an old report looking like this run completed.
  for (const path of reportPaths) await rm(path, { force: true });
  const dmg = join(work, `ONLYOFFICE-arm-${version}.dmg`), url = dmgUrl('v' + version);
  await download(url, dmg);
  const hash = await sha256(dmg);
  if (version === manifest.version && hash !== manifest.dmg.sha256) throw Error('Current DMG SHA256 differs from desktop/manifest.json');
  const mount = join(work, 'mnt');
  await mkdir(mount, { recursive: true });
  const originals = [];
  let sdk, wheelResult, mountError;
  await run('hdiutil', ['attach', '-readonly', '-nobrowse', '-mountpoint', mount, dmg], { maxBuffer: 100 * 1024 });
  try {
    const apps = (await readdir(mount, { withFileTypes: true })).filter(entry => entry.isDirectory() && entry.name.endsWith('.app'));
    if (apps.length !== 1) throw Error(`DMG is not mounted as expected at ${mount}: expected exactly one .app after hdiutil attach`);
    const app = join(mount, apps[0].name);
    for (const [path, expected] of Object.entries(manifest.originals)) {
      let actual = null;
      try { actual = await sha256(join(app, path)); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      originals.push(originalCheck(path, expected, actual));
    }
    const file = await open(join(app, 'Contents/Resources/editors/sdkjs/word/sdk-all-min.js'), 'r');
    try {
      const buffer = Buffer.alloc(8192);
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      sdk = extractSdkHeader(buffer.toString('utf8', 0, bytesRead));
    } finally { await file.close(); }
    const holder = originals.find(item => item.path.endsWith('/DocumentHolder.js'));
    wheelResult = { path: 'wheel-zoom/patch.mjs', status: 'unknown', detail: 'DocumentHolder.js missing' };
    if (holder && holder.status !== 'missing') {
      const source = await readFile(join(app, holder.path), 'utf8');
      try { patchDocumentHolder(source); wheelResult = { path: 'wheel-zoom/patch.mjs', status: 'applies' }; }
      catch (error) { wheelResult = { path: 'wheel-zoom/patch.mjs', status: 'fails', detail: error.message }; }
    }
  } catch (error) { mountError = error; throw error; }
  finally {
    try { await run('hdiutil', ['detach', mount], { maxBuffer: 100 * 1024 }); }
    catch {
      try { await run('hdiutil', ['detach', '-force', mount], { maxBuffer: 100 * 1024 }); }
      catch (error) {
        if (!mountError) throw error;
        console.error(`Warning: could not detach ${mount}: ${(error.stderr || error.message).trim()}`);
      }
    }
  }
  const sdkResults = await checkPatches(await clone(work, 'sdkjs', sdk.tag), sdkPatches, true);
  // Core follows the native recipe recorded in docs/integracao-arquivos.md.
  const featureNames = (await readdir(join(root, 'extensions'), { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  const coreOrder = ['font-features', 'hyphenation', 'notes', 'paragraph-composer'];
  const corePatches = [];
  for (const name of [...coreOrder, ...featureNames.filter(name => !coreOrder.includes(name))])
    if (await exists(join(root, 'extensions', name, 'core.patch'))) corePatches.push(name + '/core.patch');
  const remote = await run('git', ['ls-remote', '--tags', '--refs', repo + 'core.git', `refs/tags/v${version}.*`], { maxBuffer: 100 * 1024 });
  const tags = remote.stdout.trim().split('\n').map(line => line.split('refs/tags/')[1]).filter(Boolean);
  const coreTag = selectCoreTag(tags, version, sdk.tag);
  const coreResults = coreTag ? await checkPatches(await clone(work, 'core', coreTag), corePatches) :
    corePatches.map(path => ({ path, status: 'unknown', detail: 'No core tag matching the release and SDK build' }));
  const features = [...featureNames, 'desktop'].map(name => {
    const checks = featureChecks(name, [...sdkResults, ...coreResults, wheelResult], originals);
    return { name, checks, summary: featureSummary(checks) };
  });
  const rebuild = originals.filter(item => rebuildPaths.has(item.path));
  const report = { current: manifest.version, version, dmg: { url, sha256: hash }, sdk, coreTag, originals, rebuild, sdkPatches: sdkResults, corePatches: coreResults, webPatches: [wheelResult], features };
  try {
    await writeFile(reportPaths[0], markdown(report));
    await writeFile(reportPaths[1], JSON.stringify(report, null, 2) + '\n');
  } catch (error) {
    for (const path of reportPaths) await rm(path, { force: true });
    throw error;
  }
  console.log(reportPaths[0]);
}
async function main(args) {
  const manifest = JSON.parse(await readFile(join(root, 'desktop/manifest.json'), 'utf8'));
  if (args[0] === 'check' && (args.length === 1 || args.length === 2 && args[1] === '--json')) return check(manifest, args[1] === '--json');
  if (args[0] === 'compat' && args.length === 4 && args[2] === '--work' && args[3]) return compat(manifest, args[1], resolve(args[3]));
  throw Error('Usage: node scripts/upstream.mjs check [--json] | compat <version> --work <dir>');
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch(error => {
    console.error('upstream: ' + (error.stderr?.trim() || error.message));
    process.exitCode = 1;
  });
}

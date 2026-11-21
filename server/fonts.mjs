import { pathToFileURL } from 'node:url';
import { layout } from './paths.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, constants } from 'node:fs';
import { mkdir, readFile, stat, copyFile, rm, rename, chmod } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { atomicWrite, native, readJSON } from './files.mjs';
import { nativeCacheTag } from '../extensions/contextual-indent/cache-tag.mjs';

const execute = promisify(execFile);
const supported = new Set(['.otf', '.ttf', '.ttc', '.otc', '.dfont']);
const signature = information => JSON.stringify([information.size, information.mtimeMs, information.ctimeMs, information.ino]);
const digest = text => createHash('sha256').update(text).digest('hex');
async function fileHash(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}

export async function createFontArchive(archive, directory, files) {
  await execute('/usr/bin/tar', ['--no-xattrs', '--disable-copyfile', '-cf', archive, '-C', directory, ...files], {
    timeout: 120000, maxBuffer: 65536,
  });
}

export async function discoverMacFonts() {
  const catalog = await native('font-catalog');
  if (!Array.isArray(catalog.paths) || catalog.paths.some(path => typeof path !== 'string' || !path.startsWith('/'))) {
    throw new Error('O catálogo de fontes retornou caminhos inválidos.');
  }
  return catalog.paths;
}

export class FontSync {
  constructor({ root, discover = discoverMacFonts, engine = new DockerFonts(), onChange }) {
    this.root = root;
    this.discover = discover;
    this.engine = engine;
    this.onChange = onChange;
    this.inflight = null;
    this.state = { syncing: false, fontFiles: 0, error: null };
  }
  sync({ engineReady } = {}) {
    if (this.inflight) return this.inflight;
    this.state.syncing = true;
    this.inflight = this.lockedPerform(engineReady).then(async result => {
      if (result.changed || this.state.error) await this.onChange?.(result);
      const { changed, ...catalog } = result;
      this.state = { ...catalog, syncing: false, error: null };
      return result;
    }).catch(error => {
      this.state = { ...this.state, syncing: false, error: error.message };
      throw error;
    }).finally(() => { this.inflight = null; });
    return this.inflight;
  }
  async ensure() {
    try {
      if (this.inflight || !this.state.revision || this.state.error) await this.sync();
      else {
        const checked = this.state;
        const installed = await this.engine.revision();
        if (this.inflight) await this.inflight;
        else if (this.state.error || (this.state === checked && installed !== checked.revision)) await this.sync();
      }
      return { ...this.state, changed: false };
    }
    catch (error) {
      if (await this.engine.revision().catch(() => '')) return { ...this.state, changed: false, warning: error.message };
      throw error;
    }
  }
  async lockedPerform(engineReady) {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const lock = join(this.root, 'sync.lock');
    try { await execute('/usr/bin/shlock', ['-p', String(process.pid), '-f', lock]); }
    catch { throw new Error('Outra sincronização de fontes está em andamento.'); }
    try { return await this.perform(engineReady); }
    finally { await rm(lock, { force: true }); }
  }
  async prepareCatalog() {
    const directory = join(this.root, 'files');
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const manifestPath = join(this.root, 'manifest.json');
    let previous = { sources: {} };
    try { previous = JSON.parse(await readFile(manifestPath, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const sources = {};
    let ignored = 0;
    for (const path of [...new Set(await this.discover())].sort()) {
      const extension = extname(path).toLowerCase();
      if (!supported.has(extension)) { ignored += 1; continue; }
      const information = await stat(path);
      if (!information.isFile() || !information.size) throw new Error('Uma fonte ativa não está disponível como arquivo regular.');
      const version = signature(information);
      let cached = previous.sources[path];
      const existing = cached && await stat(join(directory, cached.file)).catch(() => null);
      if (!cached || cached.version !== version || !existing?.isFile() || existing.size !== information.size || signature(existing) !== cached.cacheVersion) {
        const hash = await fileHash(path);
        const file = `${hash}${extension}`;
        const temporary = join(directory, `${file}.${randomUUID()}.tmp`);
        try {
          await copyFile(path, temporary, constants.COPYFILE_FICLONE);
          if (signature(await stat(path)) !== version || await fileHash(temporary) !== hash) throw new Error('Uma fonte mudou durante a cópia. O catálogo anterior foi preservado.');
          await chmod(temporary, 0o600);
          await rename(temporary, join(directory, file));
        } finally { await rm(temporary, { force: true }); }
        cached = { version, file, cacheVersion: signature(await stat(join(directory, file))) };
      }
      sources[path] = cached;
    }
    const files = [...new Set(Object.values(sources).map(source => source.file))].sort();
    if (!files.length) throw new Error('O catálogo de fontes está vazio; o catálogo anterior foi preservado.');
    const cacheVersions = new Map(await Promise.all(files.map(async file => [file, signature(await stat(join(directory, file)))])));
    for (const source of Object.values(sources)) source.cacheVersion = cacheVersions.get(source.file);
    const revision = digest(files.join('\n'));
    return { directory, manifestPath, previous, sources, files, revision, ignored };
  }
  async perform(engineReady) {
    const { directory, manifestPath, previous, sources, files, revision, ignored } = await this.prepareCatalog();
    await engineReady;
    const changed = await this.engine.revision() !== revision;
    if (changed) await this.engine.install({ directory, files, revision });
    const manifest = JSON.stringify({ sources, files, revision });
    if (manifest !== JSON.stringify(previous)) await atomicWrite(manifestPath, manifest);
    for (const file of previous.files || []) {
      if (!files.includes(file)) await rm(join(directory, file), { force: true });
    }
    return { changed, fontFiles: files.length, ignored, revision };
  }
}

export function versionFontCatalog(source, prefix) {
  const match = source.match(/window\["__fonts_files"\]\s*=\s*(\[[\s\S]*?\]);/);
  if (!match || !/^[a-z0-9-]+$/.test(prefix)) throw new Error('Catálogo de fontes gerado inválido.');
  const files = JSON.parse(match[1]);
  if (!Array.isArray(files) || !files.length || files.some(file => typeof file !== 'string' || !/^[a-zA-Z0-9_.-]+$/.test(file))) throw new Error('Recursos de fontes inválidos.');
  return source.replace(match[1], JSON.stringify(files.map(file => `${prefix}/${file}`)));
}

export class DockerFonts {
  constructor({ extensionStateRoot = pathToFileURL(layout.dataRoot + '/') } = {}) {
    this.extensionStateRoot = extensionStateRoot;
    this.arguments = ['--context', layout.context];
  }
  async command(arguments_, timeout = 180000) {
    return execute('docker', [...this.arguments, ...arguments_], { timeout, maxBuffer: 65536 });
  }
  async shell(script) { return this.command(['exec', layout.container, 'sh', '-ec', script]); }
  async revision() {
    const { stdout } = await this.shell(`
      DIR=/var/www/onlyoffice/documentserver
      REVISION=$(cat "$DIR/.mac-fonts-revision" 2>/dev/null || true)
      case "$REVISION" in ""|*[!a-f0-9]*) exit 0;; esac
      [ "$(cat /var/www/onlyoffice/Data/custom-fonts/mac-catalog/.revision 2>/dev/null || true)" = "$REVISION" ] || exit 0
      WEB_PREFIX=$(grep -Eo "mac-$REVISION-[a-f0-9]{16}/" "$DIR/sdkjs/common/AllFonts.js" | head -n 1)
      test -n "$WEB_PREFIX" && test -d "$DIR/fonts/\${WEB_PREFIX%/}" || exit 0
      test -s "$DIR/.mac-fonts-cache-revision" || exit 0
      test -s "$DIR/server/FileConverter/bin/font_selection.bin" || exit 0
      grep -Fq "$WEB_PREFIX" "$DIR/sdkjs/common/AllFonts.js" || exit 0
      grep -Fq "$REVISION" "$DIR/web-apps/apps/api/documents/api.js" || exit 0
      grep -Fq "$REVISION" /etc/nginx/includes/ds-cache.conf || exit 0
      (cd "$DIR" && sha256sum -c .mac-fonts-catalog.sha256 >/dev/null 2>&1) || exit 0
      printf '%s' "$REVISION"
    `);
    return stdout.trim();
  }
  async install({ directory, files, revision }) {
    const nativeState = await readJSON(new URL('contextual-indent/state.json', new URL(String(this.extensionStateRoot).replace(/\/?$/, '/'), 'file:///'))).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
    const identifier = randomUUID();
    const archive = join(directory, '..', `catalog-${identifier}.tar`);
    const catalog = join(directory, '..', `catalog-${identifier}.js`);
    const data = '/var/www/onlyoffice/Data';
    const target = `${data}/custom-fonts/mac-catalog`;
    const workspace = `${data}/mac-fonts-${identifier}`;
    const generated = `/var/www/onlyoffice/documentserver/.mac-fonts-${identifier}`;
    let swapAttempted = false;
    try {
      await createFontArchive(archive, directory, files);
      await this.shell(`mkdir -p '${workspace}/incoming' '${data}/custom-fonts' '${generated}/Images' '${generated}/fonts'`);
      await this.command(['cp', archive, `${layout.container}:${workspace}/catalog.tar`]);
      await this.shell(`
        tar -xf '${workspace}/catalog.tar' -C '${workspace}/incoming'
        chmod -R a+rX '${workspace}/incoming'
        if [ -d '${target}' ]; then touch '${workspace}/had-target'; fi
      `);
      swapAttempted = true;
      await this.shell(`
        if [ -d '${target}' ]; then mv '${target}' '${workspace}/backup'; fi
        mv '${workspace}/incoming' '${target}'
      `);
      await this.generate(generated);
      await this.command(['cp', `${layout.container}:${generated}/AllFonts.js`, catalog]);
      const generatedCatalog = await readFile(catalog, 'utf8');
      const publication = digest(generatedCatalog).slice(0, 16);
      const webPrefix = `mac-${revision}-${publication}`;
      await atomicWrite(catalog, versionFontCatalog(generatedCatalog, webPrefix));
      await this.command(['cp', catalog, `${layout.container}:${generated}/AllFonts.js`]);
      await this.shell(`
        DIR=/var/www/onlyoffice/documentserver
        cp -p "$DIR/sdkjs/common/AllFonts.js" '${generated}/old-web.js'
        cp -p "$DIR/server/FileConverter/bin/AllFonts.js" '${generated}/old-converter.js'
        cp -p "$DIR/server/FileConverter/bin/font_selection.bin" '${generated}/old-selection.bin'
        cp -p "$DIR/web-apps/apps/api/documents/api.js" '${generated}/old-api.js'
        cp -p /etc/nginx/includes/ds-cache.conf '${generated}/old-cache.conf'
        if [ -f "$DIR/.mac-fonts-revision" ]; then cp -p "$DIR/.mac-fonts-revision" '${generated}/old-revision'; fi
        if [ -f "$DIR/.mac-fonts-cache-revision" ]; then cp -p "$DIR/.mac-fonts-cache-revision" '${generated}/old-cache-revision'; fi
        if [ -f "$DIR/.mac-fonts-catalog.sha256" ]; then cp -p "$DIR/.mac-fonts-catalog.sha256" '${generated}/old-integrity'; fi
        printf '%s' '${revision}_web_${publication}' > '${generated}/cache-revision'
        (cd '${generated}' && sha256sum AllFonts.js ConverterFonts.js font_selection.bin cache-revision) > '${generated}/catalog-files.sha256'
        sed -e 's@  AllFonts.js$@  sdkjs/common/AllFonts.js@' -e 's@  ConverterFonts.js$@  server/FileConverter/bin/AllFonts.js@' -e 's@  font_selection.bin$@  server/FileConverter/bin/font_selection.bin@' -e 's@  cache-revision$@  .mac-fonts-cache-revision@' '${generated}/catalog-files.sha256' > '${generated}/catalog.sha256'
        mkdir -p '${generated}/old-images'
        for image in '${generated}/Images/'*; do
          [ -f "$image" ] || continue
          name=$(basename "$image")
          if [ -f "$DIR/sdkjs/common/Images/$name" ]; then cp -p "$DIR/sdkjs/common/Images/$name" '${generated}/old-images/'; fi
        done
        touch '${generated}/committing'
        if [ ! -d "$DIR/fonts/${webPrefix}" ]; then mv '${generated}/fonts' "$DIR/fonts/${webPrefix}"; fi
        chmod -R a+rX "$DIR/fonts/${webPrefix}"
        for image in '${generated}/Images/'*; do
          [ -f "$image" ] || continue
          name=$(basename "$image")
          cp "$image" "$DIR/sdkjs/common/Images/.$name.new"
          mv "$DIR/sdkjs/common/Images/.$name.new" "$DIR/sdkjs/common/Images/$name"
        done
        chmod a+r '${generated}/AllFonts.js' '${generated}/ConverterFonts.js' '${generated}/font_selection.bin'
        mv '${generated}/ConverterFonts.js' "$DIR/server/FileConverter/bin/AllFonts.js"
        mv '${generated}/font_selection.bin' "$DIR/server/FileConverter/bin/font_selection.bin"
        mv '${generated}/AllFonts.js' "$DIR/sdkjs/common/AllFonts.js"
        rm -f "$DIR/sdkjs/common/AllFonts.js.gz" "$DIR/sdkjs/common/Images/"*.gz
        mv '${generated}/cache-revision' "$DIR/.mac-fonts-cache-revision"
        /usr/bin/documentserver-flush-cache.sh --hash '${revision}_web_${publication}${nativeCacheTag(nativeState)}'
        chmod a+r '${generated}/catalog.sha256'
        mv '${generated}/catalog.sha256' "$DIR/.mac-fonts-catalog.sha256"
        (cd "$DIR" && sha256sum -c .mac-fonts-catalog.sha256 >/dev/null)
        printf '%s' '${revision}' > '${target}/.revision'
        printf '%s' '${revision}' > "$DIR/.mac-fonts-revision"
      `);
    } catch (error) {
      if (swapAttempted) {
        try {
          await this.shell(`
            DIR=/var/www/onlyoffice/documentserver
            if [ -d '${workspace}/backup' ]; then
              rm -rf '${target}'
              mv '${workspace}/backup' '${target}'
            elif [ ! -f '${workspace}/had-target' ]; then rm -rf '${target}'; fi
            if [ -f '${generated}/committing' ]; then
              mv '${generated}/old-web.js' "$DIR/sdkjs/common/AllFonts.js"
              mv '${generated}/old-converter.js' "$DIR/server/FileConverter/bin/AllFonts.js"
              mv '${generated}/old-selection.bin' "$DIR/server/FileConverter/bin/font_selection.bin"
              mv '${generated}/old-api.js' "$DIR/web-apps/apps/api/documents/api.js"
              mv '${generated}/old-cache.conf' /etc/nginx/includes/ds-cache.conf
              rm -f "$DIR/web-apps/apps/api/documents/api.js.gz"
              /usr/sbin/nginx -s reload
              for image in '${generated}/old-images/'*; do
                [ -f "$image" ] || continue
                mv "$image" "$DIR/sdkjs/common/Images/$(basename "$image")"
              done
              rm -f "$DIR/.mac-fonts-revision" "$DIR/.mac-fonts-catalog.sha256" "$DIR/sdkjs/common/AllFonts.js.gz" "$DIR/sdkjs/common/Images/"*.gz
              rm -f "$DIR/.mac-fonts-cache-revision"
              if [ -f '${generated}/old-cache-revision' ]; then mv '${generated}/old-cache-revision' "$DIR/.mac-fonts-cache-revision"; fi
              if [ -f '${generated}/old-revision' ]; then mv '${generated}/old-revision' "$DIR/.mac-fonts-revision"; fi
              if [ -f '${generated}/old-integrity' ]; then mv '${generated}/old-integrity' "$DIR/.mac-fonts-catalog.sha256"; fi
            fi
          `);
        } catch (recoveryError) {
          throw new Error(`Falha ao sincronizar e restaurar fontes: ${error.message}; ${recoveryError.message}. Recuperação preservada em ${workspace}.`);
        }
      }
      await this.shell(`rm -rf '${workspace}' '${generated}'`).catch(() => {});
      throw error;
    } finally {
      await rm(archive, { force: true });
      await rm(catalog, { force: true });
    }
    await this.shell(`rm -rf '${workspace}' '${generated}'`);
  }
  async generate(directory) {
    await this.shell(`
      DIR=/var/www/onlyoffice/documentserver
      export LD_LIBRARY_PATH="$DIR/server/FileConverter/bin:$LD_LIBRARY_PATH"
      "$DIR/server/tools/allfontsgen" \\
        --input="$DIR/core-fonts" --input="$DIR/../Data/custom-fonts" \\
        --allfonts-web="${directory}/AllFonts.js" \\
        --allfonts="${directory}/ConverterFonts.js" \\
        --images="${directory}/Images" \\
        --selection="${directory}/font_selection.bin" \\
        --output-web="${directory}/fonts" --use-system="true" --use-system-user-fonts="false"
      test -s '${directory}/AllFonts.js'
      test -s '${directory}/ConverterFonts.js'
      test -s '${directory}/font_selection.bin'
    `);
  }
}

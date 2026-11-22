import { resolvePaths } from '../server/paths.mjs';
import { mkdir, readdir, lstat, readFile, copyFile, writeFile, chmod, rm, mkdtemp, cp } from 'node:fs/promises';
import { constants, createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { join, dirname, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createReleaseManifest, verifyReleaseManifest, sha256 } from './release-manifest.mjs';

const run = promisify(execFile);
const workspace = fileURLToPath(new URL('../', import.meta.url));
export const runtimeOverrides = [
  'public/app.mjs', 'public/document-session.mjs', 'public/document-workspace.mjs', 'public/index.html', 'public/style.css',
  'public/components/quill/icons.svg', 'extensions/header/patch.mjs',
  'server/paths.mjs', 'server/main.mjs', 'server/files.mjs', 'server/app.mjs', 'server/fonts.mjs', 'server/templates.mjs',
  'scripts/service.mjs', 'scripts/desktop-service.mjs', 'scripts/agent-plugin.mjs', 'scripts/style-editor.mjs', 'scripts/style-panel.mjs', 'scripts/grid.mjs', 'scripts/header.mjs',
  'scripts/prepare-engine.mjs', 'scripts/prepare-fonts.mjs', 'scripts/migrate-installation.mjs', 'scripts/release-manifest.mjs',
  'extensions/font-features/install.mjs', 'extensions/contextual-indent/install.mjs', 'extensions/notes/install.mjs', 'extensions/glyph-phase/install.mjs',
];
export async function inspectPayload(bundle, allowlist) {
  const allowed = new Set(allowlist), files = [];
  async function walk(directory, prefix = '') {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      const path = prefix + item.name;
      if (item.isSymbolicLink()) throw Error('Linked payload refused.');
      if (item.isDirectory()) await walk(join(directory, item.name), path + '/');
      else {
        if (!item.isFile() || path.split('/').some(p => ['.env', '.git', 'data', 'node_modules', 'validation'].includes(p)) || /\.(?:docx|dotx|xlsx|pptx|pem|key|log|swift|cpp|py)$/i.test(path)) throw Error('Private payload refused: ' + path);
        if (!allowed.has(path)) throw Error('Unlisted payload file: ' + path);
        if (/\.(?:mjs|js|json|txt|html|css)$/.test(path)) {
          const text = await readFile(join(bundle, path), 'utf8');
          if (/\/(?:Users|home)\/[A-Za-z][A-Za-z0-9._-]+\//.test(text)) throw Error('Personal home path in payload.');
          if (/(?:^|\n)\s*JWT_SECRET=[^\s$]+|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text)) throw Error('Private payload content.');
        }
        files.push(path);
      }
    }
  }
  await walk(bundle);
  for (const path of allowed) if (!files.includes(path)) throw Error('Missing payload asset: ' + path);
  return files.sort();
}
export async function bundleMcp(app) {
  const { build } = await import(pathToFileURL(join(workspace, 'extensions/style-editor/ui/node_modules/esbuild/lib/main.js')).href);
  const result = await build({ entryPoints: [join(workspace, 'tools/onlyoffice-mcp/server.mjs')], outfile: join(app, 'tools/onlyoffice-mcp/server.mjs'), bundle: true,
    platform: 'node', format: 'esm', target: 'node26', legalComments: 'inline', external: ['../../server/paths.mjs'], logLevel: 'silent', metafile: true });
  const packages = new Set(Object.keys(result.metafile.inputs).filter(path => path.includes('/node_modules/')).map(path => {
    const parts = path.split('/node_modules/').at(-1).split('/'); return parts[0].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
  }));
  const licenses = [];
  for (const name of packages) {
    const directory = join(workspace, 'tools/onlyoffice-mcp/node_modules', name);
    const names = (await readdir(directory)).filter(file => /^(?:license|licence|copying|notice)(?:[.-]|$)/i.test(file));
    if (!names.length) throw Error('Missing bundled dependency license: ' + name);
    for (const file of names) {
      const path = 'licenses/' + name.replaceAll('/', '_').replaceAll('@', '') + '-' + file + '.txt';
      await mkdir(join(app, 'licenses'), { recursive: true }); await copyFile(join(directory, file), join(app, path)); licenses.push(path);
    }
  }
  return licenses;
}
const xml = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export async function assembleApp({ productionRoot = workspace, outputDirectory, engineArchive,
  engineAssetsRoot = join(productionRoot, 'validation/engine-built'), releaseVersion, build, flavor = 'production' }) {
  const identity = resolvePaths({ codeRoot: resolve(productionRoot), flavor, packaged: true });
  await run('/usr/bin/python3', [join(workspace, 'packaging/macos/audit-engine.py'), engineArchive], { timeout: 120000, maxBuffer: 65536 });
  let productionManifest = await createReleaseManifest({ productionRoot, releaseVersion, build });
  const bundle = join(outputDirectory, identity.desktopName + '.app');
  const contents = join(bundle, 'Contents'), app = join(contents, 'Resources/app'), engine = join(contents, 'Resources/engine'), helpers = join(contents, 'Helpers');
  if (await lstat(bundle).catch(e => { if (e.code === 'ENOENT') return null; throw e; })) throw Error('Bundle destination already exists.');
  const allowlist = [];
  async function put(source, path, mode) {
    const destination = join(bundle, path); await mkdir(dirname(destination), { recursive: true });
    await copyFile(source, destination); if (mode) await chmod(destination, mode); allowlist.push(path);
  }
  for (const file of productionManifest.files) await put(join(productionRoot, file.path), 'Contents/Resources/app/' + file.path, file.mode);
  for (const path of runtimeOverrides) {
    await put(join(workspace, path), 'Contents/Resources/app/' + path, 0o644);
  }
  await verifyReleaseManifest(productionManifest, productionRoot);
  await mkdir(engine, { recursive: true }); await mkdir(helpers, { recursive: true });
  for (const name of ['sdk-all.js', 'sdk-all-min.js']) await put(join(engineAssetsRoot, name), 'Contents/Resources/engine/' + name, 0o644);
  // Known program-only intermediate SDKs required by the existing transactional installer.
  const intermediate = { 'sdk-all.js': '507d344cbfccf14671884d0f16c20330e36528a10309b11c5c3a8a32efeeba93', 'sdk-all-min.js': '03701f34c825b771921f7f2b5f7ae374c29128aea3a00ad7739f996c202a11c5' };
  for (const [name, hash] of Object.entries(intermediate)) {
    const source = join(engineAssetsRoot, 'contextual', name);
    if (await sha256(source) !== hash) throw Error('Missing verified intermediate SDK.');
    await put(source, 'Contents/Resources/engine/contextual/' + name, 0o644);
  }
  const archivePath = join(engine, 'engine.tar.gz');
  await pipeline(createReadStream(engineArchive), createGzip({ level: 1 }), createWriteStream(archivePath, { mode: 0o644 }));
  allowlist.push('Contents/Resources/engine/engine.tar.gz');
  const engineManifest = { schemaVersion: 1, architecture: 'arm64', engineVersion: '10.0.0-169',
    imageId: 'sha256:22fc0082188a4785f0b66a47d7d8bbc84af1031837e45f8e951c777aaf957c6b', archive: 'engine.tar.gz', archiveSha256: await sha256(archivePath),
    legacyImageIds: flavor === 'test' ? ['sha256:6745ad6e9b9fcd87d2437b47fc55e00d59b92e42faa6b42be50f26fc4dad8e88'] : ['sha256:d17417a3a5a1d65c086f249e52ec23ab282b495efe8a9a9069a68605f1777112'] };
  const generated = async (path, value) => { await mkdir(dirname(join(bundle, path)), { recursive: true }); await writeFile(join(bundle, path), value); allowlist.push(path); };
  await generated('Contents/Resources/engine/engine-manifest.json', JSON.stringify(engineManifest, null, 2));
  await generated('Contents/Resources/app/packaging-layout.json', JSON.stringify({ flavor, packaged: true }));
  // Bundle only the actual MCP dependency graph using the compiler already installed for the UI.
  for (const path of await bundleMcp(app)) allowlist.push('Contents/Resources/app/' + path);
  // Record the final runtime bytes, including overrides, the MCP bundle and generated extras.
  productionManifest = await createReleaseManifest({ productionRoot: app,
    files: [...new Set(allowlist.filter(path => path.startsWith('Contents/Resources/app/')).map(path => path.slice('Contents/Resources/app/'.length)))].sort(),
    baseCommit: productionManifest.baseCommit, releaseVersion: productionManifest.releaseVersion, build: productionManifest.build });
  await generated('Contents/Resources/production-manifest.json', JSON.stringify(productionManifest, null, 2));
  for (const [source, target] of [['bin/onlyoffice-files', 'onlyoffice-files'], ['bin/ONLYOFFICE Files.app/Contents/MacOS/onlyoffice-files', 'ONLYOFFICE Files.app/Contents/MacOS/onlyoffice-files'], ['bin/ONLYOFFICE Files.app/Contents/Info.plist', 'ONLYOFFICE Files.app/Contents/Info.plist']]) await put(join(productionRoot, source), 'Contents/Helpers/' + target, target.endsWith('onlyoffice-files') ? 0o755 : 0o644);
  const helperInfo = 'Contents/Helpers/ONLYOFFICE Files.app/Contents/Info.plist';
  const helperPlist = await readFile(join(bundle, helperInfo), 'utf8');
  const identifier = /(<key>CFBundleIdentifier<\/key><string>)local\.onlyoffice\.files(?:\.test)?(<\/string>)/;
  if (!identifier.test(helperPlist)) throw Error('Unknown native file helper identity.');
  // A source checkout builds a test helper; packaging selects the destination identity.
  await writeFile(join(bundle, helperInfo), helperPlist.replace(identifier, `$1${identity.filesBundleId}$2`));
  await put(join(productionRoot, flavor === 'production' ? 'native/AppIcon-production.icns' : 'native/AppIcon.icns'), 'Contents/Resources/AppIcon.icns', 0o644);
  const nativePath = join(contents, 'MacOS/onlyoffice-desktop'); await mkdir(dirname(nativePath), { recursive: true });
  await run('/usr/bin/xcrun', ['swiftc', '-O', '-parse-as-library', '-warnings-as-errors', '-target', 'arm64-apple-macos27.0', '-framework', 'AppKit', '-framework', 'WebKit', join(workspace, 'native/Desktop.swift'), '-o', nativePath], { timeout: 120000, maxBuffer: 65536 });
  allowlist.push('Contents/MacOS/onlyoffice-desktop');
  const name = identity.desktopName;
  await generated('Contents/Info.plist', `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>${xml(identity.desktopBundleId)}</string>
<key>CFBundleExecutable</key><string>onlyoffice-desktop</string><key>CFBundleName</key><string>${xml(name)}</string><key>CFBundleDisplayName</key><string>${xml(name)}</string>
<key>CFBundlePackageType</key><string>APPL</string><key>CFBundleIconFile</key><string>AppIcon</string><key>CFBundleVersion</key><string>${productionManifest.build}</string><key>CFBundleShortVersionString</key><string>${productionManifest.releaseVersion}</string>
<key>LSMinimumSystemVersion</key><string>27.3</string><key>NSHighResolutionCapable</key><true/><key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
<key>CFBundleDocumentTypes</key><array><dict><key>CFBundleTypeName</key><string>Documento Word</string><key>CFBundleTypeRole</key><string>Editor</string><key>LSHandlerRank</key><string>Alternate</string><key>LSItemContentTypes</key><array><string>org.openxmlformats.wordprocessingml.document</string></array></dict></array>
<key>ONLYOFFICEFlavor</key><string>${flavor}</string><key>ONLYOFFICEOrigin</key><string>${xml(identity.bridgeOrigin)}/</string><key>ONLYOFFICEEngineOrigin</key><string>${xml(identity.engineOrigin)}/</string>
</dict></plist>`);
  await inspectPayload(bundle, [...new Set(allowlist)]);
  for (const target of [join(helpers, 'onlyoffice-files'), join(helpers, 'ONLYOFFICE Files.app'), bundle]) await run('/usr/bin/codesign', ['--force', '--sign', '-', target], { timeout: 60000, maxBuffer: 65536 });
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle], { timeout: 60000, maxBuffer: 65536 });
  // Include signatures as payload entries after signing; never mutate the signed bundle.
  allowlist.push('Contents/_CodeSignature/CodeResources', 'Contents/Helpers/ONLYOFFICE Files.app/Contents/_CodeSignature/CodeResources');
  const files = await inspectPayload(bundle, [...new Set(allowlist)]);
  const manifest = { ...productionManifest, signatureKind: 'ad-hoc', notarized: false, minimumMacOS: '27.3', externalRuntime: { node: '26.7.x–26.x', dockerTested: '29.9.2', colimaTested: '0.10.3', limaTested: '2.2.1' },
    productionFiles: productionManifest.files, files: await Promise.all(files.map(async path => ({ path, sha256: await sha256(join(bundle, path)), size: (await lstat(join(bundle, path))).size }))), engine: engineManifest };
  await writeFile(join(outputDirectory, 'release-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return { bundle, manifest };
}
export async function buildInstaller({ manifest, stagingRoot, outputDirectory }) {
  const bundle = resolve(stagingRoot);
  await inspectPayload(bundle, manifest.files.map(file => file.path));
  await verifyReleaseManifest(manifest, bundle);
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle], { timeout: 60000, maxBuffer: 65536 });
  await mkdir(outputDirectory, { recursive: true });
  const component = join(outputDirectory, 'component.pkg');
  const packagePath = join(outputDirectory, `OnlyOffice-${manifest.releaseVersion}-arm64.pkg`);
  const scripts = join(workspace, 'packaging/macos/scripts');
  const componentPlist = join(outputDirectory, 'component.plist');
  await writeFile(componentPlist, `<?xml version="1.0"?><plist version="1.0"><array><dict><key>BundleIsRelocatable</key><false/><key>BundleIsVersionChecked</key><true/><key>BundleHasStrictIdentifier</key><true/><key>RootRelativeBundlePath</key><string>OnlyOffice.app</string></dict></array></plist>`);
  const packageRoot = await mkdtemp(join(resolve(outputDirectory), '.pkg-root-'));
  try {
    await cp(bundle, join(packageRoot, 'OnlyOffice.app'), { recursive: true, mode: constants.COPYFILE_FICLONE, preserveTimestamps: true });
    await run('/usr/bin/pkgbuild', ['--root', packageRoot, '--component-plist', componentPlist, '--identifier', 'local.onlyoffice.desktop.personal', '--version', manifest.build, '--install-location', '/Applications', '--scripts', scripts, component], { timeout: 600000, maxBuffer: 65536 });
  } finally { await rm(packageRoot, { recursive: true, force: true }); }
  const distribution = join(outputDirectory, 'Distribution.xml');
  await writeFile(distribution, `<?xml version="1.0"?><installer-gui-script minSpecVersion="2"><title>OnlyOffice pessoal</title><options customize="never" require-scripts="false" hostArchitectures="arm64"/><allowed-os-versions><os-version min="27.3"/></allowed-os-versions><domains enable_localSystem="true" enable_currentUserHome="false" enable_anywhere="false"/><choices-outline><line choice="default"/></choices-outline><choice id="default" visible="false"><pkg-ref id="local.onlyoffice.desktop.personal"/></choice><pkg-ref id="local.onlyoffice.desktop.personal" version="${manifest.build}">component.pkg</pkg-ref></installer-gui-script>`);
  await run('/usr/bin/productbuild', ['--distribution', distribution, '--package-path', outputDirectory, packagePath], { timeout: 600000, maxBuffer: 65536 });
  const checksum = await sha256(packagePath);
  await writeFile(join(outputDirectory, 'SHA256SUMS'), `${checksum}  ${packagePath.split('/').pop()}\n${await sha256(join(outputDirectory, 'release-manifest.json'))}  release-manifest.json\n`);
  await rm(component); await rm(componentPlist); await rm(distribution);
  return { packagePath, sha256: checksum, manifestPath: join(outputDirectory, 'release-manifest.json'), signatureKind: 'ad-hoc' };
}

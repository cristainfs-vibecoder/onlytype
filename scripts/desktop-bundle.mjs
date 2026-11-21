import { layout } from '../server/paths.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, writeFile, rename, access, mkdtemp, rm, copyFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const xml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export async function buildDesktop({ output = join(root, 'bin', layout.desktopName + '.app'), execute = run } = {}) {
  await mkdir(dirname(output), { recursive: true });
  const staging = await mkdtemp(join(dirname(output), '.onlyoffice-desktop-build-'));
  const bundle = join(staging, layout.desktopName + '.app');
  const contents = join(bundle, 'Contents');
  const macOS = join(contents, 'MacOS');
  const backup = output + '.previous';
  let previous = false;
  try {
    await mkdir(macOS, { recursive: true });
    await mkdir(join(contents, 'Resources'), { recursive: true });
    await copyFile(join(root, 'native/AppIcon.icns'), join(contents, 'Resources/AppIcon.icns'));
    let node = '/opt/homebrew/bin/node';
    try { await access(node); } catch { node = process.execPath; }
    await execute('/usr/bin/xcrun', ['swiftc', '-O', '-parse-as-library', '-warnings-as-errors', '-framework', 'AppKit', '-framework', 'WebKit',
      join(root, 'native/Desktop.swift'), '-o', join(macOS, 'onlyoffice-desktop')], { timeout: 120000, maxBuffer: 65536 });
    await writeFile(join(contents, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>${xml(layout.desktopBundleId)}</string>
<key>CFBundleExecutable</key><string>onlyoffice-desktop</string>
<key>CFBundleName</key><string>${xml(layout.desktopName)}</string>
<key>CFBundleDisplayName</key><string>${xml(layout.desktopName)}</string>
<key>CFBundleDocumentTypes</key><array><dict>
<key>CFBundleTypeName</key><string>Documento Word</string>
<key>CFBundleTypeRole</key><string>Editor</string>
<key>LSHandlerRank</key><string>Alternate</string>
<key>LSItemContentTypes</key><array><string>org.openxmlformats.wordprocessingml.document</string></array>
</dict></array>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
<key>ONLYOFFICERoot</key><string>${xml(root)}</string>
<key>ONLYOFFICENode</key><string>${xml(node)}</string>
<key>ONLYOFFICEOrigin</key><string>${xml(layout.bridgeOrigin)}/</string>
<key>ONLYOFFICEEngineOrigin</key><string>${xml(layout.engineOrigin)}/</string>
</dict></plist>
`);
    await execute('/usr/bin/codesign', ['--force', '--sign', '-', bundle], { timeout: 30000, maxBuffer: 65536 });
    await execute('/usr/bin/codesign', ['--verify', '--strict', bundle], { timeout: 30000, maxBuffer: 65536 });
    try { await access(output); previous = true; } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (previous) {
      await rm(backup, { recursive: true, force: true });
      await rename(output, backup);
    }
    try { await rename(bundle, output); }
    catch (error) { if (previous) await rename(backup, output); throw error; }
    return output;
  } finally { await rm(staging, { recursive: true, force: true }); }
}

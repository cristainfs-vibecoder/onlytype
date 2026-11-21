import { layout } from '../server/paths.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, copyFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const execute = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const bin = join(root, 'bin');
const contents = join(bin, 'ONLYOFFICE Files.app/Contents');
await mkdir(join(contents, 'MacOS'), { recursive: true });
await execute('/usr/bin/xcrun', ['swiftc', '-O', join(root, 'native/Files.swift'), '-o', join(bin, 'onlyoffice-files-next')], { timeout: 120000 });
await rename(join(bin, 'onlyoffice-files-next'), join(bin, 'onlyoffice-files'));
await copyFile(join(bin, 'onlyoffice-files'), join(contents, 'MacOS/onlyoffice-files-next'));
await rename(join(contents, 'MacOS/onlyoffice-files-next'), join(contents, 'MacOS/onlyoffice-files'));
await writeFile(join(contents, 'Info.plist-next'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>${layout.filesBundleId}</string>
<key>CFBundleExecutable</key><string>onlyoffice-files</string>
<key>CFBundleName</key><string>ONLYOFFICE Arquivos</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
</dict></plist>
`);
await rename(join(contents, 'Info.plist-next'), join(contents, 'Info.plist'));

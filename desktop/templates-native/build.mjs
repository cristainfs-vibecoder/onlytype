import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { digest } from '../files.mjs';
import { adhocSign, verifySignature } from '../platform.mjs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const run = promisify(execFile);
// ONLYOFFICE desktop-sdk v10.0.0.169, native plugin API v1 (AGPL-3.0-only).
export async function buildTemplateReader(output, { test = false } = {}) {
  const header = await readFile(new URL('./native_plugin.h', import.meta.url));
  if (digest(header) !== '35c6b534f7652762d50334f0447445ab21a1e18c184587cec2fa3195591fafc1') throw Error('Unknown native plugin API header');
  const path = join(output, test ? 'catalog-test' : 'advanced-templates.dylib');
  await run('/usr/bin/xcrun', ['clang++', '-std=c++17', '-fobjc-arc', '-fblocks', '-O2', '-Wall', '-Wextra', '-Werror',
    '-arch', 'arm64', '-mmacosx-version-min=11.0', ...(test ? ['-DTEMPLATE_CATALOG_TEST'] : ['-dynamiclib', '-Wl,-install_name,@rpath/advanced-templates.dylib']),
    fileURLToPath(new URL('./catalog.mm', import.meta.url)), '-framework', 'AppKit', '-framework', 'Foundation', '-framework', 'QuickLookThumbnailing', '-framework', 'ImageIO', '-o', path], { maxBuffer: 65536 });
  if (!test) {
    await adhocSign(path);
    await verifySignature(path, { deep: false });
  }
  return test ? { executable: path } : { dylib: path };
}

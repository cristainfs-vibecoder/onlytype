import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { digest } from './install-core.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
if (root !== '/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE/') throw Error('Use the single test instance');
const run = promisify(execFile);
const docker = async (...args) => (await run('docker', ['--context', 'colima-onlyoffice', ...args], { maxBuffer: 65536, timeout: 0 })).stdout;
const container = 'onlyoffice-local', build = '/opt/opentype-build';
const originalGraphics = '9966f35d5868332edf0e456c217178f35893db10fbbdd4c8f1472e754e778006';
for (const [name, expected] of [['core', '76af764fcb777291098c73728044249b6893af6a'], ['harfbuzz', '894a1f72ee93a1fd8dc1d9218cb3fd8f048be29a']]) {
  if ((await run('git', ['-C', join(root, 'validation/sources', name), 'rev-parse', 'HEAD'])).stdout.trim() !== expected) throw Error('Unrecognized source: ' + name);
}
if ((await docker('inspect', '--format', '{{.Config.Image}}', container)).trim() !== (await readFile(join(root, 'image.txt'), 'utf8')).trim()) throw Error('Unrecognized test image');
if (!(await docker('exec', container, 'sha256sum', '/var/www/onlyoffice/documentserver/server/FileConverter/bin/libgraphics.so')).startsWith(originalGraphics)) throw Error('Native ABI not recognized');
if (!process.argv.includes('--collect')) {
  // Provision the documented build dependencies in this test container beforehand.
  // Copy the maintained, pinned core tree into /opt/opentype-build/core on a clean build.
  await docker('exec', container, 'mkdir', '-p', build + '/core', build + '/harfbuzz');
  // path.join removes a trailing '/.'. Docker needs that suffix to copy the
  // contents into the existing checkout rather than create core/core.
  await docker('cp', join(root, 'validation/sources/core') + '/.', container + ':' + build + '/core');
  const changedSources = (await run('git', ['-C', join(root, 'validation/sources/core'), 'diff', '--name-only', '--diff-filter=ACM', 'HEAD'])).stdout.trim().split('\n').filter(Boolean);
  for (const file of changedSources) {
    const expected = digest(await readFile(join(root, 'validation/sources/core', file)));
    const copied = await docker('exec', container, 'sha256sum', build + '/core/' + file);
    if (!copied.startsWith(expected + ' ')) throw Error('Native build source was not copied: ' + file);
  }
  await docker('cp', join(root, 'validation/sources/harfbuzz/src'), container + ':' + build + '/harfbuzz');
  await docker('cp', join(root, 'extensions/font-features/native-shaper.cpp'), container + ':' + build + '/native-shaper.cpp');
  await docker('exec', container, 'sh', '-ec', `
    cd /opt/opentype-build
    g++ -shared -fPIC -O2 -std=c++11 -fvisibility=hidden -fvisibility-inlines-hidden -ffunction-sections -fdata-sections -DHAVE_FREETYPE -DHB_NO_VISIBILITY -DSUPPORT_HARFBUZZ_SHAPER -DGRAPHICS_USE_DYNAMIC_LIBRARY -Icore -Iharfbuzz/src -I/usr/include/freetype2 native-shaper.cpp harfbuzz/src/harfbuzz.cc -L/var/www/onlyoffice/documentserver/server/FileConverter/bin -lgraphics -lfreetype -ldl -pthread -Wl,--gc-sections -o libfontfeatures.so
    p=/opt/opentype-build/core
    b=/var/www/onlyoffice/documentserver/server/FileConverter/bin
    mkdir -p "$p/Common/3dParty/icu/linux_64/build"
    ln -sf "$b/libicuuc.so.74" "$p/Common/3dParty/icu/linux_64/build/libicuuc.so.74"
    ln -sf "$b/libicudata.so.74" "$p/Common/3dParty/icu/linux_64/build/libicudata.so.74"
    cd "$p/Common/3dParty/cryptopp/project"
    qmake cryptopp.pro CONFIG+=release CONFIG-=debug QMAKE_CXXFLAGS_RELEASE="-O1 -DNDEBUG"
    make -j1 > /opt/opentype-build/crypto-build.log 2>&1
    cd "$p/X2tConverter/build/Qt"
    qmake X2tSLN.pro CONFIG+=release CONFIG-=debug QMAKE_CXXFLAGS_RELEASE="-O1 -DNDEBUG" QMAKE_LFLAGS+=-L/var/www/onlyoffice/documentserver/server/FileConverter/bin
    make -j1 > /opt/opentype-build/build.log 2>&1
    nativeLibraries=""
    for library in "$p"/build/lib/linux_64/*.a; do
      [ -f "$library" ] && nativeLibraries="$nativeLibraries $library"
    done
    qmake X2tConverter.pro CONFIG+=release CONFIG-=debug QMAKE_CXXFLAGS_RELEASE="-O1 -DNDEBUG" QMAKE_LFLAGS+=-L/var/www/onlyoffice/documentserver/server/FileConverter/bin "PRE_TARGETDEPS+=$nativeLibraries" -o Makefile.X2tConverter
    make -f Makefile.X2tConverter -j1 > /opt/opentype-build/link.log 2>&1
  `);
}
await run('git', ['-C', join(root, 'validation/sources/core'), 'apply', '--reverse', '--check', join(root, 'extensions/hyphenation/core.patch')]);
await run('git', ['-C', join(root, 'validation/sources/core'), 'apply', '--reverse', '--check', join(root, 'extensions/notes/core.patch')]);
await run('git', ['-C', join(root, 'validation/sources/core'), 'apply', '--reverse', '--check', join(root, 'extensions/paragraph-composer/core.patch')]);
for (const file of ['OOXML/Binary/Document/BinReader/BinaryReaderD.cpp', 'OOXML/Binary/Document/BinWriter/BinaryWriterD.cpp', 'OOXML/Binary/Document/BinWriter/BinReaderWriterDefines.h', 'OOXML/DocxFormat/Footnote.cpp', 'OOXML/DocxFormat/Endnote.cpp', 'OOXML/DocxFormat/FtnEdn.cpp', 'OOXML/DocxFormat/Logic/Hyperlink.cpp', 'OOXML/DocxFormat/Logic/RunProperty.cpp', 'OOXML/DocxFormat/Logic/ParagraphProperty.cpp', 'OOXML/Common/ComplexTypes.cpp']) {
  const expected = digest(await readFile(join(root, 'validation/sources/core', file)));
  if (!(await docker('exec', container, 'sha256sum', build + '/core/' + file)).startsWith(expected + ' ')) throw Error('Converter source differs: ' + file);
}
const assets = join(root, 'extensions/font-features/assets');
const previousManifest = JSON.parse(await readFile(join(assets, 'manifest.json')));
for (const [name, expected] of Object.entries(previousManifest.sourceHashes)) {
  if (name === '../hyphenation/core.patch' || name === '../notes/core.patch' || name === '../paragraph-composer/core.patch') continue;
  if (digest(await readFile(join(root, 'extensions/font-features', name))) !== expected) throw Error('Source provenance changed: ' + name);
}
await mkdir(assets, { recursive: true });
// PdfFile is a separate native shared library. Build its pinned source even
// when reusing the unchanged converter, then publish it in the same tuple.
await docker('cp', join(root, 'validation/sources/core/PdfFile/SrcWriter/Pages.cpp'), container + ':' + build + '/core/PdfFile/SrcWriter/Pages.cpp');
await docker('exec', container, 'sh', '-ec', `
  cd /opt/opentype-build/core/PdfFile
  touch SrcWriter/Pages.cpp
  qmake PdfFile.pro CONFIG+=release CONFIG-=debug QMAKE_CXXFLAGS_RELEASE="-O2 -DNDEBUG" QMAKE_LFLAGS+=-L/var/www/onlyoffice/documentserver/server/FileConverter/bin
  make -j1 > /opt/opentype-build/pdf-build.log 2>&1
`);
for (const [name, source] of [['x2t.font-features', 'core/build/bin/linux_64/x2t'], ['libfontfeatures.so', 'libfontfeatures.so'], ['libPdfFile.so', 'core/build/lib/linux_64/libPdfFile.so']])
  await docker('cp', container + ':' + build + '/' + source, join(assets, name));
await writeFile(join(assets, 'x2t'), `#!/bin/sh
directory=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
export LD_PRELOAD="$directory/libfontfeatures.so\${LD_PRELOAD:+:$LD_PRELOAD}"
exec "$directory/x2t.font-features" "$@"
`);
await writeFile(join(assets, 'fonts_native.js'), await readFile(join(root, 'validation/sources/sdkjs/common/libfont/engine/fonts_native.js')));
const hashes = {};
for (const name of ['x2t', 'x2t.font-features', 'libfontfeatures.so', 'fonts_native.js', 'libPdfFile.so']) hashes[name] = digest(await readFile(join(assets, name)));
if (previousManifest.hashes['fonts.js']) hashes['fonts.js'] = digest(await readFile(join(assets, 'fonts.js')));
const sourceHashes = { ...previousManifest.sourceHashes, '../hyphenation/core.patch': digest(await readFile(join(root, 'extensions/hyphenation/core.patch'))) };
for (const name of ['core.patch', 'sdkjs.patch', 'native-shaper.cpp', 'shaper.cpp', 'build-shaper.py']) sourceHashes[name] = digest(await readFile(join(root, 'extensions/font-features', name)));
sourceHashes['../notes/core.patch'] = digest(await readFile(join(root, 'extensions/notes/core.patch')));
sourceHashes['../paragraph-composer/core.patch'] = digest(await readFile(join(root, 'extensions/paragraph-composer/core.patch')));
sourceHashes['../style-editor/sdkjs.patch'] = digest(await readFile(join(root, 'extensions/style-editor/sdkjs.patch')));
const sdk = JSON.parse(await readFile(join(root, 'validation/opentype/sdk-build.json')));
const revision = digest(Buffer.from(JSON.stringify({ hashes, sourceHashes, sdk: sdk.hashes })));
await writeFile(join(assets, 'manifest.json'), JSON.stringify({ version: '10.0.0-169', revision, graphics: originalGraphics, hashes, sourceHashes, sdk: sdk.hashes }, null, 2));
console.log(JSON.stringify({ revision, nativeAssets: Object.keys(hashes) }));

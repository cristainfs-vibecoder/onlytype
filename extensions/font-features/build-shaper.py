#!/usr/bin/env python3
"""Build the optional browser shaper from the pinned source trees, without downloads."""
from pathlib import Path
import os
import re
import subprocess

root = Path(__file__).resolve().parents[2]
core = root / 'validation/sources/core'
hb = root / 'validation/sources/harfbuzz'
sdk = root / 'validation/toolchains/emsdk'
environment = os.environ.copy()
environment['EMSDK'] = str(sdk)
environment['EM_CONFIG'] = str(sdk / '.emscripten')
tools = sdk / 'upstream/emscripten'
environment['PATH'] = str(tools) + os.pathsep + environment['PATH']
for directory, expected in [(core, '76af764fcb777291098c73728044249b6893af6a'), (hb, '894a1f72ee93a1fd8dc1d9218cb3fd8f048be29a')]:
    actual = subprocess.check_output(['git', '-C', str(directory), 'rev-parse', 'HEAD'], text=True).strip()
    if actual != expected:
        raise RuntimeError('Unrecognized source revision: ' + str(directory))
ft = core / 'DesktopEditor/freetype-2.10.4'
patch = (core / 'Common/3dParty/harfbuzz/patch/hb-ft.cc.patch').read_text()
old = patch.split('<<<<<<<', 1)[1].split('=======', 1)[0]
new = patch.split('=======', 1)[1].split('>>>>>>>', 1)[0]
font_bridge = hb / 'src/hb-ft.cc'
bridge_source = font_bridge.read_text()
if old in bridge_source:
    font_bridge.write_text(bridge_source.replace(old, new, 1))
elif new not in bridge_source:
    raise RuntimeError('Unrecognized HarfBuzz font bridge')
build = root / 'validation/opentype/shaper-build'
output = root / 'extensions/font-features/assets'
build.mkdir(parents=True, exist_ok=True)
output.mkdir(parents=True, exist_ok=True)
sources = re.findall(r'\$\$FREETYPE_PATH/([^\s\\]+\.c)', (core / 'DesktopEditor/graphics/pro/freetype.pri').read_text())
sources = sorted(set(source for source in sources if source != 'builds/unix/ftsystem.c'))
zlib = core / 'OfficeUtils/src/zlib-1.2.11'
inputs = [ft / source for source in sources]
inputs += [zlib / source for source in ['adler32.c', 'crc32.c', 'deflate.c', 'inffast.c', 'inflate.c', 'inftrees.c', 'trees.c', 'zutil.c', 'uncompr.c', 'compress.c']]
inputs.append(zlib.parent / 'zlib_addon.c')
objects = []
for source in inputs:
    target = build / (source.name + '.o')
    subprocess.run([str(tools / 'emcc'), '-O2', '-DFT2_BUILD_LIBRARY', '-DFT_CONFIG_OPTION_SYSTEM_ZLIB',
                    '-I' + str(ft / 'include'), '-I' + str(ft / 'include/freetype'), '-I' + str(zlib), '-I' + str(zlib.parent),
                    '-c', str(source), '-o', str(target)], env=environment, check=True)
    objects.append(str(target))
subprocess.run([str(tools / 'em++'), '-O2', '-std=c++11', '-fno-exceptions', '-fno-rtti',
                '-DHAVE_FREETYPE', '-DHB_NO_MT', '-DHB_NO_VISIBILITY', '-I' + str(hb / 'src'),
                '-I' + str(ft / 'include'), '-I' + str(ft / 'include/freetype'),
                str(root / 'extensions/font-features/shaper.cpp'), str(hb / 'src/harfbuzz.cc'), *objects,
                '-sMODULARIZE=1', '-sEXPORT_NAME=OnlyOfficeOpenType', '-sSINGLE_FILE=1', '-sWASM_ASYNC_COMPILATION=0',
                '-sALLOW_MEMORY_GROWTH=1', '-sFILESYSTEM=0', '-sENVIRONMENT=web',
                '-sEXPORTED_RUNTIME_METHODS=["HEAPU8"]',
                '-sEXPORTED_FUNCTIONS=["_ot_create_font","_ot_destroy_font","_ot_shape","_malloc","_free"]',
                '-o', str(output / 'shaper.js')], env=environment, check=True)
module_file = output / 'shaper.js'
# The SDK is loaded as a script while the host uses RequireJS. Keep Emscripten's
# optional UMD registration local so it cannot enqueue an anonymous AMD module.
module_file.write_text('var OnlyOfficeOpenType = (function(define, exports, module) {\n' + module_file.read_text() + '\nreturn OnlyOfficeOpenType;\n})();\n')
print('Browser shaper:', module_file.stat().st_size, 'bytes')

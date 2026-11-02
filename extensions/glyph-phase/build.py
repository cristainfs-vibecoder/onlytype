"""Rebuild the tiny outline bridge and its standalone ABI fixture from pinned sources."""
from pathlib import Path
import hashlib
import json
import subprocess

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).parent
manifest = json.loads((HERE / 'manifest.json').read_text())
core = ROOT / 'validation/sources/core'
if subprocess.check_output(['git', '-C', str(core), 'rev-parse', 'HEAD'], text=True).strip() != manifest['coreRevision']:
    raise RuntimeError('Unrecognized FreeType source revision')
ft = core / 'DesktopEditor/freetype-2.10.4'
toolchain = ROOT / 'validation/toolchains/emsdk/upstream'
build = ROOT / 'validation/glyph-phase/build'
build.mkdir(parents=True, exist_ok=True)
objects = []
for name, source in [('phase', HERE / 'phase.c'), ('ftoutln', ft / 'src/base/ftoutln.c'), ('fixture', HERE / 'test-fixture.c')]:
    target = build / (name + '.o')
    subprocess.run([str(toolchain / 'bin/clang'), '--target=wasm32', '-Oz', '-ffunction-sections', '-fdata-sections',
                    '-DFT2_BUILD_LIBRARY', '-I' + str(ft / 'include'),
                    '--sysroot=' + str(toolchain / 'emscripten/cache/sysroot'), '-c', str(source), '-o', str(target)], check=True)
    objects.append(str(target))
common = [str(toolchain / 'bin/wasm-ld'), '--no-entry', '--gc-sections', '--strip-all', '--import-memory',
          '-z', 'stack-size=0', '--initial-memory=65536', '--export=phase_translate']
phase = build / 'phase.wasm'
subprocess.run(common + objects[:2] + ['-o', str(phase)], check=True)
bridge = phase.read_bytes()
if hashlib.sha256(bridge).hexdigest() != manifest['phaseWasm']:
    raise RuntimeError('Bridge build differs from the reviewed artifact; existing asset preserved')
(HERE / 'phase.wasm').write_bytes(bridge)
fixture = build / 'fixture.wasm'
subprocess.run(common[:-1] + objects[2:] + ['--export=fixture', '--export=point', '--export=advance', '-o', str(fixture)], check=True)
(HERE / 'fixture.wasm').write_bytes(fixture.read_bytes())
print(json.dumps({'wasmBytes': len(bridge), 'sha256': hashlib.sha256(bridge).hexdigest()}))

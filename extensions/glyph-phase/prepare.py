"""Apply the exact renderer patch and verify the distributed loader without local backups."""
from pathlib import Path
import argparse
import base64
import hashlib
import json
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).parent
SDK = ROOT / 'validation/sources/sdkjs'
MANIFEST = json.loads((HERE / 'manifest.json').read_text())
ASSETS = ROOT / 'extensions/font-features/assets'
PHASE_SOURCES = ['phase.c', 'phase.wasm', 'build.py', 'prepare.py', 'cache.js',
                 'sdkjs.patch', 'manifest.json', 'install.mjs', 'cache.test.mjs',
                 'test.mjs', 'test-fixture.c', 'fixture.wasm', 'FTL.TXT', 'glyph-string.js']


def digest(data):
    return hashlib.sha256(data).hexdigest()


def verify_loader(data, bridge):
    # The distributed loader is the image's pinned loader plus this one block.
    pattern = rb'try \{\n var nativePhase = .*?\n AscFonts\.FT_Phase_Translate = nativePhase\.exports\.phase_translate;\n\} catch\(e\) \{ console\.warn\("Glyph phase bridge unavailable",e\); \}\n'
    blocks = list(re.finditer(pattern, data))
    if len(blocks) != 1:
        raise RuntimeError('Expected one native phase bridge in the loader')
    block = blocks[0]
    original = data[:block.start()] + data[block.end():]
    if digest(original) != MANIFEST['originalLoader']:
        raise RuntimeError('Unrecognized base font loader')
    if b'atob("' + base64.b64encode(bridge) + b'")' not in block.group():
        raise RuntimeError('Loader does not embed the built phase bridge')
    if digest(data) != MANIFEST['phaseLoader']:
        raise RuntimeError('Unrecognized phase loader')


def prepare(check=False, under_viewport=False, under_width_adjustment=False):
    if under_width_adjustment and not under_viewport:
        raise RuntimeError('Width adjustment follows the viewport patch')
    actual = subprocess.check_output(['git', '-C', str(SDK), 'rev-parse', 'HEAD'], text=True).strip()
    if actual != MANIFEST['sdkRevision']:
        raise RuntimeError('Unrecognized SDK source revision')
    if under_viewport:
        if not check:
            raise RuntimeError('The combined renderer can only be checked')
        viewport_patch = ROOT / 'extensions/viewport-render/sdkjs.patch'
        with tempfile.TemporaryDirectory(prefix='onlyoffice-phase-check-') as scratch:
            base = Path(scratch)
            names = [*MANIFEST['sources'], 'common/libfont/manager.js']
            for name in names:
                (base / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(SDK / name, base / name)
            filters = ['--include=' + name for name in names]
            if under_width_adjustment:
                width_patch = ROOT / 'extensions/paragraph-composer/width-sdkjs.patch'
                subprocess.run(['git', 'apply', '--reverse', *filters, str(width_patch)], cwd=base, check=True)
            subprocess.run(['git', 'apply', '--reverse', *filters,
                            str(viewport_patch)], cwd=base, check=True)
            verify_sources(base, True)
    else:
        verify_sources(SDK, check)
    bridge = (HERE / 'phase.wasm').read_bytes()
    if digest(bridge) != MANIFEST['phaseWasm']:
        raise RuntimeError('Unrecognized phase bridge')
    loader = (ASSETS / 'fonts.js').read_bytes()
    verify_loader(loader, bridge)
    if not check:
        path = ASSETS / 'manifest.json'
        metadata = json.loads(path.read_text())
        # This explicitly opts this SDK build into phase rendering. The installer
        # accepts only the configured production or complete test instance.
        metadata['hashes']['fonts.js'] = digest(loader)
        for name in list(metadata['sourceHashes']):
            if name.startswith('../glyph-phase/'):
                del metadata['sourceHashes'][name]
        for name in PHASE_SOURCES:
            metadata['sourceHashes']['../glyph-phase/' + name] = digest((HERE / name).read_bytes())
        identity = {key: metadata[key] for key in ['hashes', 'sourceHashes', 'sdk']}
        metadata['revision'] = digest(json.dumps(identity, separators=(',', ':'), ensure_ascii=False).encode())
        path.write_text(json.dumps(metadata, indent=2))
    print(json.dumps({'verified': True, 'wasmBytes': len(bridge), 'loader': digest(loader)}))


def verify_sources(sdk, check):
    states = []
    for name, hashes in MANIFEST['sources'].items():
        value = digest((sdk / name).read_bytes())
        if value not in hashes.values():
            raise RuntimeError('Concurrent or unrecognized SDK modification: ' + name)
        states.append('after' if value == hashes['after'] else 'before')
    if len(set(states)) != 1:
        raise RuntimeError('Partially applied renderer patch')
    patch = str(HERE.resolve() / 'sdkjs.patch')
    if states[0] == 'before':
        if check:
            raise RuntimeError('Apply the glyph phase patch before building the SDK')
        subprocess.run(['git', 'apply', '--check', patch], cwd=sdk, check=True)
        subprocess.run(['git', 'apply', patch], cwd=sdk, check=True)
    subprocess.run(['git', 'apply', '--reverse', '--check', patch], cwd=sdk, check=True)
    for name, hashes in MANIFEST['sources'].items():
        if digest((sdk / name).read_bytes()) != hashes['after']:
            raise RuntimeError('Renderer source identity mismatch: ' + name)
    if (HERE / 'cache.js').read_text() not in (sdk / 'common/libfont/file.js').read_text():
        raise RuntimeError('Raster cache source differs from the maintained SDK patch')
    glyph_source = (HERE / 'glyph-string.js').read_text()
    glyph_source = glyph_source[glyph_source.index('\t\tthis.GetString2C = function'):]
    if glyph_source not in (sdk / 'common/libfont/file.js').read_text():
        raise RuntimeError('Glyph string source differs from the maintained SDK patch')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--under-viewport', action='store_true')
    parser.add_argument('--under-width-adjustment', action='store_true')
    args = parser.parse_args()
    prepare(args.check, args.under_viewport, args.under_width_adjustment)

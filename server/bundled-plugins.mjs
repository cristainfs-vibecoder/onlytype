import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const pluginRoot = '/var/www/onlyoffice/documentserver/sdkjs-plugins';
// Defaults shipped by our Document Server image, identified by their installed folders.
const bundled = [
  '{07FD8DFA-DFE0-4089-AL24-0730933CC80A}', // Photo Editor
  '{38E022EA-AD92-45FC-B22B-49DF39746DB4}', // YouTube
  '{440EBF13-9B19-4BD8-8621-05200E58140B}', // OCR
  '{7327FC95-16DA-41D9-9AF2-0E7F449F6800}', // Translator
  '{BE5CBF95-C0AD-4842-B157-AC40FEDD9441}', // Mendeley
  '{BE5CBF95-C0AD-4842-B157-AC40FEDD9840}', // Thesaurus
  '{BE5CBF95-C0AD-4842-B157-AC40FEDD9841}', // Highlight code
  '{BFC5D5C6-89DE-4168-9565-ABD8D1E48711}', // Zotero
  '{D71C2EF0-F15B-47C7-80E9-86D671F9C595}', // Speech
  '{F30BDD79-23A0-4B05-8DE3-2AB77D03A1B4}', // Speech input
];

export async function removeBundledPlugins({ context = 'colima-onlyoffice', container = 'onlyoffice-local' } = {}) {
  // The Docker entrypoint applies this list in the background on every start.
  // Empty it before moving the installed defaults so a later start stays offline.
  await run('docker', ['--context', context, 'exec', container, 'sh', '-ec', `
    root=$1
    shift
    test -d "$root"
    defaults="$root/plugin-list-default.json"
    if [ "$(cat "$defaults")" != "[]" ]; then
      replacement=$(mktemp "$root/.plugin-list-default.XXXXXX")
      trap 'rm -f "$replacement"' EXIT
      printf '[]\n' > "$replacement"
      chmod 644 "$replacement"
      mv "$replacement" "$defaults"
    fi
    rm -f "$defaults.gz"
    # A legacy container may already be applying the previous list.
    while pgrep -x pluginsmanager >/dev/null; do sleep 0.2; done
    backup=
    for name do
      source="$root/$name"
      [ -d "$source" ] && [ ! -L "$source" ] || continue
      if [ -z "$backup" ]; then
        backup=$(mktemp -d "$root/../.disabled-bundled-plugins.XXXXXX")
      fi
      mv "$source" "$backup/"
    done
  `, 'remove-bundled-plugins', pluginRoot, ...bundled], { timeout: 30000, maxBuffer: 65536 });
}

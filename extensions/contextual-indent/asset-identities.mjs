import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

// Verify payloads where they live; never transfer SDK/converter binaries just to hash them.
export async function readRemoteIdentities({ paths, container, context = 'colima-onlyoffice', execute = run }) {
  const entries = Object.entries(paths);
  if (!entries.length) return {};
  const script = `
    for path do
      if [ -f "$path" ]; then
        case "$path" in
          *.gz) gzip -cd -- "$path" | sha256sum | cut -d ' ' -f 1 ;;
          *) sha256sum -- "$path" | cut -d ' ' -f 1 ;;
        esac
      else
        printf '%s\\n' '-'
      fi
    done
  `;
  const { stdout } = await execute('docker', ['--context', context, 'exec', container,
    'bash', '-euo', 'pipefail', '-c', script, 'asset-identities', ...entries.map(([, path]) => path)],
  { timeout: 30000, maxBuffer: 65536, encoding: 'utf8' });
  const hashes = stdout.trimEnd().split('\n');
  if (hashes.length !== entries.length || hashes.some(hash => hash !== '-' && !/^[a-f0-9]{64}$/.test(hash))) {
    throw Error('Invalid asset identities');
  }
  return Object.fromEntries(entries.map(([name], index) => [name, hashes[index] === '-' ? null : hashes[index]]));
}

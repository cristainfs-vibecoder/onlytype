import { layout } from '../server/paths.mjs';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

await promisify(execFile)(fileURLToPath(new URL('../onlyoffice.command', import.meta.url)), ['start'], { timeout: 300000 });
const origin = layout.bridgeOrigin;
const { secret } = JSON.parse(await readFile(join(layout.dataRoot, 'local.json'), 'utf8'));
const [id, path] = process.argv.slice(2);
const listing = !id || id === '--list';
const response = await fetch(`${origin}/api/templates${listing ? '' : '/create'}`, {
  method: listing ? 'GET' : 'POST',
  headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
  ...(listing ? {} : { body: JSON.stringify({ id, path }) }),
});
const result = await response.json();
if (!response.ok) throw new Error(result.message);
console.log(listing ? JSON.stringify(result, null, 2) : result.url || 'Criação cancelada.');

import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execute = promisify(execFile);
await execute(fileURLToPath(new URL('../onlyoffice.command', import.meta.url)), ['start'], { timeout: 300000 });
const origin = 'http://localhost:4351';
const path = process.argv[2];
if (!path) { console.log(`${origin}/`); }
else {
  const { secret } = JSON.parse(await readFile(new URL('../data/local.json', import.meta.url), 'utf8'));
  const response = await fetch(`${origin}/api/open`, { method: 'POST', headers: {
    authorization: `Bearer ${secret}`, 'content-type': 'application/json',
  }, body: JSON.stringify({ path }) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message);
  console.log(result.url);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { bundleRuntime } from '../extensions/grid/bundle.mjs';

test('the grid embeds local Quill styles, icons and fonts', async () => {
  const source = await bundleRuntime(fileURLToPath(new URL('../', import.meta.url)));
  for (const marker of ['--ui-accent', '.ui-button', '<symbol', 'data:font/woff2;base64,']) {
    assert.ok(source.includes(marker), marker);
  }
  for (const file of ['ICONS-LICENSE.txt', 'fonts/OFL.txt', 'catalog.html']) {
    assert.ok((await readFile(new URL('../public/components/quill/' + file, import.meta.url))).length > 0, file);
  }
});

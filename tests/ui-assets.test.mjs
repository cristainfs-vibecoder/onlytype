import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.mjs';

test('the file screen serves local Quill styles, icons and fonts without exposing other files', async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-ui-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const app = await createApp({ root, jwtSecret: 'test-engine', secret: 'test-local' });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const assets = [
    ['/theme.js', 'text/javascript', 'localStorage'],
    ['/document-session.mjs', 'text/javascript', 'downloadAs'],
    ['/document-workspace.mjs', 'text/javascript', 'DocumentWorkspace'],
    ['/components/quill/design-system.css', 'text/css', '--ui-accent'],
    ['/components/quill/components.css', 'text/css', '.ui-button'],
    ['/components/quill/icons.svg', 'image/svg+xml', '<symbol'],
    ['/components/quill/fonts/inter-latin-wght-normal.woff2', 'font/woff2', 'wOF2'],
  ];
  for (const [path, type, marker] of assets) {
    const response = await fetch(app.origin + path);
    assert.equal(response.status, 200, path);
    assert.ok(response.headers.get('content-type').startsWith(type), path);
    assert.ok((await response.text()).includes(marker), path);
  }
  const headers = { authorization: 'Bearer test-local' };
  for (const path of ['/components/quill/../../../.env', '/components/quill/catalog.html', '/components/quill/fonts/missing.woff2', '/server/app.mjs']) {
    assert.notEqual((await fetch(app.origin + path, { headers })).status, 200, path);
  }
});

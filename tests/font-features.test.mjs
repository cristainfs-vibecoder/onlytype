import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('bin/onlyoffice-files');
import { layout } from '../server/paths.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { native } from '../server/files.mjs';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.mjs';
import { styleEditorPlugin } from '../server/style-editor.mjs';

test('font features are discovered from the selected font face, without a font-specific registry', { skip }, async () => {
  const equity = await native('font-features', 'Equity OT A', '0', '0');
  const garamond = await native('font-features', 'EB Garamond', '0', '0');
  const serif = await native('font-features', 'Source Serif 4', '0', '0');
  assert.match(equity.postscript, /Equity/);
  assert.ok(equity.features.some(feature => feature.tag === 'ss02'));
  assert.ok(garamond.features.some(feature => feature.tag === 'pcap'));
  assert.ok(!equity.features.some(feature => feature.tag === 'pcap'));
  assert.ok(serif.features.some(feature => feature.tag === 'zero'));
  assert.ok(serif.features.some(feature => feature.tag === 'ss01' && /Bulgarian/i.test(feature.name)));
  assert.ok(serif.features.some(feature => feature.tag === 'aalt' && feature.options?.length > 1));
  for (const font of [equity, garamond, serif]) {
    assert.equal(new Set(font.features.map(feature => feature.tag)).size, font.features.length);
    assert.ok(font.features.every(feature => /^[a-z0-9]{4}$/.test(feature.tag)));
  }
});

test('unknown families and malformed font requests do not silently select a fallback font', { skip }, async () => {
  await assert.rejects(native('font-features', 'Missing Typeface 987654321', '0', '0'), { code: 'FONT_NOT_FOUND' });
  await assert.rejects(native('font-features', 'Equity OT A', 'yes', '0'), { code: 'INVALID_ARGUMENTS' });
});

test('feature discovery resolves distinct regular, bold and italic font faces', { skip }, async () => {
  const faces = await Promise.all([['0', '0'], ['1', '0'], ['0', '1']].map(([bold, italic]) => native('font-features', 'Equity OT A', bold, italic)));
  assert.equal(new Set(faces.map(face => face.postscript)).size, 3);
  assert.match(faces[1].style, /bold/i);
  assert.match(faces[2].style, /italic/i);
});

test('the authenticated font endpoint reports real features and rejects cross-origin access', { skip }, async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-feature-http-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const app = await createApp({ root, jwtSecret: 'test-engine-secret', secret: 'test-local-secret' });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const url = `${app.origin}/api/font-features?family=Source%20Serif%204&bold=0&italic=0`;
  assert.equal((await fetch(url)).status, 401);
  const headers = { authorization: 'Bearer test-local-secret' };
  assert.equal((await fetch(url, { headers: { ...headers, origin: 'https://outside.example' } })).status, 403);
  const response = await fetch(url, { headers });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.ok(result.features.some(feature => feature.tag === 'zero'));
  assert.equal((await fetch(`${url}&bold=invalid`, { headers })).status, 400);
});

test('font metadata is available to the authenticated editor while other routes remain same-origin', { skip }, async context => {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-feature-editor-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const app = await createApp({ root, jwtSecret: 'test-engine-secret', secret: 'test-local-secret' });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const url = `${app.origin}/api/font-features?family=Equity%20OT%20A&bold=0&italic=0`;
  const headers = { origin: layout.engineOrigin, cookie: 'onlyoffice_local=test-local-secret', 'sec-fetch-site': 'same-site' };
  assert.equal((await fetch(url, { headers: { origin: headers.origin } })).status, 401);
  const response = await fetch(url, { headers });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), headers.origin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.ok((await response.json()).features.some(feature => feature.tag === 'ss02'));
  assert.equal((await fetch(`${app.origin}/api/documents`, { headers })).status, 403);
  assert.equal((await fetch(url, { headers: { ...headers, 'sec-fetch-site': 'cross-site' } })).status, 403);
  await mkdir(join(root, 'font-features'));
  await writeFile(join(root, 'font-features/state.json'), JSON.stringify({ ready: true, enabled: true, version: '10.0.0-169', revision: 'test' }));
  assert.equal(await styleEditorPlugin(root, { extension: 'docx', id: 'test' }, headers.origin), undefined, 'Font features do not register a separate plugin');
  assert.equal((await fetch(`${app.origin}/font-features/config.json`, { headers: { authorization: 'Bearer test-local-secret' } })).status, 404);
});

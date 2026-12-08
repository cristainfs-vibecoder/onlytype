import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('bin/onlyoffice-files');
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Templates } from '../server/templates.mjs';
import { createApp } from '../server/app.mjs';
import { verify } from '../server/security.mjs';
import { docx } from './helpers.mjs';
import { FontSync } from '../server/fonts.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

async function fixture(context, renderPreview) {
  const root = await mkdtemp(join(tmpdir(), 'onlyoffice-previews-'));
  context.after(() => rm(root, { recursive: true, force: true }));
  const folder = join(root, 'matrizes');
  await mkdir(folder);
  const matrix = await docx(folder, 'Modelo.dotx', 'Prévia');
  const templates = new Templates({ root: join(root, 'cache'), folder, renderPreview });
  return { root, folder, matrix, templates };
}

test('previews are cached by matrix content and font revision without creating DOCX originals', { skip }, async context => {
  let renders = 0;
  const files = await fixture(context, async source => {
    assert.ok((await readFile(source)).length);
    renders += 1;
    return png;
  });
  const original = await readFile(files.matrix);
  assert.deepEqual(await files.templates.preview('Modelo.dotx', 'fonts-1'), png);
  assert.deepEqual(await files.templates.preview('Modelo.dotx', 'fonts-1'), png);
  assert.equal(renders, 1);
  assert.deepEqual(await readFile(files.matrix), original);
  await files.templates.preview('Modelo.dotx', 'fonts-2');
  assert.equal(renders, 2);
  await writeFile(files.matrix, Buffer.concat([original, Buffer.from('mudança') ]));
  await files.templates.preview('Modelo.dotx', 'fonts-2');
  assert.equal(renders, 3);
  const cache = join(files.root, 'cache', 'previews');
  const image = (await readdir(cache)).find(name => name.endsWith('.png'));
  await writeFile(join(cache, image), 'cache truncado');
  await files.templates.preview('Modelo.dotx', 'fonts-2');
  assert.equal(renders, 4);
  assert.deepEqual(await readdir(files.folder), ['Modelo.dotx']);
  assert.equal((await readdir(join(files.root, 'cache'))).some(name => name.startsWith('preview-')), false);
});

test('concurrent preview loads share generation and a failed render can be retried', { skip }, async context => {
  let calls = 0;
  let failing = true;
  const files = await fixture(context, async () => { calls += 1; if (failing) throw new Error('Motor indisponível'); return png; });
  await assert.rejects(Promise.all([files.templates.preview('Modelo.dotx'), files.templates.preview('Modelo.dotx')]), /Motor indisponível/);
  assert.equal(calls, 1);
  failing = false;
  await files.templates.preview('Modelo.dotx');
  assert.equal(calls, 2);
  await assert.rejects(files.templates.preview('../Modelo.dotx'));
});

test('non-image renderer output cannot become a cached preview', { skip }, async context => {
  let valid = false;
  const files = await fixture(context, async () => valid ? png : Buffer.from('<html>erro do motor</html>'));
  await assert.rejects(files.templates.preview('Modelo.dotx'), { code: 'PREVIEW' });
  valid = true;
  assert.deepEqual(await files.templates.preview('Modelo.dotx'), png);
});

test('truncated or CRC-corrupted PNG output is never cached', { skip }, async context => {
  const corrupted = Buffer.from(png);
  corrupted[45] ^= 1;
  for (const invalid of [png.subarray(0, 24), png.subarray(0, -12), corrupted]) {
    const files = await fixture(context, async () => invalid);
    await assert.rejects(files.templates.preview('Modelo.dotx'), { code: 'PREVIEW' });
    assert.deepEqual(await readdir(join(files.root, 'cache', 'previews')), []);
  }
});

test('a request waiting on an older generation rechecks both matrix and font revision', { skip }, async context => {
  let release;
  let entered;
  const active = new Promise(resolve => { entered = resolve; });
  let calls = 0;
  const files = await fixture(context, async () => {
    calls += 1;
    if (calls === 1) { entered(); await new Promise(resolve => { release = resolve; }); }
    return png;
  });
  const first = files.templates.preview('Modelo.dotx', 'fonts-1');
  await active;
  await writeFile(files.matrix, Buffer.concat([await readFile(files.matrix), Buffer.from('modelo atualizado')]));
  const second = files.templates.preview('Modelo.dotx', 'fonts-2');
  release();
  await Promise.all([first, second]);
  assert.equal(calls, 2);
});

test('many different templates are rendered one at a time instead of flooding the engine', { skip }, async context => {
  let running = 0;
  let peak = 0;
  let completed = 0;
  const files = await fixture(context, async () => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise(resolve => setTimeout(resolve, 20));
    running -= 1;
    completed += 1;
    return png;
  });
  const ids = ['Modelo.dotx', 'Segundo.dotx', 'Terceiro.dotx', 'Quarto.dotx'];
  for (const id of ids.slice(1)) await writeFile(join(files.folder, id), await readFile(files.matrix));
  await Promise.all(ids.map(id => files.templates.preview(id)));
  assert.equal(peak, 1);
  assert.equal(completed, 4);
});

test('a cached preview does not wait for another template conversion', { skip }, async context => {
  let entered;
  let release;
  let calls = 0;
  const active = new Promise(resolve => { entered = resolve; });
  const files = await fixture(context, async () => {
    calls += 1;
    if (calls === 2) { entered(); await new Promise(resolve => { release = resolve; }); }
    return png;
  });
  await files.templates.preview('Modelo.dotx');
  await writeFile(join(files.folder, 'Segundo.dotx'), await readFile(files.matrix));
  const conversion = files.templates.preview('Segundo.dotx');
  await active;
  let timer;
  try {
    const cached = await Promise.race([
      files.templates.preview('Modelo.dotx'),
      new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('Cache blocked by conversion')), 500); })
    ]);
    assert.deepEqual(cached, png);
    assert.equal(calls, 2);
  } finally {
    clearTimeout(timer);
    release();
    await conversion;
  }
});

test('preview HTTP authenticates images, converts the first page locally and expires the source capability', { skip }, async context => {
  const files = await fixture(context);
  const font = join(files.root, 'Fonte.otf');
  await writeFile(font, 'fonte-ficticia');
  let discoveries = 0;
  let publications = 0;
  let revision = '';
  const fonts = new FontSync({ root: join(files.root, 'fonts'), discover: async () => { discoveries += 1; return [font]; },
    engine: { revision: async () => revision, install: async plan => { revision = plan.revision; } },
    onChange: async () => { publications += 1; } });
  let app;
  let source;
  let conversions = 0;
  const engine = createServer(async (request, response) => {
    if (request.url.startsWith('/converter')) {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks));
      const payload = verify(body.token, 'engine-secret');
      assert.equal(payload.filetype, 'dotx');
      assert.equal(payload.outputtype, 'png');
      assert.equal(payload.thumbnail.first, true);
      assert.equal(payload.thumbnail.aspect, 1);
      source = new URL(payload.url);
      const denied = await fetch(`${app.origin}${source.pathname}?cap=wrong`);
      assert.equal(denied.status, 403);
      const opened = await fetch(`${app.origin}${source.pathname}${source.search}`);
      assert.equal(opened.status, 200);
      assert.deepEqual(Buffer.from(await opened.arrayBuffer()), await readFile(files.matrix));
      const shutdown = await fetch(`${app.origin}/api/shutdown`, { method: 'POST', headers: { authorization: 'Bearer local-secret' } });
      assert.equal(shutdown.status, 409);
      conversions += 1;
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ endConvert: true, fileUrl: `${engineOrigin}/cache/files/preview.png` }));
    } else { response.end(png); }
  });
  await new Promise(resolve => engine.listen(0, '127.0.0.1', resolve));
  context.after(() => new Promise(resolve => engine.close(resolve)));
  const engineOrigin = `http://127.0.0.1:${engine.address().port}`;
  app = await createApp({ root: join(files.root, 'app'), templatesFolder: files.folder, engineOrigin,
    jwtSecret: 'engine-secret', secret: 'local-secret', fonts });
  await app.listen(0);
  context.after(() => new Promise(resolve => app.server.close(resolve)));
  const endpoint = `${app.origin}/api/templates/preview?id=Modelo.dotx`;
  assert.equal((await fetch(endpoint)).status, 401);
  const headers = { authorization: 'Bearer local-secret' };
  const preview = await fetch(endpoint, { headers });
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get('content-type'), /image\/png/);
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()), png);
  assert.equal((await fetch(`${app.origin}${source.pathname}${source.search}`)).status, 403);
  assert.equal((await fetch(endpoint, { headers })).status, 200);
  assert.equal((await fetch(endpoint, { headers })).status, 200);
  assert.equal(discoveries, 1);
  assert.equal(publications, 1);
  assert.equal(conversions, 1);
  await writeFile(font, 'fonte-ficticia-atualizada');
  await fonts.sync();
  assert.equal((await fetch(endpoint, { headers })).status, 200);
  assert.equal(conversions, 2);
  assert.equal(discoveries, 2);
  assert.equal(publications, 2);
  assert.equal(app.store.sessions.size, 0);
});

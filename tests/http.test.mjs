import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { bodyJSON } from '../server/http.mjs';

const request = text => Readable.from(text ? [Buffer.from(text)] : []);

test('JSON requests reject null, arrays and primitive values', async () => {
  for (const value of [null, [], 0, true, 'original.docx']) {
    await assert.rejects(bodyJSON(request(JSON.stringify(value))), { code: 'JSON' });
  }
  await assert.rejects(bodyJSON(request('{')), { code: 'JSON' });
  assert.deepEqual(await bodyJSON(request('')), {});
  assert.deepEqual(await bodyJSON(request('{"path":"original.docx"}')), { path: 'original.docx' });
});

test('JSON requests enforce the byte limit across chunks before parsing', async () => {
  const text = '{"text":"ação"}';
  const bytes = Buffer.from(text);
  assert.deepEqual(await bodyJSON(request(text), bytes.length), { text: 'ação' });
  await assert.rejects(bodyJSON(Readable.from([bytes.subarray(0, 8), bytes.subarray(8)]), bytes.length - 1),
    { code: 'BODY_SIZE', status: 413 });
});

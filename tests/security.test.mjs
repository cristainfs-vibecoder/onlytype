import test from 'node:test';
import assert from 'node:assert/strict';
const security = await import('../server/security.mjs').catch(() => ({}));

test('callback authentication rejects a forged body despite a valid JWT', () => {
  assert.equal(typeof security.authenticateCallback, 'function');
  const body = { key: 'document-key', status: 6, url: 'http://127.0.0.1/cache/files/result.docx' };
  const token = security.sign({ payload: body }, 'secret');
  assert.deepEqual(security.authenticateCallback(body, `Bearer ${token}`, 'secret'), body);
  assert.throws(() => security.authenticateCallback({ ...body, status: 2 }, `Bearer ${token}`, 'secret'));
  assert.throws(() => security.authenticateCallback(body, `Bearer ${token}`, 'another-secret'));
  assert.throws(() => security.authenticateCallback(body, '', 'secret'));
});

test('only same-origin browser requests can operate local files', () => {
  assert.equal(typeof security.authorizeBrowser, 'function');
  const options = { origin: 'http://127.0.0.1:4319', secret: 'local-secret' };
  const request = { headers: { host: '127.0.0.1:4319', origin: 'http://127.0.0.1:4319', cookie: 'onlyoffice_local=local-secret' } };
  assert.doesNotThrow(() => security.authorizeBrowser(request, options));
  assert.throws(() => security.authorizeBrowser({ headers: { ...request.headers, origin: 'https://attacker.example' } }, options));
  assert.throws(() => security.authorizeBrowser({ headers: { ...request.headers, host: 'attacker.example' } }, options));
  assert.throws(() => security.authorizeBrowser({ headers: { host: request.headers.host } }, options));
});

test('Docs 10 callback purpose is validated without mistaking JWT metadata for document data', () => {
  const body = { key: 'document-key', status: 1, users: ['local'], actions: [{ type: 1, userid: 'local' }] };
  const token = security.sign({ ...body, operation: 'callback', iat: 1, exp: Date.now() / 1000 + 300 }, 'secret');
  assert.deepEqual(security.authenticateCallback({ ...body, token }, '', 'secret'), body);
  const wrongPurpose = security.sign({ ...body, operation: 'command' }, 'secret');
  assert.throws(() => security.authenticateCallback(body, `Bearer ${wrongPurpose}`, 'secret'));
});

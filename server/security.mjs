import { createHmac, timingSafeEqual } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { failure } from './files.mjs';

export function sameSecret(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string') return false;
  const left = Buffer.from(first);
  const right = Buffer.from(second);
  return left.length === right.length && timingSafeEqual(left, right);
}
export function sign(payload, secret) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${signature}`;
}
export function verify(token, secret) {
  try {
    const [header, body, signature, extra] = token.split('.');
    if (extra !== undefined || JSON.parse(Buffer.from(header, 'base64url')).alg !== 'HS256') throw new Error();
    const expected = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
    if (!sameSecret(signature, expected)) throw new Error();
    const decoded = JSON.parse(Buffer.from(body, 'base64url'));
    if (decoded.exp !== undefined && decoded.exp < Date.now() / 1000) throw new Error();
    return decoded;
  } catch { throw failure('UNAUTHORIZED', 'Invalid signature.', 401); }
}
export function authenticateCallback(body, authorization, secret) {
  const token = body.token || authorization?.replace(/^Bearer\s+/i, '');
  const decoded = verify(token || '', secret);
  if (decoded.operation !== undefined && decoded.operation !== 'callback') throw failure('UNAUTHORIZED', 'Token belongs to another operation.', 401);
  const payload = decoded.payload || decoded;
  const unsigned = { ...body };
  delete unsigned.token;
  const comparison = { ...payload };
  for (const name of ['iat', 'exp', 'nbf', 'iss', 'aud', 'operation']) delete comparison[name];
  if (!isDeepStrictEqual(comparison, unsigned)) throw failure('UNAUTHORIZED', 'Callback does not match the signature.', 401);
  return unsigned;
}
export function authorizeBrowser(request, { origin, secret, frameOrigin }) {
  if (request.headers.host !== new URL(origin).host ||
      (request.headers.origin && request.headers.origin !== origin && request.headers.origin !== frameOrigin) ||
      request.headers['sec-fetch-site'] === 'cross-site') {
    throw failure('FORBIDDEN', 'This operation requires the local interface.', 403);
  }
  const bearer = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  const cookie = request.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith('onlyoffice_local='))?.slice(17);
  if (!sameSecret(bearer || cookie, secret)) throw failure('UNAUTHORIZED', 'Open the local interface to continue.', 401);
}

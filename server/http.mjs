import { failure } from './files.mjs';

export async function bodyJSON(request, limit = 65536) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw failure('BODY_SIZE', 'Pedido muito grande.', 413);
    chunks.push(chunk);
  }
  try {
    const value = chunks.length ? JSON.parse(Buffer.concat(chunks)) : {};
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid request object');
    return value;
  }
  catch { throw failure('JSON', 'Pedido inválido.'); }
}

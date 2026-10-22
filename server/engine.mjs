import { sign } from './security.mjs';
import { failure } from './files.mjs';

export class Engine {
  constructor({ origin, secret }) { this.origin = new URL(origin).origin; this.secret = secret; }
  async info(key) {
    const payload = { c: 'info', key };
    const token = sign(payload, this.secret);
    try {
      const response = await fetch(`${this.origin}/coauthoring/CommandService.ashx`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...payload, token }), signal: AbortSignal.timeout(15000), redirect: 'error',
      });
      if (!response.ok) throw new Error('HTTP');
      const result = await response.json();
      if (!result || (result.key !== undefined && result.key !== key) || ![0, 1].includes(result.error)
        || (result.error === 0 && (!Array.isArray(result.users) || !result.users.every(user => typeof user === 'string')))) throw new Error('Protocol');
      return result;
    } catch {
      throw failure('ENGINE_PRESENCE', 'Não foi possível confirmar as sessões no motor. Mantenha o serviço em execução e tente novamente.', 503);
    }
  }
  async forceSave(key, ticket) {
    const payload = { c: 'forcesave', key, userdata: JSON.stringify(ticket) };
    const token = sign(payload, this.secret);
    const response = await fetch(`${this.origin}/coauthoring/CommandService.ashx`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...payload, token }), signal: AbortSignal.timeout(15000), redirect: 'error',
    });
    if (!response.ok) throw failure('ENGINE', 'O motor do editor não respondeu ao pedido de salvamento.', 503);
    const result = await response.json();
    if (![0, 4].includes(result.error)) throw failure('ENGINE', `O editor não conseguiu gerar o arquivo (código ${result.error}). Mantenha o documento aberto e tente novamente.`, 503);
    return result;
  }
  async thumbnail(url, key) {
    const payload = { async: false, filetype: 'dotx', outputtype: 'png', key, url, title: 'matrix.dotx',
      thumbnail: { aspect: 1, first: true, width: 420, height: 594 } };
    const response = await fetch(`${this.origin}/converter`, {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ token: sign(payload, this.secret) }), signal: AbortSignal.timeout(120000), redirect: 'error',
    });
    if (!response.ok) throw failure('PREVIEW', 'O motor não respondeu à geração da miniatura.', 503);
    const result = await response.json();
    if (result.error || result.endConvert !== true || !result.fileUrl) throw failure('PREVIEW', 'Não foi possível gerar a miniatura do modelo.', 503);
    return this.download(result.fileUrl, 2097152);
  }
  async download(url, maximum = 104857600) {
    const parsed = new URL(url);
    if (parsed.origin !== this.origin || !parsed.pathname.startsWith('/cache/files/') || parsed.username || parsed.password) {
      throw failure('DOWNLOAD_URL', 'O editor retornou um endereço de arquivo não permitido.');
    }
    const response = await fetch(parsed, { redirect: 'error', signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw failure('DOWNLOAD', 'Não foi possível receber a versão editada. O original foi preservado.', 503);
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > maximum) throw failure('TOO_LARGE', 'O arquivo retornado excede o limite permitido.');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
}

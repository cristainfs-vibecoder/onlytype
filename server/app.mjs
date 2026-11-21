import { layout } from './paths.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { readFile, mkdir, realpath, mkdtemp, rm } from 'node:fs/promises';
import { join, basename, dirname, extname } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { SessionStore } from './sessions.mjs';
import { Engine } from './engine.mjs';
import { Templates } from './templates.mjs';
import { styleEditorPlugin } from './style-editor.mjs';
import { FontFeatureCatalog } from './font-features.mjs';
import { AgentService } from './agent.mjs';
import { operations, MAX_RESPONSE } from '../shared/agent-contract.mjs';
import { sign, sameSecret, authenticateCallback, authorizeBrowser } from './security.mjs';
import { atomicWrite, readJSON, native, formats, failure, validateDocument } from './files.mjs';

const publicAssets = new Map([
  ['/app.mjs', 'text/javascript'],
  ['/document-session.mjs', 'text/javascript'],
  ['/document-workspace.mjs', 'text/javascript'],
  ['/agent-client.mjs', 'text/javascript'],
  ['/theme.js', 'text/javascript'],
  ['/style.css', 'text/css'],
  ['/dark.css', 'text/css'],
  ['/components/quill/design-system.css', 'text/css'],
  ['/components/quill/components.css', 'text/css'],
  ['/components/quill/icons.svg', 'image/svg+xml'],
  ['/components/quill/fonts/inter-latin-wght-normal.woff2', 'font/woff2'],
]);

async function bodyJSON(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 65536) throw failure('BODY_SIZE', 'Pedido muito grande.', 413);
    chunks.push(chunk);
  }
  try {
    const value = chunks.length ? JSON.parse(Buffer.concat(chunks)) : {};
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid request object');
    return value;
  }
  catch { throw failure('JSON', 'Pedido inválido.'); }
}
function json(response, data, status = 200) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

export async function createApp({ root, engineOrigin = `http://localhost:${layout.enginePort}`, jwtSecret, secret, bridgeOrigin, fonts, templatesFolder, engineRevision = '',
  revealFile = path => native('reveal', path) } = {}) {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const credentials = join(root, 'local.json');
  if (!secret) {
    try { secret = (await readJSON(credentials)).secret; }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      secret = randomBytes(32).toString('hex');
      await atomicWrite(credentials, JSON.stringify({ secret }));
    }
  }
  if (!secret || !jwtSecret) throw new Error('Segredos locais ausentes.');
  const engine = new Engine({ origin: engineOrigin, secret: jwtSecret });
  const fontFeatures = new FontFeatureCatalog();
  const refreshEditors = async session => {
    const key = session.key;
    const revision = session.presenceRevision || 0;
    const result = await engine.info(key);
    if (result.error === 1) await store.markEditorMissing(session.id, key, revision);
  };
  const store = new SessionStore({ root: join(root, 'sessions'), engineRevision, refreshEditors });
  await store.init();
  const agent = new AgentService({ root: join(root, 'agent'), store });
  await agent.init();
  const previewSources = new Map();
  const agentChannels = new Map();
  const templates = new Templates({ root: join(root, 'templates'), folder: templatesFolder, renderPreview: async source => {
    const key = randomUUID();
    const capability = randomBytes(32).toString('hex');
    previewSources.set(key, { source, capability });
    try { return await engine.thumbnail(`${bridgeOrigin}/preview-source/${key}?cap=${capability}`, key); }
    finally { previewSources.delete(key); }
  }, checkDestination: async path => {
    const destination = join(await realpath(dirname(path)), basename(path)).normalize('NFC');
    for (const session of store.sessions.values()) {
      if (session.closed && !store.status(session.id).pending && !session.inflight) continue;
      const parent = await realpath(dirname(session.path)).catch(() => null);
      if (parent && join(parent, basename(session.path)).normalize('NFC') === destination) {
        throw failure('CONFLICT', 'Este caminho pertence a uma sessão aberta ou com alterações pendentes. Feche-a após salvar ou escolha outro nome para o novo documento.', 409);
      }
    }
  } });
  let activeCreations = 0;
  const app = { origin: null, store, agent, server: null };
  const pendingSaves = new Map();
  const syncFonts = () => fonts?.ensure ? fonts.ensure() : fonts?.sync();
  async function save(id) {
    if (pendingSaves.has(id)) return pendingSaves.get(id);
    const operation = (async () => {
      const ticket = await store.beginSave(id);
      if (ticket.reused) return;
      const { key } = store.get(id);
      try {
        const result = await engine.forceSave(key, ticket);
        if (result.error === 4) {
          await store.noChanges(id, ticket);
          await agent.confirmCommitted(id).catch(error => console.error(`Registro da API não confirmado (${error.code || 'JOURNAL_FAILED'}); salvamento original preservado.`));
        }
      } catch (error) {
        await store.commandFailed(id, ticket, error, key);
        throw error;
      }
    })();
    pendingSaves.set(id, operation);
    try { return await operation; } finally { pendingSaves.delete(id); }
  }
  app.server = createServer(async (request, response) => {
    response.setHeader('cache-control', 'no-store');
    response.setHeader('x-content-type-options', 'nosniff');
    response.setHeader('referrer-policy', 'no-referrer');
    response.setHeader('x-frame-options', 'DENY');
    try {
      const url = new URL(request.url, app.origin);
      const parts = url.pathname.split('/').filter(Boolean);
      const hostAllowed = request.headers.host === new URL(app.origin).host;
      const bridgeHost = new URL(bridgeOrigin).host;
      if (parts[0] === 'preview-source') {
        if (!hostAllowed && request.headers.host !== bridgeHost) throw failure('HOST', 'Host não permitido.', 403);
        const pending = previewSources.get(parts[1]);
        if (request.method !== 'GET' || parts.length !== 2 || !pending || !sameSecret(url.searchParams.get('cap'), pending.capability)) {
          throw failure('CAPABILITY', 'Acesso de prévia inválido ou expirado.', 403);
        }
        response.writeHead(200, { 'content-type': 'application/octet-stream' });
        response.end(await readFile(pending.source));
        return;
      }
      if (parts[0] === 'bridge') {
        if (!hostAllowed && request.headers.host !== bridgeHost) throw failure('HOST', 'Host não permitido.', 403);
        const [, id, key, action] = parts;
        const session = store.get(id);
        if (session.key !== key || !sameSecret(url.searchParams.get('cap'), session.capability)) throw failure('CAPABILITY', 'Acesso de documento inválido.', 403);
        if (action === 'file' && request.method === 'GET') {
          response.writeHead(200, { 'content-type': 'application/octet-stream',
            'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(basename(session.path))}` });
          response.end(await readFile(join(store.directory(session), `source.${session.extension}`)));
          return;
        }
        if (action === 'callback' && request.method === 'POST') {
          const payload = authenticateCallback(await bodyJSON(request), request.headers.authorization, jwtSecret);
          try {
            const bytes = [2, 6].includes(payload.status) ? await engine.download(payload.url) : undefined;
            await store.accept(id, key, payload, bytes);
            await agent.confirmCommitted(id).catch(error => console.error(`Registro da API não confirmado (${error.code || 'JOURNAL_FAILED'}); salvamento original preservado.`));
            json(response, { error: 0 });
          } catch (error) {
            await store.commandFailed(id, session.inflight || { sequence: -1 }, error, key);
            json(response, { error: 1 });
          }
          return;
        }
        throw failure('NOT_FOUND', 'Recurso não encontrado.', 404);
      }
      if (!hostAllowed) throw failure('HOST', 'Use o endereço local do ONLYOFFICE.', 403);
      if (parts[0] === 'api' && parts[1] === 'agent' && parts[2] === 'v1') {
        agent.authorize(request, app.origin);
        const reply = (value, status = 200) => {
          if (Buffer.byteLength(JSON.stringify(value)) > MAX_RESPONSE) throw failure('RESULT_SIZE', 'Reduza o intervalo da consulta.', 413);
          json(response, value, status);
        };
        if (parts.length === 4 && parts[3] === 'documents' && request.method === 'GET') {
          const all = agent.documents(app.origin);
          const from = Math.max(0, Number(url.searchParams.get('from')) || 0);
          const limit = Math.max(1, Math.min(50, Number(url.searchParams.get('limit')) || 20));
          reply({ documents: all.slice(from, from + limit), total: all.length, next: from + limit < all.length ? from + limit : null }); return;
        }
        if (parts.length === 5 && parts[3] === 'documents' && parts[4] === 'open' && request.method === 'POST') {
          const requested = await bodyJSON(request);
          if (Object.keys(requested).some(key => key !== 'path')) throw failure('INVALID_ARGUMENT', 'Informe somente o caminho do arquivo.');
          await syncFonts();
          const session = await store.open(requested.path);
          reply({ ...store.status(session.id), url: `${app.origin}/?document=${session.id}`, ready: false }); return;
        }
        if (parts.length === 6 && parts[3] === 'documents') {
          const id = parts[4], action = parts[5];
          if (action === 'capabilities' && request.method === 'GET') {
            reply(agent.capabilities(id)); return;
          }
          if (action === 'queries' && request.method === 'POST') { reply(await agent.query(id, await bodyJSON(request))); return; }
          if (action === 'commands' && request.method === 'POST') { reply(await agent.submit(id, await bodyJSON(request), request.headers['idempotency-key']), 202); return; }
        }
        if (parts[3] === 'commands' && parts[4]) {
          if (parts.length === 5 && request.method === 'GET') {
            reply(url.searchParams.get('wait') === 'true' ? await agent.wait(parts[4]) : agent.command(parts[4])); return;
          }
          if (parts.length === 6 && parts[5] === 'save' && request.method === 'POST') { await bodyJSON(request); reply(await agent.resumeSave(parts[4]), 202); return; }
        }
        throw failure('NOT_FOUND', 'Recurso não encontrado.', 404);
      }
      if (url.pathname === '/api/font-features' && request.method === 'GET') {
        if (request.headers.origin === engine.origin) {
          response.setHeader('access-control-allow-origin', engine.origin);
          response.setHeader('access-control-allow-credentials', 'true');
          response.setHeader('vary', 'Origin');
        }
        authorizeBrowser(request, { origin: app.origin, secret, frameOrigin: engine.origin });
        json(response, await fontFeatures.get(url.searchParams, fonts?.state?.revision || ''));
        return;
      }
      if (url.pathname === '/api/health' && request.method === 'GET') {
        json(response, { app: layout.healthIdentity, ready: true, fonts: fonts?.state });
        return;
      }
      if (url.pathname === '/' && request.method === 'GET') {
        if (request.headers.origin && request.headers.origin !== app.origin) throw failure('ORIGIN', 'Origem não permitida.', 403);
        response.setHeader('set-cookie', `onlyoffice_local=${secret}; HttpOnly; SameSite=Strict; Path=/`);
        response.setHeader('content-security-policy', `default-src 'self'; script-src 'self' ${engine.origin}; style-src 'self' 'unsafe-inline'; frame-src ${engine.origin}; connect-src 'self' ${engine.origin}; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`);
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        response.end(await readFile(new URL('../public/index.html', import.meta.url)));
        return;
      }
      if (publicAssets.has(url.pathname) && request.method === 'GET') {
        response.writeHead(200, { 'content-type': publicAssets.get(url.pathname) });
        response.end(await readFile(new URL(`../public${url.pathname}`, import.meta.url)));
        return;
      }
      authorizeBrowser(request, { origin: app.origin, secret });
      if (url.pathname === '/api/agent-internal/events' && request.method === 'GET') {
        const id = request.headers['x-onlyoffice-channel'];
        if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id)) throw failure('INVALID_CHANNEL', 'Canal de edição inválido.');
        if (agentChannels.has(id)) throw failure('CHANNEL_CONNECTED', 'Este canal já está conectado.', 409);
        const editors = new Map();
        const send = (editorId, job) => response.write(`data: ${JSON.stringify({ editorId, job })}\n\n`);
        agentChannels.set(id, { editors, send });
        response.writeHead(200, { 'content-type': 'text/event-stream', 'connection': 'keep-alive' });
        response.write(': connected\n\n');
        const heartbeat = setInterval(() => response.write(': keepalive\n\n'), 25000);
        heartbeat.unref();
        response.on('close', () => {
          clearInterval(heartbeat);
          agentChannels.delete(id);
          for (const disconnect of editors.values()) void disconnect();
        });
        return;
      }
      if (parts[0] === 'api' && parts[1] === 'agent-internal' && parts[2] === 'executors' && parts.length === 5) {
        const editorId = parts[3], token = request.headers['x-onlyoffice-executor'];
        const executor = agent.editor(editorId, token || '');
        if (parts[4] === 'ready' && request.method === 'POST') {
          const body = await bodyJSON(request);
          if (!Array.isArray(body.capabilities) || body.capabilities.length > 100 || body.capabilities.some(name => !Object.hasOwn(operations, name))) throw failure('INVALID_ARGUMENT', 'Capacidades inválidas.');
          const channel = agentChannels.get(request.headers['x-onlyoffice-channel']);
          if (!channel) throw failure('CHANNEL_OFFLINE', 'O canal de edição não está conectado.', 409);
          const disconnect = agent.connect(editorId, token, job => channel.send(editorId, job));
          executor.capabilities = body.capabilities;
          channel.editors.set(editorId, disconnect);
          json(response, { ready: true }); return;
        }
        if (parts[4] === 'disconnect' && request.method === 'POST') {
          const channel = agentChannels.get(request.headers['x-onlyoffice-channel']);
          const disconnect = channel?.editors.get(editorId);
          if (!disconnect) throw failure('CHANNEL_OFFLINE', 'O editor não está conectado a este canal.', 409);
          channel.editors.delete(editorId);
          await disconnect();
          json(response, { disconnected: true }); return;
        }
        if (parts[4] === 'results' && request.method === 'POST') { await agent.result(editorId, token, await bodyJSON(request)); json(response, { accepted: true }); return; }
        throw failure('NOT_FOUND', 'Recurso não encontrado.', 404);
      }
      if (url.pathname === '/api/open' && request.method === 'POST') {
        const { path } = await bodyJSON(request);
        await syncFonts();
        const session = await store.open(path);
        json(response, { ...store.status(session.id), url: `${app.origin}/?document=${session.id}` });
        return;
      }
      if (url.pathname === '/api/choose' && request.method === 'POST') {
        const chosen = await native('choose');
        if (!chosen.path) { json(response, { cancelled: true }); return; }
        await syncFonts();
        const session = await store.open(chosen.path);
        json(response, { ...store.status(session.id), url: `${app.origin}/?document=${session.id}` });
        return;
      }
      if (url.pathname === '/api/shutdown' && request.method === 'POST') {
        const checkBackgroundWork = () => {
          if (templates.previewing.size) throw failure('PREVIEW_ACTIVE', 'Aguarde a geração das miniaturas antes de parar o serviço.', 409);
          if (activeCreations) throw failure('TEMPLATE_ACTIVE', 'Conclua ou cancele a criação do documento antes de parar o serviço.', 409);
          if (fonts?.state.syncing) throw failure('FONT_SYNC_ACTIVE', 'Aguarde a sincronização das fontes antes de parar o serviço.', 409);
        };
        checkBackgroundWork();
        const unsaved = [...store.sessions.values()].some(session => store.status(session.id).pending || session.inflight);
        if (unsaved) throw failure('UNSAVED', 'Há alterações pendentes. Salve os originais antes de parar o serviço.', 409);
        for (const session of store.sessions.values()) {
          if (!session.closed || session.activeEditors > 0) await refreshEditors(session);
        }
        checkBackgroundWork();
        if ([...store.sessions.values()].some(session => session.activeEditors > 0)) throw failure('EDITOR_OPEN', 'Feche os documentos no editor antes de parar ou alterar o motor.', 409);
        if ([...store.sessions.values()].some(session => !session.closed)) throw failure('EDITOR_FINISHING', 'Aguarde o editor concluir os salvamentos antes de parar o serviço.', 409);
        if ([...store.sessions.values()].some(session => store.status(session.id).pending || session.inflight)) throw failure('UNSAVED', 'Há alterações pendentes. Salve os originais antes de parar o serviço.', 409);
        json(response, { stopped: true });
        app.server.close();
        return;
      }
      if (url.pathname === '/api/templates' && request.method === 'GET') {
        json(response, await templates.list(url.searchParams.get('directory') || ''));
        return;
      }
      if (url.pathname === '/api/templates/folder' && request.method === 'POST') {
        const requested = await bodyJSON(request);
        const chosen = requested.path === undefined ? await native('choose-folder') : requested;
        json(response, chosen.path ? await templates.setTemplateFolder(chosen.path) : { cancelled: true });
        return;
      }
      if (url.pathname === '/api/templates/preview' && request.method === 'GET') {
        await syncFonts();
        const bytes = await templates.preview(url.searchParams.get('id'), fonts?.state?.revision || '');
        response.writeHead(200, { 'content-type': 'image/png', 'content-length': bytes.length });
        response.end(bytes);
        return;
      }
      if (url.pathname === '/api/work-folder' && request.method === 'POST') {
        const requested = await bodyJSON(request);
        const chosen = requested.path === undefined ? await native('choose-folder') : requested;
        json(response, chosen.path ? await templates.setWorkFolder(chosen.path) : { cancelled: true });
        return;
      }
      if (url.pathname === '/api/templates/edit' && request.method === 'POST') {
        const requested = await bodyJSON(request);
        const matrix = await templates.matrix(requested.id);
        await syncFonts();
        const session = await store.open(matrix.path);
        json(response, { ...store.status(session.id), url: `${app.origin}/?document=${session.id}` });
        return;
      }
      if (url.pathname === '/api/templates/create' && request.method === 'POST') {
        activeCreations += 1;
        try {
          const requested = await bodyJSON(request);
          await syncFonts();
          const created = await templates.create(requested);
          if (created.cancelled) { json(response, created); return; }
          try {
            const session = await store.open(created.path);
            if (store.status(session.id).error) throw new Error(store.status(session.id).error.message);
            json(response, { ...store.status(session.id), url: `${app.origin}/?document=${session.id}` });
          } catch (error) {
            throw failure('CREATED', `O documento foi criado em ${created.path}, mas não pôde ser aberto: ${error.message}`);
          }
        } finally { activeCreations -= 1; }
        return;
      }
      if (parts[0] !== 'api' || parts[1] !== 'documents' || !parts[2]) throw failure('NOT_FOUND', 'Recurso não encontrado.', 404);
      const id = parts[2];
      const action = parts[3];
      if (action === 'reveal' && request.method === 'POST') {
        await revealFile(store.get(id).path);
        json(response, { revealed: true });
        return;
      }
      if (action === 'state' && request.method === 'GET') { json(response, store.status(id)); return; }
      if (action === 'export' && parts.length === 4 && request.method === 'POST') {
        const session = store.get(id);
        const { format, url: raw } = await bodyJSON(request);
        const formats = { docx: 'docx', dotx: 'docx', xlsx: 'xlsx', pptx: 'pptx' };
        const error = () => failure('DOWNLOAD_URL', 'O editor retornou um endereço de download inválido.');
        let generated;
        try { generated = new URL(raw); } catch { throw error(); }
        const path = generated.pathname.split('/');
        const key = path[4];
        const nativeOutput = path[5] === 'output.' + format;
        const originalPdf = session.extension === 'pdf' && format === 'pdf' && path[5] === 'origin.pdf';
        if (typeof format !== 'string' || !(format === 'pdf' || formats[session.extension] === format) || generated.origin !== engine.origin ||
            generated.username || generated.password || generated.hash || path[1] !== 'cache' || path[2] !== 'files' ||
            path[3] !== 'data' || !(key === session.key || key?.startsWith(session.key + '_')) ||
            !(nativeOutput || originalPdf) || path.length !== 7) throw error();
        const folder = dirname(session.path);
        const resolvedFolder = await realpath(folder).catch(() => null);
        if (!resolvedFolder || resolvedFolder.normalize('NFC').replace(/^\/private\/(tmp|var)\//, '/$1/') !==
            folder.normalize('NFC').replace(/^\/private\/(tmp|var)\//, '/$1/')) {
          throw failure('EXPORT_FOLDER', 'A pasta do documento foi movida ou está indisponível.', 409);
        }
        const title = basename(session.path, extname(session.path));
        const directory = await mkdtemp(join(tmpdir(), 'onlyoffice-export-'));
        const source = join(directory, 'export.' + format);
        try {
          await atomicWrite(source, await engine.download(generated.href));
          await validateDocument(source, format);
          for (let index = 0; index < 100; index++) {
            const filename = title + (index ? ` (${index})` : '') + '.' + format;
            const destination = join(folder, filename);
            try {
              await native('copy', destination, source);
              json(response, { filename, path: destination });
              return;
            } catch (error) {
              if (error.code !== 'EXISTS' && await realpath(destination).catch(() => null) === null) throw error;
            }
          }
          throw failure('EXISTS', 'Não há um nome de cópia livre na pasta do documento.', 409);
        } finally { await rm(directory, { recursive: true, force: true }); }
      }
      if (action === 'desktop' && parts.length === 4 && request.method === 'POST') {
        const session = store.get(id);
        const bundleId = process.env.ONLYOFFICE_FLAVOR === 'test' ? 'local.onlyoffice.desktop.test' : 'local.onlyoffice.desktop';
        await promisify(execFile)('/usr/bin/open', ['-b', bundleId, session.path], { timeout: 15000 })
          .catch(() => { throw failure('DESKTOP_OPEN', 'Não foi possível abrir este documento no app do Mac.', 503); });
        json(response, { opened: true });
        return;
      }
      if (action === 'config' && request.method === 'GET') {
        await syncFonts();
        const current = store.get(id);
        const previousKey = url.searchParams.get('refresh');
        if (previousKey === current.key && !current.closed && !store.status(id).pending && !current.inflight && !current.error) {
          await refreshEditors(current);
        }
        const revisionChanged = engineRevision && current.engineRevision !== engineRevision;
        const session = !revisionChanged && (store.status(id).pending || current.error) ? current : await store.open(current.path);
        if (previousKey === session.key) throw failure('EDITOR_FINISHING', 'Aguarde o editor concluir a sessão anterior.', 409);
        const base = `${bridgeOrigin}/bridge/${session.id}/${session.key}`;
        const suffix = `?cap=${session.capability}`;
        const config = { documentType: formats[session.extension], type: 'desktop', width: '100%', height: '100%',
          document: { fileType: session.extension, key: session.key, title: basename(session.path), url: `${base}/file${suffix}`,
            permissions: { edit: true, download: true, print: true, review: true } },
          editorConfig: { callbackUrl: `${base}/callback${suffix}`, lang: 'pt', mode: 'edit',
            user: { id: 'local', name: 'Usuário local' },
            customization: { uiTheme: url.searchParams.get('theme') === 'light' ? 'theme-white' : 'theme-dark', ...(formats[session.extension] === 'word' ? { unit: 'pt' } : {}),
              compactHeader: true, toolbarHideFileName: true, autosave: true, forcesave: false, feedback: false,
              goback: { url: app.origin, text: 'Arquivos locais', requestClose: true } } } };
        const stylePlugin = await styleEditorPlugin(root, session, engine.origin);
        if (stylePlugin) config.editorConfig.plugins = stylePlugin;
        const automation = await agent.plugin(session, app.origin, engine.origin);
        if (automation) {
          const existing = config.editorConfig.plugins || {};
          config.editorConfig.plugins = { ...existing,
            pluginsData: [...(existing.pluginsData || []), ...automation.config.pluginsData],
            autostart: [...(existing.autostart || []), ...automation.config.autostart],
            options: { ...(existing.options || {}), ...automation.config.options },
          };
        }
        config.token = sign(config, jwtSecret);
        json(response, { config, state: store.status(id), engineOrigin: engine.origin, ...(automation ? { automation: automation.bootstrap } : {}) });
        return;
      }
      if (action === 'dirty' && request.method === 'POST') { json(response, await store.dirty(id)); return; }
      if (action === 'discard' && request.method === 'POST' && parts.length === 4) {
        const { key, version } = await bodyJSON(request);
        json(response, await store.discard(id, key, version));
        return;
      }
      if (action === 'save' && request.method === 'POST') { await save(id); json(response, store.status(id)); return; }
      if (action === 'recover' && request.method === 'POST') {
        const session = store.get(id);
        store.recoveryPath(id);
        const requested = await bodyJSON(request);
        const chosen = requested.path ? { path: requested.path } : await native('choose-copy', `Recuperação - ${basename(session.path)}`);
        if (!chosen.path) { json(response, { cancelled: true }); return; }
        try {
          const result = await store.copyRecovery(id, chosen.path);
          json(response, { path: result.path, state: result.state });
        } catch (error) {
          if (error.code !== 'RECOVERY_INVALID') throw error;
          json(response, { error: error.code, message: error.message, path: chosen.path }, error.status);
        }
        return;
      }
      throw failure('NOT_FOUND', 'Recurso não encontrado.', 404);
    } catch (error) {
      if (response.headersSent) { response.destroy(); return; }
      json(response, { error: error.code || 'INTERNAL', message: error.message || 'Falha local.' }, error.status || 500);
    }
  });
  app.server.requestTimeout = 180000;
  app.server.on('close', () => agent.close());
  app.listen = async (port = layout.bridgePort) => {
    await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(port, '127.0.0.1', resolve);
    });
    app.origin = `http://localhost:${app.server.address().port}`;
    bridgeOrigin ||= `http://host.docker.internal:${app.server.address().port}`;
    return app.origin;
  };
  return app;
}

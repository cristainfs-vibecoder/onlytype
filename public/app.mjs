const element = id => document.getElementById(id);
const id = new URL(location.href).searchParams.get('document');
document.body.classList.toggle('is-editor', Boolean(id));
let state;
let editor;
let documentReady = false;
let recoveryCopied = false;
let cacheDirty = false;
let changes = Promise.resolve();
let saving;
let saveTimer;
let connectionError = false;
let unregisteredChanges = false;
let revealError = '';
let reopenError = '';
let editorOrigin;
let pdfExportStatus;
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

function message(text = '') {
  element('message').textContent = text;
  element('message').hidden = !text;
  document.body.classList.toggle('has-message', Boolean(text));
}
async function api(path, body) {
  const operation = path.split('?')[0].split('/').at(-1);
  const timeout = ['config', 'state', 'dirty', 'save'].includes(operation) ? 20000 : path === 'open' ? 120000 : null;
  const signal = timeout ? AbortSignal.timeout(timeout) : undefined;
  try {
    const response = await fetch(`/api/${path}`, {
      signal, ...(body === undefined ? {} : {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      }),
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.message || 'Falha no serviço local.'), { code: result.error });
    return result;
  } catch (error) {
    if (signal?.aborted) throw new Error('O serviço local demorou a responder. Tente novamente.');
    throw error;
  }
}
function status(text, kind) {
  element('status').textContent = text;
  element('save-status').title = text;
  element('save-status').dataset.state = kind;
}
function render(next) {
  state = next;
  element('reveal').hidden = false;
  element('recover').hidden = !(state.error && state.recovery);
  if (state.error) {
    status('Original não gravado', 'error');
    message(`${state.error.message}${state.recovery ? '\nA versão editada está preservada neste Mac. Use Salvar cópia de recuperação.' : ''}`);
  } else {
    if (!connectionError) message(reopenError || revealError ||
      (pdfExportStatus === 'failed' ? 'Não foi possível preparar o PDF. Tente exportar novamente.' : ''));
    status(cacheDirty ? 'Enviando alterações ao editor…' : state.saving ? 'Gravando no original…' : state.pending ? 'Alterações ainda não gravadas no original' : state.lastSavedAt ? 'Salvo no arquivo original' : 'Arquivo original conectado',
      cacheDirty || state.saving || state.pending ? 'pending' : 'saved');
  }
}
async function refresh() { render(await api(`documents/${id}/state`)); }
function registerChanges() {
  recoveryCopied = false;
  unregisteredChanges = true;
  changes = changes.catch(() => {}).then(() => api(`documents/${id}/dirty`, {})).then(next => {
    unregisteredChanges = false;
    render(next);
    return next;
  });
  changes.catch(error => message(error.message));
  return changes;
}
async function saveOriginal() {
  if (!id) return;
  if (saving) return saving;
  saving = (async () => {
    element('save').disabled = true;
    try {
      const deadline = Date.now() + 60000;
      do {
        while (cacheDirty && Date.now() < deadline) await delay(150);
        if (cacheDirty) throw new Error('O editor ainda não confirmou o envio das últimas alterações. Mantenha o documento aberto e tente novamente.');
        if (unregisteredChanges) registerChanges();
        await changes;
        render(await api(`documents/${id}/save`, {}));
        do {
          if (state.error) throw new Error(state.error.message);
          if (!state.saving) {
            if (!state.pending && !cacheDirty && !unregisteredChanges) return;
            break;
          }
          await delay(500);
          await refresh();
        } while (Date.now() < deadline);
      } while (Date.now() < deadline);
      throw new Error('A gravação ainda não foi confirmada. Mantenha o documento aberto; suas alterações não foram descartadas.');
    } finally { element('save').disabled = false; }
  })();
  try { await saving; } finally { saving = null; }
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (cacheDirty || unregisteredChanges || state?.pending || state?.saving) {
      return saveOriginal().catch(error => message(error.message));
    }
  }, 2000);
}
function closeReady() {
  if (!id) return true;
  if (!state) return Boolean(reopenError && !editor);
  return Boolean(documentReady || recoveryCopied || reopenError);
}
async function prepareToLeave() {
  if (pdfExportStatus === 'waiting') throw new Error('Aguarde a exportação do PDF antes de fechar.');
  if (templateBusy) throw new Error('Conclua ou cancele a operação de arquivo antes de encerrar.');
  if (!closeReady()) throw new Error('Aguarde o documento terminar de abrir antes de encerrar.');
  if (id && (cacheDirty || unregisteredChanges || saving || state?.pending || state?.saving)) await saveOriginal();
  if (state?.error && !recoveryCopied) throw new Error(state.error.message);
  if (state?.pending || state?.saving || cacheDirty || unregisteredChanges) throw new Error('Há alterações pendentes. Salve o original ou uma cópia de recuperação antes de sair.');
}
async function leave() {
  if (choosing) throw new Error('Conclua ou cancele a abertura do arquivo antes de sair.');
  await prepareToLeave();
  editor?.destroyEditor();
  location.href = '/';
}
function openResult(opened) {
  if (!opened.url) return;
  const desktop = window.webkit?.messageHandlers?.desktopOpen;
  if (desktop) desktop.postMessage({ url: opened.url, title: opened.title });
  else location.href = opened.url;
}
let choosing = false;
async function choose() {
  if (choosing || templateBusy) return;
  choosing = true;
  element('open').disabled = true;
  element('choose').disabled = true;
  try {
    if (!window.webkit?.messageHandlers?.desktopOpen && id && (cacheDirty || state?.pending || state?.saving)) await saveOriginal();
    openResult(await api('choose', {}));
  } finally {
    choosing = false;
    element('open').disabled = false;
    element('choose').disabled = false;
  }
}
function action(operation) { return () => operation().catch(error => message(error.message)); }
element('home').onclick = action(leave);
element('open').onclick = action(choose);
element('choose').onclick = action(choose);
element('save').onclick = action(saveOriginal);
element('reveal').onclick = action(async () => {
  element('reveal').disabled = true;
  try { await api(`documents/${id}/reveal`, {}); revealError = ''; render(state); }
  catch (error) { revealError = error.message; throw error; }
  finally { element('reveal').disabled = false; }
});
element('recover').onclick = action(async () => {
  const deadline = Date.now() + 60000;
  while (cacheDirty && Date.now() < deadline) await delay(150);
  if (cacheDirty) throw new Error('Aguarde o editor enviar as últimas alterações antes de salvar a recuperação.');
  if (unregisteredChanges) registerChanges();
  await changes;
  await refresh();
  if (state.recoveryVersion < state.version || state.saving) await api(`documents/${id}/save`, {});
  do {
    await refresh();
    if (state.recoveryVersion >= state.version && !state.saving) break;
    await delay(500);
  } while (Date.now() < deadline);
  if (state.recoveryVersion < state.version || state.saving) throw new Error('Ainda não foi possível obter todas as alterações. Mantenha o editor aberto e tente novamente.');
  const copied = await api(`documents/${id}/recover`, {});
  if (copied.path) {
    if (!cacheDirty && !unregisteredChanges && copied.state?.version >= state.version) {
      recoveryCopied = true;
      render(copied.state);
    }
    message(`Cópia de recuperação salva em:\n${copied.path}\nO original foi preservado.`);
  }
});
element('path-form').onsubmit = async event => {
  event.preventDefault();
  if (choosing || templateBusy) return;
  choosing = true;
  try { openResult(await api('open', { path: element('file-path').value.trim() })); }
  catch (error) { message(error.message); }
  finally { choosing = false; }
};
function closePath() {
  element('path-panel').hidden = true;
  element('toggle-path').setAttribute('aria-expanded', 'false');
  element('toggle-path').focus();
}
element('toggle-path').onclick = () => {
  if (!element('path-panel').hidden) { closePath(); return; }
  element('path-panel').hidden = false;
  element('toggle-path').setAttribute('aria-expanded', 'true');
  element('file-path').focus();
};
element('path-form').onkeydown = event => {
  if (event.key === 'Escape') { event.preventDefault(); closePath(); }
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('ui-icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `/components/quill/icons.svg#${name}`);
  svg.append(use);
  return svg;
}
function folderButton(name, directory, current = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'folder-card';
  button.style.setProperty('--folder-depth', directory.split('/').length - 1);
  button.title = name;
  const label = document.createElement('span');
  label.textContent = name;
  button.append(icon('folder'), label);
  button.setAttribute('aria-label', `Abrir pasta ${name}`);
  if (current) button.setAttribute('aria-current', 'page');
  button.onclick = () => browseTemplates(directory);
  return button;
}
let templateBusy = false;
let templateDirectory = '';
let templateRootFolders = [];
function templateButtons(disabled) {
  templateBusy = disabled;
  for (const button of document.querySelectorAll('#welcome button, .home-actions button, #path-panel button, header #open')) button.disabled = disabled;
}
async function browseTemplates(directory, refreshRoot = false) {
  if (templateBusy) return;
  const focusArea = document.activeElement?.closest('#template-breadcrumbs, .folder-navigation');
  templateButtons(true);
  try {
    if (refreshRoot && directory) templateRootFolders = (await api('templates?directory=')).folders;
    try { await loadTemplates(directory); }
    catch (error) {
      if (!refreshRoot || !directory || !['ENOENT', 'ENOTDIR', 'PATH'].includes(error.code)) throw error;
      await loadTemplates('');
    }
  }
  catch (error) { element('template-status').textContent = `Não foi possível ler os modelos: ${error.message}`; }
  finally {
    templateButtons(false);
    if (focusArea && document.activeElement === document.body) {
      const navigation = focusArea.id === 'template-breadcrumbs' ? element('template-breadcrumbs') : element('template-folders');
      (navigation.querySelector('[aria-current]') || element('template-root')).focus();
    }
  }
}
async function loadTemplates(directory = templateDirectory) {
  const catalog = await api(`templates?directory=${encodeURIComponent(directory)}`);
  templateDirectory = catalog.directory;
  if (!catalog.directory) templateRootFolders = catalog.folders;
  element('work-folder-path').textContent = catalog.workFolder ? catalog.workFolder.split('/').filter(Boolean).pop() || '/' : '';
  element('work-folder-path').hidden = !catalog.workFolder;
  element('work-folder-path').title = catalog.workFolder || '';
  const root = element('template-root');
  const rootName = catalog.folder.split('/').filter(Boolean).pop() || '/';
  const rootLabel = document.createElement('span');
  rootLabel.textContent = rootName;
  root.replaceChildren(icon('folder'), rootLabel, icon('chevron'));
  root.title = catalog.folder;
  if (!catalog.directory) root.setAttribute('aria-current', 'page');
  else root.removeAttribute('aria-current');
  const breadcrumbs = element('template-breadcrumbs');
  breadcrumbs.replaceChildren();
  const segments = [{ name: rootName, directory: '' }];
  if (catalog.directory) {
    const parts = catalog.directory.split('/');
    parts.forEach((name, index) => segments.push({ name, directory: parts.slice(0, index + 1).join('/') }));
  }
  for (const segment of segments) {
    if (breadcrumbs.childElementCount) breadcrumbs.append(document.createTextNode(' / '));
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = segment.name;
    if (segment.directory === catalog.directory) button.setAttribute('aria-current', 'page');
    button.onclick = () => browseTemplates(segment.directory);
    breadcrumbs.append(button);
  }
  const folders = element('template-folders');
  folders.replaceChildren();
  for (const folder of templateRootFolders) {
    folders.append(folderButton(folder.name, folder.id, folder.id === catalog.directory));
    if (catalog.directory === folder.id || catalog.directory.startsWith(`${folder.id}/`)) {
      const children = document.createElement('div');
      children.className = 'folder-children';
      for (const segment of segments.slice(2)) {
        children.append(folderButton(segment.name, segment.directory, segment.directory === catalog.directory));
      }
      for (const child of catalog.folders) children.append(folderButton(child.name, child.id));
      folders.append(children);
    }
  }
  element('template-list').replaceChildren();
  for (const template of catalog.templates) {
    const card = document.createElement('div');
    card.className = 'template-item';
    const button = document.createElement('button');
    button.className = 'template-card';
    button.type = 'button';
    button.setAttribute('aria-label', `Criar documento com o modelo ${template.name}`);
    const preview = document.createElement('div');
    preview.className = 'preview-frame';
    const placeholder = document.createElement('span');
    placeholder.append(icon('document'));
    const loadingLabel = document.createElement('span');
    loadingLabel.className = 'ui-sr-only';
    loadingLabel.textContent = 'Carregando prévia…';
    placeholder.append(loadingLabel);
    const image = document.createElement('img');
    image.className = 'template-preview loading';
    image.alt = `Prévia do modelo ${template.name}`;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.onload = () => { image.classList.remove('loading'); placeholder.hidden = true; };
    image.onerror = () => { image.hidden = true; loadingLabel.textContent = 'Prévia indisponível'; button.title = 'Prévia indisponível'; preview.classList.add('unavailable'); };
    image.src = `/api/templates/preview?id=${encodeURIComponent(template.id)}`;
    preview.append(image, placeholder);
    const name = document.createElement('strong');
    name.textContent = template.name;
    button.append(preview, name);
    button.onclick = async () => {
      if (templateBusy) return;
      templateButtons(true);
      element('template-status').textContent = 'Confirme o nome e o destino na janela do Mac…';
      try {
        const created = await api('templates/create', { id: template.id });
        if (created.url) openResult(created);
        else element('template-status').textContent = 'Criação cancelada. Nenhum documento foi criado.';
      } catch (error) { element('template-status').textContent = error.message; }
      finally { templateButtons(false); }
    };
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'icon-button template-edit';
    edit.title = `Editar modelo ${template.name}`;
    edit.setAttribute('aria-label', edit.title);
    edit.append(icon('pencil'));
    edit.onclick = async () => {
      if (templateBusy) return;
      templateButtons(true);
      element('template-status').textContent = 'Abrindo o modelo original para edição…';
      try {
        const opened = await api('templates/edit', { id: template.id });
        openResult(opened);
      } catch (error) { element('template-status').textContent = error.message; }
      finally { templateButtons(false); }
    };
    card.append(button, edit);
    element('template-list').append(card);
  }
  element('template-status').textContent = catalog.templates.length ? '' : 'Nenhum modelo DOTX encontrado na pasta.';
}
element('template-root').onclick = () => browseTemplates('');
element('refresh-templates').onclick = () => browseTemplates(templateDirectory, true);
element('choose-template-folder').onclick = async () => {
  if (templateBusy) return;
  templateButtons(true);
  try {
    const chosen = await api('templates/folder', {});
    if (!chosen.cancelled) await loadTemplates('');
  }
  catch (error) { element('template-status').textContent = error.message; }
  finally { templateButtons(false); }
};
element('choose-work-folder').onclick = async () => {
  if (templateBusy) return;
  templateButtons(true);
  try { await api('work-folder', {}); await loadTemplates(); }
  catch (error) { element('template-status').textContent = error.message; }
  finally { templateButtons(false); }
};
window.addEventListener('beforeunload', event => {
  if (cacheDirty || unregisteredChanges || state?.pending || state?.saving) { event.preventDefault(); event.returnValue = ''; }
});
window.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && id) {
    event.preventDefault();
    saveOriginal().catch(error => message(error.message));
  }
});
window.addEventListener('message', event => {
  if (event.data?.type !== 'onlyoffice-pdf-export' || event.origin !== editorOrigin ||
      event.source !== element('workspace').querySelector('iframe')?.contentWindow ||
      !['waiting', 'ready', 'failed'].includes(event.data.status)) return;
  pdfExportStatus = event.data.status;
  render(state);
});

window.onlyofficeDesktop = Object.freeze({
  getCloseState: () => ({
    ready: closeReady(),
    pending: Boolean(cacheDirty || unregisteredChanges || saving || state?.pending || state?.saving || state?.error && !recoveryCopied),
    busy: templateBusy || choosing || pdfExportStatus === 'waiting',
  }),
  prepareToQuit: prepareToLeave,
  openDocument: path => api('open', { path }),
  chooseDocument: action(choose),
});
window.webkit?.messageHandlers?.desktopReady?.postMessage(null);

if (!id) {
  try { await loadTemplates(); }
  catch (error) { element('template-status').textContent = `Não foi possível ler os modelos: ${error.message}`; }
} else {
  try {
    const configured = await api(`documents/${id}/config`);
    let automation;
    let reopening = false;
    const canReopen = () => !documentReady && !cacheDirty && !unregisteredChanges && !saving &&
      !state.pending && !state.saving && !state.error;
    const initializeEditor = async ({ config, engineOrigin, automation: bootstrap }) => {
      editorOrigin = new URL(engineOrigin).origin;
      let refreshing = false;
      if (bootstrap) {
        const { createAgentClient } = await import('./agent-client.mjs');
        automation = createAgentClient({ bootstrap, engineOrigin, registerChanges, saveOriginal, onError: error => message(error.message) });
      }
      const refreshVersion = async () => {
        if (refreshing) return;
        if (!canReopen()) {
          throw new Error('A versão do arquivo mudou. Preserve as alterações antes de reabrir.');
        }
        if (reopening) throw new Error('Não foi possível confirmar a versão atual. Feche a aba e tente abrir novamente.');
        refreshing = true;
        reopening = true;
        const deadline = Date.now() + 8000;
        let fresh;
        while (!fresh) {
          try { fresh = await api(`documents/${id}/config?refresh=${encodeURIComponent(config.document.key)}`); }
          catch (error) {
            if (error.code !== 'EDITOR_FINISHING' || Date.now() >= deadline) throw error;
            await delay(500);
          }
        }
        if (documentReady) return;
        if (!canReopen()) throw new Error('A versão do arquivo mudou. Preserve as alterações antes de reabrir.');
        automation?.dispose();
        automation = undefined;
        editor.destroyEditor();
        render(fresh.state);
        await initializeEditor(fresh);
      };
      config.events = {
        onDocumentStateChange: event => {
          cacheDirty = event.data === true;
          if (cacheDirty) registerChanges();
          else if (state.pending) scheduleSave();
          render(state);
        },
        onDocumentReady: () => { documentReady = true; reopenError = ''; automation?.start(); if (state.pending) scheduleSave(); },
        onRequestClose: action(leave),
        onRequestRefreshFile: () => refreshVersion().catch(error => {
          reopenError = error.message;
          message(reopenError);
        }),
        onError: event => {
          const detail = `O editor informou um erro: ${event.data?.errorDescription || event.data?.errorCode || 'verifique a conexão local'}. O original foi preservado.`;
          // The native editor reports critical errors here and sends warnings separately.
          if (!documentReady) reopenError = detail;
          message(detail);
        },
      };
      editor = new DocsAPI.DocEditor('editor', config);
    };
    render(configured.state);
    element('welcome').hidden = true;
    element('workspace').hidden = false;
    element('save').hidden = false;
    const script = document.createElement('script');
    script.src = `${configured.engineOrigin}/web-apps/apps/api/documents/api.js`;
    await new Promise((resolve, reject) => {
      const failed = () => {
        clearTimeout(timeout);
        script.remove();
        reject(new Error('O motor do ONLYOFFICE não está disponível.'));
      };
      const timeout = setTimeout(failed, 20000);
      script.onload = () => { clearTimeout(timeout); resolve(); };
      script.onerror = failed;
      document.head.append(script);
    });
    await initializeEditor(configured);
    setInterval(() => {
      refresh().then(() => {
        connectionError = false;
        if (unregisteredChanges && !cacheDirty && !saving) registerChanges();
        if (state.pending && !state.error && !cacheDirty && !saving && !state.saving) scheduleSave();
      }).catch(() => { connectionError = true; status('Sem confirmação do serviço local', 'error'); message('Sem confirmação do serviço local. Mantenha o editor aberto e reinicie a ponte antes de sair.'); });
    }, 3000);
  } catch (error) {
    reopenError = error.message;
    try {
      render(await api(`documents/${id}/state`));
      element('recover').hidden = !state.recovery;
      status('Original indisponível', 'error');
    } catch {}
    message(reopenError);
  }
}

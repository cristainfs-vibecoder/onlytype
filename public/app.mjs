import { DocumentWorkspace, downloadFormats } from './document-workspace.mjs';
import { createDocumentSession } from './document-session.mjs';

const element = id => document.getElementById(id);
function message(text = '') {
  element('message').textContent = text;
  element('message').hidden = !text;
  document.body.classList.toggle('has-message', Boolean(text));
}
async function api(path, body) {
  const operation = path.split('?')[0].split('/').at(-1);
  const timeout = ['config', 'state', 'dirty', 'save'].includes(operation) ? 20000
    : operation === 'export' ? 180000 : path === 'open' ? 120000 : null;
  const signal = timeout ? AbortSignal.timeout(timeout) : undefined;
  try {
    const response = await fetch(`/api/${path}`, {
      signal, ...(body === undefined ? {} : {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      }),
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.message || 'Falha no serviço local.'), { code: result.error, path: result.path });
    return result;
  } catch (error) {
    if (signal?.aborted) throw new Error('O serviço local demorou a responder. Tente novamente.');
    throw error;
  }
}

let choosing = false;
async function choose() {
  if (choosing || templateBusy) return;
  choosing = true;
  for (const id of ['open', 'choose']) element(id).disabled = true;
  try { await openResult(await api('choose', {})); }
  finally {
    choosing = false;
    for (const id of ['open', 'choose']) element(id).disabled = false;
  }
}
function action(operation) { return () => Promise.resolve().then(operation).catch(error => message(error.message)); }
element('path-form').onsubmit = async event => {
  event.preventDefault();
  if (choosing || templateBusy) return;
  choosing = true;
  try { await openResult(await api('open', { path: element('file-path').value.trim() })); }
  catch (error) { message(error.message); }
  finally { choosing = false; }
};
function setPathOpen(open, focus = true) {
  const form = element('path-form');
  form.hidden = !open;
  element('toggle-path').setAttribute('aria-expanded', String(open));
  if (open) form.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (focus) element(open ? 'file-path' : 'toggle-path').focus();
}
element('toggle-path').onclick = () => setPathOpen(element('path-form').hidden);
element('path-form').onkeydown = event => {
  if (event.key === 'Escape') { event.preventDefault(); setPathOpen(false); }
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
  for (const button of document.querySelectorAll('#welcome button, header #open')) button.disabled = disabled;
}
async function browseTemplates(directory, refreshRoot = false) {
  if (templateBusy) return;
  const focusArea = document.activeElement?.closest('#template-breadcrumbs, .folder-navigation');
  const refreshing = document.activeElement === element('refresh-templates');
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
      (refreshing ? element('refresh-templates') : navigation.querySelector('[aria-current]') || element('template-root')).focus();
    }
  }
}
async function loadTemplates(directory = templateDirectory) {
  const catalog = await api(`templates?directory=${encodeURIComponent(directory)}`);
  templateDirectory = catalog.directory;
  if (!catalog.directory) templateRootFolders = catalog.folders;
  const destination = 'Pasta sugerida ao salvar um documento novo a partir de um modelo';
  const destinationHint = catalog.workFolder ? `${destination}: ${catalog.workFolder}` : `${destination}.`;
  element('work-folder-path').textContent = element('choose-work-folder').title = destinationHint;
  const root = element('template-root');
  const rootName = catalog.folder ? catalog.folder.split('/').filter(Boolean).pop() || '/' : 'Modelos';
  const rootLabel = document.createElement('span');
  rootLabel.textContent = rootName;
  root.replaceChildren(icon('folder'), rootLabel, icon('chevron'));
  root.title = catalog.folder || 'Escolha sua pasta de modelos';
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
        if (created.url) await openResult(created);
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
        await openResult(opened);
      } catch (error) { element('template-status').textContent = error.message; }
      finally { templateButtons(false); }
    };
    card.append(button, edit);
    element('template-list').append(card);
  }
  element('template-status').textContent = catalog.templates.length ? '' : catalog.folder ? 'Nenhum modelo DOTX encontrado na pasta.' : 'Escolha sua pasta de modelos para começar.';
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

const workspace = new DocumentWorkspace();
const native = window.webkit?.messageHandlers;
const area = element('workspace');
const tabs = element('document-tabs');
const divider = element('splitter');
let home = true;
let templatesLoaded = false;
let engineScript;
let tabSequence = 0;
let menuTarget;
let menuButton;

if (native?.desktopReady) document.body.classList.add('native-window');

function loadEngine(origin) {
  if (!engineScript) engineScript = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${origin}/web-apps/apps/api/documents/api.js`;
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error('O motor do ONLYOFFICE não está disponível.'));
    };
    const timeout = setTimeout(fail, 20000);
    script.onload = () => { clearTimeout(timeout); resolve(); };
    script.onerror = fail;
    document.head.append(script);
  }).catch(error => { engineScript = undefined; throw error; });
  return engineScript;
}

function fileId(address) {
  const url = new URL(address, location.origin);
  const document = url.searchParams.get('document');
  if (url.origin !== location.origin || url.pathname !== '/' ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(document ?? '')) {
    throw new Error('O serviço não retornou um documento local válido.');
  }
  return document.toLowerCase();
}

async function openResult(opened) {
  if (!opened.url) return;
  if (native?.desktopOpen) await native.desktopOpen.postMessage(opened);
  else present(opened);
}

function taskButton(name, iconName) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button';
  button.title = name;
  button.setAttribute('aria-label', name);
  button.append(icon(iconName));
  return button;
}

function updateTab(record) {
  const { title, status, kind } = record.view;
  const name = title || record.title;
  const description = status || 'Abrindo documento';
  const renamed = record.label.textContent !== name;
  if (renamed) {
    record.label.textContent = record.label.title = name;
    record.close.title = 'Fechar aba · ' + name;
    record.close.setAttribute('aria-label', record.close.title);
  }
  if (renamed || record.badge.title !== description) {
    record.badge.title = description;
    record.tab.setAttribute('aria-label', `${name} · ${description}`);
  }
  if (record.badge.dataset.state !== (kind || 'idle')) record.badge.dataset.state = kind || 'idle';
  record.close.disabled = Boolean(record.closing);
}

function present(opened) {
  const id = fileId(opened.url);
  if (workspace.documents.has(id)) { selectTab(id); return workspace.documents.get(id); }
  const pane = document.createElement('section');
  const slot = document.createElement('div');
  pane.id = 'document-pane-' + ++tabSequence;
  pane.className = 'document-pane';
  pane.setAttribute('role', 'tabpanel');
  slot.id = pane.id + '-editor';
  slot.className = 'editor-slot';
  pane.append(slot);
  area.append(pane);

  const tab = document.createElement('div');
  tab.className = 'document-tab';
  const select = document.createElement('button');
  select.type = 'button';
  select.id = pane.id + '-tab';
  select.setAttribute('role', 'tab');
  select.setAttribute('aria-controls', pane.id);
  pane.setAttribute('aria-labelledby', select.id);
  const label = document.createElement('span');
  label.className = 'tab-label';
  const badge = document.createElement('span');
  badge.className = 'save-status';
  badge.setAttribute('aria-hidden', 'true');
  select.append(icon('document'), label);
  select.onclick = () => {
    selectTab(id);
    pane.querySelector('iframe')?.focus();
  };
  tab.oncontextmenu = event => { event.preventDefault(); showTabMenu(id, select); };
  const close = taskButton('Fechar aba', 'close');
  close.onclick = action(async () => {
    await closeTab(id);
    (active()?.tab ?? element('open')).focus();
  });
  tab.append(select, close, badge);
  tabs.append(tab);
  const record = { id, pane, tab: select, item: tab, label, badge, close, title: opened.title || 'Documento', view: {} };
  record.session = createDocumentSession({
    id, pane, api, loadEngine, theme: document.documentElement.dataset.theme,
    confirmDiscard,
    onDownload: (data, format) => api(`documents/${id}/export`, { url: data?.url, format }),
    onUpdate(view) {
      record.view = view;
      updateTab(record);
      if (workspace.active === id && !home) {
        if (view.title && document.title !== view.title) { document.title = view.title; notifyWorkspace(); }
        renderControls();
      }
    },
    onClose: () => closeTab(id),
    onFocus: () => selectFocusedPane(id),
  });
  workspace.add(id, record);
  updateTab(record);
  selectTab(id);
  void record.session.start();
  return record;
}

function active() { return workspace.documents.get(workspace.active); }

function confirmDiscard(title) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    const heading = document.createElement('h2');
    heading.textContent = 'Não foi possível salvar “' + (title || 'Documento') + '”';
    dialog.setAttribute('aria-label', 'Fechar documento com alterações pendentes');
    const detail = document.createElement('p');
    detail.textContent = 'Você pode voltar ao documento para continuar editando ou salvar uma recuperação quando disponível. Se descartar, as alterações pendentes serão perdidas e o arquivo original será preservado.';
    const form = document.createElement('form');
    form.method = 'dialog';
    for (const [label, value] of [['Voltar ao documento', 'keep'], ['Descartar alterações e fechar', 'discard']]) {
      const button = document.createElement('button');
      button.textContent = label;
      button.value = value;
      button.autofocus = value === 'keep';
      form.append(button);
    }
    dialog.append(heading, detail, form);
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'discard');
    }, { once: true });
    dialog.showModal();
  });
}

function notifyWorkspace() {
  native?.desktopWorkspace?.postMessage({
    documents: [...workspace.documents.keys()], active: home ? null : workspace.active, title: document.title,
  });
}

if (native?.desktopChrome) {
  const drag = element('window-drag');
  const publishRegion = () => {
    const { x, width } = drag.getBoundingClientRect();
    native.desktopChrome.postMessage({ x, width });
  };
  const layout = new ResizeObserver(publishRegion);
  layout.observe(drag);
  layout.observe(element('app-bar'));
}

function renderControls() {
  const record = home ? null : active();
  const view = record?.view;
  element('save').hidden = element('reveal').hidden = element('download').hidden = !record;
  element('save').disabled = !view?.ready || view.saving || record.closing;
  element('download').disabled = !view?.ready || view.exporting || record.closing || !downloadFormats(view.fileType).length;
  element('reveal').disabled = !view?.ready || record.closing;
  element('recover').hidden = !view?.recovery;
  element('recover').disabled = !view?.ready || view.saving || record.closing;
  element('split-off').hidden = home || workspace.visible.length !== 2;
  element('export-notice').textContent = view?.exportNotice || '';
  message(view?.message || '');
}

function display() {
  const visible = home ? [] : workspace.visible;
  document.body.classList.toggle('is-editor', workspace.documents.size > 0);
  document.body.classList.toggle('showing-home', home);
  area.hidden = home;
  area.classList.toggle('is-split', visible.length === 2);
  divider.hidden = visible.length !== 2;
  element('welcome').hidden = !home;
  element('tabs-group').hidden = !workspace.documents.size;
  element('home').setAttribute('aria-pressed', String(home));
  for (const record of workspace.documents.values()) {
    const index = visible.indexOf(record.id);
    record.session.setVisible(index !== -1);
    record.pane.style.gridColumn = index === 1 ? '3' : '1';
    record.tab.setAttribute('aria-selected', String(!home && record === active()));
    record.tab.tabIndex = record === active() ? 0 : -1;
  }
  const url = new URL(location.href);
  if (home) url.searchParams.delete('document');
  else url.searchParams.set('document', workspace.active);
  if (url.href !== location.href) history.replaceState(null, '', url);
  document.title = home ? 'ONLYOFFICE · Arquivos locais' : active().label.textContent || active().title;
  renderControls();
}

function selectTab(id) {
  workspace.select(id);
  home = false;
  setPathOpen(false, false);
  display();
  active().item.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  notifyWorkspace();
}

async function showHome() {
  home = true;
  display();
  notifyWorkspace();
  if (!templatesLoaded) {
    await loadTemplates();
    templatesLoaded = true;
  }
}

function removeTab(record) {
  record.session.destroy();
  record.item.remove();
  workspace.remove(record.id);
  if (workspace.active) display();
  else void showHome().catch(error => message(error.message));
  notifyWorkspace();
}

async function closeTab(id, transfer) {
  const record = workspace.documents.get(id);
  if (!record || record.closing) return;
  record.closing = true;
  record.pane.inert = true;
  updateTab(record);
  renderControls();
  try {
    await record.session.readyToClose({ allowDiscard: !transfer });
    if (transfer) {
      await transfer({
        url: `${location.origin}/?document=${id}`, title: record.label.textContent,
      });
    }
    removeTab(record);
  } finally {
    record.closing = false;
    record.pane.inert = false;
    updateTab(record);
    renderControls();
  }
}

function showMenu(event) {
  const menu = event.currentTarget;
  if (menu === element('download-menu')) element('download').setAttribute('aria-expanded', String(event.newState === 'open'));
  else element('tab-options').setAttribute('aria-expanded', String(event.newState === 'open'));
  if (event.newState !== 'open') return;
  const anchor = menuButton.getBoundingClientRect();
  const height = menu.offsetHeight;
  menu.style.left = Math.max(4, Math.min(anchor.left, window.innerWidth - menu.offsetWidth - 4)) + 'px';
  menu.style.top = Math.max(4, Math.min(anchor.bottom + 3, window.innerHeight - height - 4)) + 'px';
  menu.querySelector('button:not([hidden]):not(:disabled)')?.focus();
}
for (const menu of [element('download-menu'), element('tab-menu')]) {
  menu.addEventListener('toggle', showMenu);
  menu.addEventListener('keydown', event => {
    const items = [...menu.querySelectorAll('button:not([hidden]):not(:disabled)')];
    const index = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index + items.length + (event.key === 'ArrowDown' ? 1 : -1)) % items.length]?.focus();
    }
    if (event.key === 'Escape') { event.preventDefault(); menu.hidePopover(); menuButton?.focus(); }
  });
}

function showTabMenu(id, anchor) {
  menuTarget = id;
  menuButton = anchor;
  const nativeWindow = Boolean(native?.desktopReady);
  element('split-with').hidden = !workspace.active || workspace.active === id;
  const splitCandidates = element('split-candidates');
  splitCandidates.replaceChildren();
  if (workspace.active === id) {
    for (const record of workspace.documents.values()) {
      if (record.id === id) continue;
      const option = document.createElement('button');
      option.type = 'button';
      option.textContent = 'Exibir lado a lado · ' + record.label.textContent;
      option.onclick = () => splitWith(record.id);
      splitCandidates.append(option);
    }
  }
  element('move-back').hidden = !nativeWindow || !document.body.classList.contains('detached-window');
  element('detach-tab').textContent = nativeWindow ? 'Mover para nova janela' : 'Abrir no app do Mac';
  element('tab-menu').showPopover();
}
element('tab-options').onclick = () => {
  if (element('tab-menu').matches(':popover-open')) element('tab-menu').hidePopover();
  else if (active()) showTabMenu(active().id, element('tab-options'));
};
function splitWith(id) {
  element('tab-menu').hidePopover();
  workspace.splitWith(id);
  selectTab(workspace.active);
}
element('split-with').onclick = () => splitWith(menuTarget);
element('split-off').onclick = () => { workspace.unsplit(); display(); active()?.tab.focus(); };
element('close-tab').onclick = action(async () => {
  element('tab-menu').hidePopover();
  await closeTab(menuTarget);
  (active()?.tab ?? element('open')).focus();
});
element('detach-tab').onclick = action(async () => {
  element('tab-menu').hidePopover();
  if (native?.desktopTransfer) {
    await closeTab(menuTarget, opened => native.desktopTransfer.postMessage({ ...opened, destination: 'window' }));
  } else {
    const record = workspace.documents.get(menuTarget);
    if (!record) return;
    await record.session.readyToClose({ allowDiscard: false });
    await api(`documents/${record.id}/desktop`, {});
  }
});
element('move-back').onclick = action(async () => {
  element('tab-menu').hidePopover();
  await closeTab(menuTarget, opened => native.desktopTransfer.postMessage({ ...opened, destination: 'group' }));
});

function selectFocusedPane(id) {
  if (home || workspace.visible.length !== 2 || id === workspace.active || !workspace.visible.includes(id)) return;
  workspace.select(id);
  display();
  notifyWorkspace();
}

function refreshFocusedPane() {
  if (home || workspace.visible.length !== 2) return;
  const pane = document.activeElement?.closest('.document-pane');
  selectFocusedPane(workspace.visible.find(id => workspace.documents.get(id).pane === pane));
}
window.addEventListener('blur', () => setTimeout(refreshFocusedPane, 0));
element('app-bar').addEventListener('pointerdown', refreshFocusedPane, true);
element('download').onclick = () => {
  const menu = element('download-menu');
  if (menu.matches(':popover-open')) { menu.hidePopover(); return; }
  const record = active();
  menuButton = element('download');
  menu.replaceChildren(...downloadFormats(record?.view.fileType).map(format => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Baixar em ' + format.toUpperCase();
    button.onclick = () => {
      menu.hidePopover();
      record.session.download(format);
      const next = record.tab;
      next.focus();
    };
    return button;
  }));
  if (menu.childElementCount) menu.showPopover();
};

element('home').onclick = action(showHome);
element('open').onclick = element('choose').onclick = action(choose);
element('save').onclick = action(() => active()?.session.saveOriginal());
element('reveal').onclick = action(() => active()?.session.reveal());
element('recover').onclick = action(() => active()?.session.recover());
tabs.addEventListener('keydown', event => {
  const record = active();
  if (!record || event.target.getAttribute('role') !== 'tab') return;
  const ids = [...workspace.documents.keys()];
  const index = ids.indexOf(record.id);
  const next = { ArrowLeft: ids.at(index - 1), ArrowRight: ids[(index + 1) % ids.length], Home: ids[0], End: ids.at(-1) }[event.key];
  if (next) {
    event.preventDefault();
    selectTab(next);
    active().tab.focus();
  } else if (event.key === 'ContextMenu' || event.key === 'F10' && event.shiftKey) {
    event.preventDefault();
    showTabMenu(record.id, record.tab);
  } else if (event.key === 'Delete') void closeTab(record.id).then(() => active()?.tab.focus()).catch(error => message(error.message));
});

function resizeSplit(percent) {
  const size = Math.max(25, Math.min(75, percent));
  area.style.setProperty('--split-first', size + '%');
  divider.setAttribute('aria-valuenow', String(Math.round(size)));
}
divider.addEventListener('pointerdown', event => { divider.setPointerCapture(event.pointerId); });
divider.addEventListener('pointermove', event => {
  if (!divider.hasPointerCapture(event.pointerId)) return;
  const bounds = area.getBoundingClientRect();
  resizeSplit(100 * (event.clientX - bounds.left) / bounds.width);
});
divider.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  resizeSplit(Number(divider.getAttribute('aria-valuenow')) + (event.key === 'ArrowLeft' ? -5 : 5));
});

function closeState() {
  const records = [...workspace.documents.values()];
  const states = records.map(record => record.session.getCloseState());
  return {
    ready: states.every(s => s.ready),
    pending: states.some(s => s.pending),
    busy: templateBusy || choosing || states.some(s => s.busy) || records.some(record => record.closing),
  };
}
window.addEventListener('beforeunload', event => {
  const state = closeState();
  if (state.pending || state.busy) { event.preventDefault(); event.returnValue = ''; }
});
window.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && !home && active()) {
    event.preventDefault();
    void active().session.saveOriginal().catch(error => message(error.message));
  }
});
window.onlyofficeDesktop = Object.freeze({
  getCloseState: closeState,
  async prepareToQuit() {
    if (templateBusy || choosing) throw new Error('Conclua ou cancele a operação de arquivo antes de encerrar.');
    if ([...workspace.documents.values()].some(record => record.closing)) throw new Error('Aguarde a aba terminar de fechar ou mover.');
    for (const record of workspace.documents.values()) {
      if (await record.session.readyToClose()) removeTab(record);
    }
  },
  openDocument: path => api('open', { path }),
  chooseDocument: action(choose),
  present(opened) { present(opened); },
  async acceptTransfer(opened) {
    const record = present(opened);
    record.pane.inert = true;
    let deadline;
    try {
      await Promise.race([record.session.waitUntilReady(), new Promise((_, reject) => {
        deadline = setTimeout(() => reject(new Error('O documento não ficou pronto na janela de destino.')), 40000);
      })]);
    } catch (error) {
      if (!record.session.getCloseState().pending) removeTab(record);
      throw error;
    } finally { clearTimeout(deadline); record.pane.inert = false; }
  },
  showHome: action(showHome),
  selectTabAtPosition(position) {
    const id = [...workspace.documents.keys()][position - 1];
    if (!id || workspace.documents.get(id).closing) return;
    selectTab(id);
    active().tab.focus();
  },
  closeTab: action(() => active() && closeTab(active().id)),
  setDetached(value) { document.body.classList.toggle('detached-window', value); },
});
native?.desktopReady?.postMessage(null);

try {
  const initial = new URL(location.href);
  if (initial.searchParams.has('document')) {
    const id = fileId(initial.href);
    present({ url: initial.href, title: 'Documento' });
  } else await showHome();
} catch (error) { message(error.message); }

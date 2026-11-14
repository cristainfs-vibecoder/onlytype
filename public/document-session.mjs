const closeWithPending = new Set(['FORMAT', 'NO_CONFIRMED_SNAPSHOT', 'RECOVERY_INVALID', 'CONFLICT', 'CLOSED', 'EDITOR_SAVE_ERROR', 'SAVE_TIMEOUT']);

export function createDocumentSession({ id, pane, api, onUpdate, onClose, loadEngine, theme, onDownload, onFocus, confirmDiscard }) {
  const view = { title: '', status: '', kind: 'idle', message: '' };
  let fileType;
  let documentKey;
  let automation;
  let stateTimer;
  let checkingState = false;
  let destroyed = false;
  let closing = false;
  let exportRequest;
  let exportTimer;
  let exportRetried = false;
  let exportReceiving = false;
  let exportError = '';
  let editorSource;
  let resolveReady, rejectReady;
  let published;
  let state;
  let editor;
  let documentReady = false;
  let recoveryCopied = false;
  let cacheDirty = false;
  let changes = Promise.resolve();
  let saving;
  let recovering;
  let regenerating = '';
  let saveTimer;
  let connectionError = false;
  let unregisteredChanges = false;
  let revealError = '';
  let reopenError = '';
  let editorOrigin;
  let pdfExportStatus;
  const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

  function updateStateCheck() {
    const needed = !pane.hidden || cacheDirty || unregisteredChanges || !state?.error && (state?.pending || state?.saving);
    if (destroyed || !editor || !needed || saving || recovering) {
      clearTimeout(stateTimer);
      stateTimer = undefined;
    } else if (!checkingState && stateTimer === undefined) {
      stateTimer = setTimeout(checkState, 3000);
    }
  }

  async function checkState() {
    stateTimer = undefined;
    checkingState = true;
    const previous = state;
    try {
      const next = await api(`documents/${id}/state`);
      if (destroyed || state !== previous || saving || recovering) return;
      connectionError = false;
      render(next);
      if (unregisteredChanges && !cacheDirty) registerChanges();
      if (state.pending && !state.error && !cacheDirty && !state.saving) scheduleSave();
    } catch {
      if (destroyed || state !== previous || saving || recovering) return;
      connectionError = true;
      status('Sem confirmação do serviço local', 'error');
      message('Sem confirmação do serviço local. Mantenha o editor aberto e reinicie a ponte antes de sair.');
    } finally {
      checkingState = false;
      updateStateCheck();
    }
  }

  function setVisible(visible) {
    pane.hidden = !visible;
    updateStateCheck();
  }

  function publish() {
    if (destroyed) return;
    updateStateCheck();
    const current = { ...view, saving: Boolean(saving || recovering), ready: documentReady, fileType,
      recovery: Boolean(state?.error && state.recovery), exporting: Boolean(exportRequest || pdfExportStatus === 'waiting') };
    if (!published || Object.keys(current).some(key => current[key] !== published[key])) {
      published = current;
      onUpdate(current);
    }
  }
  function message(text = '') { view.message = text; publish(); }
  function status(text, kind) { Object.assign(view, { status: text, kind }); publish(); }
  function render(next) {
    state = next;
    if (state.title) view.title = state.title;
    if (regenerating) {
      view.message = '';
      status(regenerating, 'pending');
    } else if (state.error) {
      status('Original não gravado', 'error');
      message(`${state.error.message}${state.recovery && !state.recoveryInvalid && state.recoveryVersion >= state.version ? '\nA versão editada está preservada neste Mac. Use Salvar cópia de recuperação.' : ''}`);
    } else {
      if (!connectionError) view.message = reopenError || revealError || exportError ||
        (pdfExportStatus === 'failed' ? 'Não foi possível preparar o PDF. Tente exportar novamente.' : '');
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
    if (saving) return saving;
    if (recovering) throw new Error('Aguarde a cópia de recuperação terminar.');
    saving = (async () => {
      const deadline = Date.now() + 60000;
      let retried = false;
      attempt: do {
        while (cacheDirty && Date.now() < deadline) await delay(150);
        if (cacheDirty) throw new Error('O editor ainda não confirmou o envio das últimas alterações. Mantenha o documento aberto e tente novamente.');
        if (unregisteredChanges) registerChanges();
        await changes;
        render(await api(`documents/${id}/save`, {}));
        do {
          if (state.error) {
            if (state.error.code === 'FORMAT' && !retried && documentReady && !destroyed && Date.now() < deadline) {
              retried = true;
              regenerating = 'Tentando salvar novamente…';
              render(state);
              continue attempt;
            }
            throw new Error(retried
              ? 'Não foi possível gerar um arquivo válido. O original foi preservado. Mantenha o editor aberto para preservar a edição.'
              : state.error.message);
          }
          if (!state.saving) {
            if (!state.pending && !cacheDirty && !unregisteredChanges) return;
            break;
          }
          await delay(500);
          await refresh();
        } while (Date.now() < deadline);
      } while (Date.now() < deadline);
      throw new Error('A gravação ainda não foi confirmada. Mantenha o documento aberto; suas alterações não foram descartadas.');
    })();
    publish();
    try { await saving; } finally {
      saving = null;
      if (regenerating) { regenerating = ''; render(state); }
      else publish();
    }
  }
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!closing && !recovering && (cacheDirty || unregisteredChanges || state?.pending || state?.saving)) {
        return saveOriginal().catch(error => message(error.message));
      }
    }, 2000);
  }
  function closeReady() {
    if (!state) return Boolean(reopenError && !editor);
    return Boolean(documentReady || recoveryCopied || reopenError);
  }
  async function prepareToLeave() {
    if (recovering) throw new Error('Aguarde a cópia de recuperação antes de fechar.');
    if (exportRequest || pdfExportStatus === 'waiting') throw new Error('Aguarde a exportação antes de fechar.');
    if (!closeReady()) throw new Error('Aguarde o documento terminar de abrir antes de encerrar.');
    if (state?.pending && closeWithPending.has(state.error?.code) && !cacheDirty && !unregisteredChanges && !saving && !state.saving) {
      throw new Error(state.error.message);
    }
    if (cacheDirty || unregisteredChanges || saving || state?.pending || state?.saving) await saveOriginal();
    if (state?.error && !recoveryCopied) throw new Error(state.error.message);
    if (state?.pending || state?.saving || cacheDirty || unregisteredChanges) throw new Error('Há alterações pendentes. Salve o original ou uma cópia de recuperação antes de sair.');
  }

  async function reveal() {
    try { await api(`documents/${id}/reveal`, {}); revealError = ''; if (state) render(state); }
    catch (error) { revealError = error.message; message(revealError); throw error; }
  }
  async function recover() {
    if (recovering) return recovering;
    if (saving) throw new Error('Aguarde a gravação em andamento antes de salvar a recuperação.');
    clearTimeout(saveTimer);
    recovering = copyRecovery();
    publish();
    try { return await recovering; } finally {
      recovering = null;
      if (regenerating) { regenerating = ''; render(state); }
      else publish();
    }
  }
  async function copyRecovery() {
    const deadline = Date.now() + 60000;
    while (cacheDirty && Date.now() < deadline) await delay(150);
    if (cacheDirty) throw new Error('Aguarde o editor enviar as últimas alterações antes de salvar a recuperação.');
    if (unregisteredChanges) registerChanges();
    await changes;
    await refresh();
    const hasCopy = () => !state.recoveryInvalid && state.recoveryVersion >= state.version && !state.saving;
    async function ensureCopy() {
      if (hasCopy()) return;
      try { await api(`documents/${id}/save`, {}); }
      catch (error) {
        if (error.code !== 'NO_CONFIRMED_SNAPSHOT') throw error;
        throw new Error('O editor não gerou uma nova cópia. Você pode continuar editando e tentar de novo ou fechar descartando as alterações pendentes.');
      }
      do {
        await refresh();
        if (!state.pending && !state.saving && !state.error && !cacheDirty && !unregisteredChanges) return;
        if (hasCopy() || !state.saving) break;
        await delay(500);
      } while (Date.now() < deadline && !destroyed);
      if (!hasCopy()) throw new Error('Não foi possível gerar uma cópia com todas as alterações. Mantenha o editor aberto para preservar a edição.');
    }
    await ensureCopy();
    if (!state.pending && !state.error) return;
    let copied;
    try { copied = await api(`documents/${id}/recover`, {}); }
    catch (error) {
      if (error.code !== 'RECOVERY_INVALID' || !error.path || !documentReady || destroyed || Date.now() >= deadline) throw error;
      regenerating = 'Solicitando nova cópia de recuperação…';
      render(state);
      await refresh();
      await ensureCopy();
      if (!state.pending && !state.error) return;
      copied = await api(`documents/${id}/recover`, { path: error.path });
    }
    if (copied.path) {
      if (!cacheDirty && !unregisteredChanges && copied.state?.version >= state.version) {
        recoveryCopied = true;
        render(copied.state);
      }
      regenerating = '';
      render(state);
      message(`Cópia de recuperação salva em:\n${copied.path}\nO original foi preservado.`);
    }
  }
  function finishExport(error = '') {
    clearTimeout(exportTimer);
    exportRequest = undefined;
    exportReceiving = false;
    exportError = error;
    if (state) render(state);
  }
  function download(format) {
    if (!documentReady || closing || !editor || exportRequest || pdfExportStatus === 'waiting') return;
    exportRequest = format;
    exportRetried = false;
    exportError = '';
    view.exportNotice = '';
    if (pdfExportStatus === 'failed') pdfExportStatus = undefined;
    publish();
    requestDownload(format);
  }
  function requestDownload(format) {
    exportTimer = setTimeout(() => finishExport('O editor não retornou o arquivo para baixar. Tente novamente.'), 180000);
    try { editor.downloadAs(format); }
    catch (error) { finishExport(error.message); }
  }
  function receiveEditorMessage(event) {
    if (event.origin !== editorOrigin || event.source !== editorSource) return;
    if (event.data?.type === 'onlyoffice-document-focus') {
      onFocus?.();
      return;
    }
    if (event.data?.type !== 'onlyoffice-pdf-export' || !['waiting', 'ready', 'failed'].includes(event.data.status)) return;
    pdfExportStatus = event.data.status;
    if (pdfExportStatus === 'failed' && exportRequest === 'pdf') finishExport('Não foi possível preparar o PDF. Tente exportar novamente.');
    else if (state) render(state);
  }
  function getCloseState() {
    return {
      ready: closeReady(),
      pending: Boolean(cacheDirty || unregisteredChanges || saving || state?.pending || state?.saving || state?.error && !recoveryCopied),
      busy: Boolean(recovering || exportRequest || pdfExportStatus === 'waiting'),
    };
  }
  function destroy() {
    destroyed = true;
    clearTimeout(stateTimer);
    clearTimeout(saveTimer);
    clearTimeout(exportTimer);
    automation?.dispose();
    window.removeEventListener('message', receiveEditorMessage);
    rejectReady?.(new Error('O documento foi fechado.'));
    editor?.destroyEditor();
    pane.remove();
  }
  async function readyToClose({ allowDiscard = true } = {}) {
    if (closing) throw new Error('Aguarde o fechamento deste documento.');
    closing = true;
    try {
      await prepareToLeave();
      return false;
    } catch (error) {
      if (!allowDiscard || !state?.pending || state.saving || exportRequest || recovering || pdfExportStatus === 'waiting' ||
          !closeWithPending.has(state.error?.code ?? error.code)) throw error;
      if (!await confirmDiscard?.(view.title)) throw error;
      await changes.catch(() => {});
      if (unregisteredChanges) throw new Error('Há alterações ainda não registradas. Confira o documento antes de fechar.');
      await api(`documents/${id}/discard`, { key: documentKey, version: state.version });
      return true;
    }
    finally { closing = false; }
  }
  window.addEventListener('message', receiveEditorMessage);
  function waitUntilReady() {
    if (documentReady) return Promise.resolve();
    if (reopenError) return Promise.reject(new Error(reopenError));
    return new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  }
  async function start() {
    const themeQuery = theme === 'light' ? 'light' : 'dark';
    try {
      const configured = await api(`documents/${id}/config?theme=${themeQuery}`);
      let reopening = false;
      const canReopen = () => !documentReady && !cacheDirty && !unregisteredChanges && !saving &&
        !state.pending && !state.saving && !state.error;
      const initializeEditor = async ({ config, engineOrigin, automation: bootstrap }) => {
        editorOrigin = new URL(engineOrigin).origin;
        documentKey = config.document?.key;
        fileType = config.document?.fileType;
        let refreshing = false;
        if (bootstrap) {
          const { createAgentClient } = await import('./agent-client.mjs');
          if (destroyed) return;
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
            try { fresh = await api(`documents/${id}/config?theme=${themeQuery}&refresh=${encodeURIComponent(config.document.key)}`); }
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
          onDocumentReady: () => {
            documentReady = true;
            reopenError = '';
            automation?.start();
            if (state.pending) scheduleSave();
            render(state);
            resolveReady?.();
          },
          onDownloadAs: async event => {
            if (!exportRequest || exportReceiving || destroyed) return;
            const format = exportRequest;
            exportReceiving = true;
            try {
              clearTimeout(exportTimer);
              const result = await onDownload(event.data, format);
              view.exportNotice = `Cópia salva na pasta do documento: ${result.filename}`;
              finishExport();
            }
            catch (error) {
              if (error.code === 'FORMAT' && !exportRetried && !destroyed && exportRequest === format) {
                exportRetried = true;
                exportReceiving = false;
                requestDownload(format);
              } else finishExport(error.message);
            }
          },
          onRequestClose: () => onClose().catch(error => message(error.message)),
          onRequestRefreshFile: () => refreshVersion().catch(error => {
            reopenError = error.message;
            message(reopenError);
            rejectReady?.(error);
          }),
          onError: event => {
            const detail = `O editor informou um erro: ${event.data?.errorDescription || event.data?.errorCode || 'verifique a conexão local'}. O original foi preservado.`;
            // The native editor reports critical errors here and sends warnings separately.
            if (!documentReady) { reopenError = detail; rejectReady?.(new Error(detail)); }
            if (exportRequest) finishExport(detail);
            message(detail);
          },
        };
        if (destroyed) return;
        editor = new DocsAPI.DocEditor(pane.firstElementChild.id, config);
        editorSource = pane.querySelector('iframe')?.contentWindow;
      };
      render(configured.state);
      await loadEngine(configured.engineOrigin);
      if (destroyed) return;
      await initializeEditor(configured);
      updateStateCheck();
    } catch (error) {
      reopenError = error.message;
      rejectReady?.(error);
      try {
        render(await api(`documents/${id}/state`));
        status('Original indisponível', 'error');
      } catch {}
      message(reopenError);
    }
  }
  return { start, setVisible, destroy, waitUntilReady, readyToClose, getCloseState, saveOriginal, reveal, recover, download };
}

(function () {
  'use strict';
  const config = window.desktopAgentConfig, controller = new AbortController();
  const instanceId = crypto.randomUUID();
  const localCommands = new Set(['text.delete', 'comment.add', 'comment.update', 'comment.reply', 'comment.resolve', 'comment.delete']);
  let connection, disposed = false, retryTimer, retryResolve, retryDelay = 5000, saveListener;
  const api = () => window.parent.Asc?.editor || window.parent.editor;
  const request = async (route, body, { keepalive = false } = {}) => {
    const response = await fetch(config.origin + '/desktop/' + route, {
      method: 'POST', headers: { authorization: 'Bearer ' + config.secret, 'content-type': 'application/json' },
      body: JSON.stringify(body), keepalive, ...(keepalive ? {} : { signal: controller.signal }),
    });
    if (!response.ok) throw Error('Desktop bridge ' + response.status);
    return response.json();
  };
  const command = (fn, recalculate = false) => new Promise(resolve => Asc.plugin.callCommand(fn, false, recalculate, value => {
    try { if (typeof value === 'string') value = JSON.parse(value); } catch { value = null; }
    resolve(value);
  }));
  const state = () => ({ path: window.parent.AscDesktopEditor.LocalFileGetSourcePath(), modified: api().isDocumentModified() });
  const method = (name, args) => new Promise(resolve => Asc.plugin.executeMethod(name, args, resolve));
  const execute = async job => {
    Asc.scope.agentRequest = { epoch: connection.epoch, deadline: job.deadline, request: job.request };
    const mutating = job.kind === 'command', fn = window[window.desktopNativeEntry(job.request.type)];
    if (mutating) await method('StartAction', ['GroupActions']);
    // These edits cannot introduce fonts, images, numbering or section definitions.
    try { return await command(fn, mutating && !localCommands.has(job.request.type)); }
    finally { if (mutating) await method('EndAction', ['GroupActions']); }
  };
  async function connect() {
    const current = state();
    if (!current.path) throw Error('The native editor did not supply its file path.');
    connection = await request('connect', { ...current, instanceId });
    return current;
  }
  async function pollOnce(previous) {
    const job = await request('poll', { editorId: connection.editorId, state: previous });
    // Read once after the long poll, immediately before dispatch.
    const current = state();
    if (!current.path || current.path !== previous.path) throw Error('Document path changed.');
    if (!job) return current;
    if (job.epoch !== connection.epoch || job.deadline < Date.now()) throw Error('Stale desktop request.');
    if (job.kind === 'save') {
      if (saveListener) api().asc_unregisterCallback('asc_onDocumentModifiedChanged', saveListener);
      saveListener = async () => {
        const saved = state();
        if (saved.modified !== false) return;
        api().asc_unregisterCallback('asc_onDocumentModifiedChanged', saveListener); saveListener = null;
        await request('state', { editorId: connection.editorId, state: saved }).catch(() => {});
      };
      api().asc_registerCallback('asc_onDocumentModifiedChanged', saveListener);
      await command(function () { Api.Save(); return { requested: true }; });
      return { ...current, modified: true };
    }
    let result;
    try { result = await execute(job); } catch { result = null; }
    const verified = { ...current, modified: true };
    await request('result', { editorId: connection.editorId, state: verified, receipt: window.desktopAgentReceipt(job, result) });
    return verified;
  }
  Asc.plugin.init = async function () {
    while (!disposed) {
      try {
        let current = await connect();
        retryDelay = 5000;
        while (!disposed) current = await pollOnce(current);
      } catch (error) {
        if (disposed) break;
        if (connection) await request('disconnect', { editorId: connection.editorId }).catch(() => {});
        if (disposed) break;
        connection = null;
        console.error('Desktop agent connection:', error.message);
        // A reconnect never replays an edit; instanceId preserves uncertainty.
        await new Promise(resolve => { retryResolve = resolve; retryTimer = setTimeout(resolve, retryDelay); });
        retryResolve = null;
        retryDelay = Math.min(retryDelay * 2, 60000);
      }
    }
  };
  window.addEventListener('pagehide', () => {
    disposed = true; clearTimeout(retryTimer); retryResolve?.();
    if (saveListener) api().asc_unregisterCallback('asc_onDocumentModifiedChanged', saveListener);
    if (connection) request('disconnect', { editorId: connection.editorId }, { keepalive: true }).catch(() => {});
    controller.abort();
  }, { once: true });
})();

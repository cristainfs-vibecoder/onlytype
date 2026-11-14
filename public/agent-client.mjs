const channels = new WeakMap();

function editorChannel(host, fetchImpl) {
  const current = channels.get(host);
  if (current) return current;
  const id = Array.from(crypto.getRandomValues(new Uint8Array(32)), value => value.toString(16).padStart(2, '0')).join('');
  const controller = new AbortController();
  const editors = new Map();
  const channel = {
    headers: { 'x-onlyoffice-channel': id },
    subscribe(editorId, receive, fail) {
      editors.set(editorId, { receive, fail });
      return () => {
        editors.delete(editorId);
        if (editors.size === 0) close();
      };
    },
  };
  function close() {
    if (channels.get(host) === channel) channels.delete(host);
    controller.abort();
  }
  async function readEvents(reader) {
    const decoder = new TextDecoder();
    let buffer = '';
    while (!controller.signal.aborted) {
      const { value, done } = await reader.read();
      if (done) throw Error('A conexão de edição assistida encerrou. Reabra o documento para reconectar.');
      buffer += decoder.decode(value, { stream: true });
      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const event = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        if (event.startsWith('data: ')) {
          const { editorId, job } = JSON.parse(event.slice(6));
          editors.get(editorId)?.receive(job);
        }
      }
      if (buffer.length > 131072) throw Error('Pedido de edição grande demais.');
    }
  }
  channels.set(host, channel);
  channel.ready = fetchImpl('/api/agent-internal/events', { headers: channel.headers, signal: controller.signal })
    .then(response => {
      if (!response.ok) throw Error('Não foi possível abrir o canal de edição assistida.');
      void readEvents(response.body.getReader()).catch(error => {
        if (controller.signal.aborted) return;
        close();
        for (const editor of [...editors.values()]) editor.fail(error);
      });
    });
  return channel;
}

export function createAgentClient({ bootstrap, engineOrigin, registerChanges, saveOriginal, onError,
  host = window, fetchImpl = fetch }) {
  const controller = new AbortController();
  const pending = new Map(), completed = new Set();
  let plugin, capabilities, channel, unsubscribe;
  let documentReady = false, registered = false, disposed = false;
  let work = Promise.resolve();
  const base = `/api/agent-internal/executors/${bootstrap.editorId}`;
  const request = async (action, body, signal = controller.signal) => {
    const response = await fetchImpl(`${base}/${action}`, { signal,
      headers: { ...channel.headers, 'x-onlyoffice-executor': bootstrap.token, ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) { const value = await response.json(); throw Object.assign(Error(value.message || 'A conexão do editor falhou.'), { code: value.error }); }
    return response;
  };
  const receipt = body => request('results', body);
  const native = job => new Promise((resolve, reject) => {
    const remaining = job.deadline - Date.now();
    if (remaining <= 0) { reject(Object.assign(Error('O pedido expirou antes da execução.'), {code:'EXPIRED'})); return; }
    const timer = setTimeout(() => { pending.delete(job.id); reject(Object.assign(Error('Não foi possível confirmar a execução.'), {code:'EXECUTION_UNKNOWN'})); }, remaining);
    pending.set(job.id, { resolve: value => { clearTimeout(timer); pending.delete(job.id); resolve(value); }, reject, timer });
    plugin.postMessage({ type:'oo-agent-request', nonce:bootstrap.nonce, epoch:bootstrap.epoch, ...job }, engineOrigin);
  });
  const save = async id => {
    try { await saveOriginal(); }
    catch(error) { await receipt({id,save:'failed',error:{code:error.code || 'SAVE_FAILED',message:error.message}}); return; }
    await receipt({id,save:'saved'});
  };
  const execute = async job => {
    if (disposed || job.epoch !== bootstrap.epoch || completed.has(job.id)) return;
    if (job.kind === 'save') { await save(job.id); return; }
    let result;
    try { result = await native(job); }
    catch(error) {
      await receipt({id:job.id,...(job.kind==='query' ? {} : {execution:error.code==='EXPIRED' ? 'rejected':'unknown'}),error:{code:error.code || 'EXECUTION_UNKNOWN',message:error.message}});
      return;
    }
    if (job.kind === 'query') {
      const body={id:job.id,...(result.error ? {error:result.error}:{result:result.data})};
      if(new TextEncoder().encode(JSON.stringify(body)).length>63000)await receipt({id:job.id,error:{code:'RESULT_SIZE',message:'A consulta retornou dados demais. Reduza limit ou o intervalo solicitado.'}});
      else await receipt(body);
      return;
    }
    completed.add(job.id);
    if (completed.size > 256) completed.delete(completed.values().next().value);
    if(result.execution==='unknown'){await receipt({id:job.id,execution:'unknown',error:result.error});return;}
    if (!result.changed) {
      await receipt({id:job.id,execution:'rejected',error:result.error || {code:'NO_CHANGE',message:'A operação não alterou o documento.'}}); return;
    }
    const dirty = await registerChanges();
    await receipt({id:job.id,execution:result.execution === 'partial' ? 'partial':'applied',targetVersion:dirty.version,result:{changed:true,createdId:result.createdId},...(result.error ? {error:result.error}:{})});
    await save(job.id);
  };
  const fail = error => {
    if (!disposed) {
      dispose();
      onError?.(error);
    }
  };
  const disconnect = () => request('disconnect', {}, AbortSignal.timeout(5000)).catch(() => {});
  const stream = async () => {
    if (!plugin || !documentReady || channel || disposed) return;
    channel = editorChannel(host, fetchImpl);
    unsubscribe = channel.subscribe(bootstrap.editorId, job => {
      work = work.then(() => execute(job)).catch(fail);
    }, fail);
    try {
      await channel.ready;
      if (disposed) return;
      // Let registration finish so disposal can release it even if the tab closed during the request.
      await request('ready', { capabilities }, AbortSignal.timeout(5000));
      registered = true;
      if (disposed) await disconnect();
    } catch (error) { fail(error); }
  };
  const receive = event => {
    const value=event.data;
    if (disposed || event.origin !== engineOrigin || !value || value.nonce !== bootstrap.nonce || value.epoch !== bootstrap.epoch) return;
    if (value.type === 'oo-agent-ready' && !plugin && event.source && Array.isArray(value.capabilities)) {
      plugin=event.source;capabilities=value.capabilities;void stream();
    } else if (event.source === plugin && value.type === 'oo-agent-result') pending.get(value.id)?.resolve(value.result);
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (registered) void disconnect();
    unsubscribe?.();
    controller.abort();
    host.removeEventListener('message',receive);host.removeEventListener('pagehide',dispose);
    for (const item of pending.values()) {clearTimeout(item.timer);item.reject(Object.assign(Error('O editor encerrou.'),{code:'EXECUTION_UNKNOWN'}));}
    pending.clear();
  };
  host.addEventListener('message',receive);host.addEventListener('pagehide',dispose);
  return {start:()=>{documentReady=true;void stream();},dispose};
}

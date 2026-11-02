(function () {
  'use strict';
  const api = Asc.editor, word = api.WordControl, doc = word.m_oLogicDocument, drawing = word.m_oDrawingDocument;
  const phase = AscFonts.GlyphPhaseExperiment;
  if (!phase) throw Error('A candidata de fase não está carregada.');
  const frame = () => new Promise(requestAnimationFrame);
  const deadline = performance.now() + 20 * 60 * 1000;
  const paragraphs = () => doc.GetAllParagraphs({ All: true });
  const geometry = () => JSON.stringify({ pages: doc.GetPagesCount(), paragraphs: paragraphs().map(p => ({ text: p.GetText(), lines: p.Lines?.map(l => ({ y: l.Y, top: l.Top, bottom: l.Bottom, ranges: l.Ranges.map(r => [r.StartPos, r.EndPos, r.XVisible, r.XEnd, r.W]) })) })) });
  const target = () => paragraphs().find(p => p.GetText().includes('office affine')) || paragraphs().find(p => p.GetText().length > 100) || paragraphs()[0];
  let inputMode = "paste", initial = null, keyObserver = null, keyListener = null, currentKey = null, aborted = false;
  const keyRows = [], eventRows = [];
  function guard(actionMs = 0, largePaint = false) {
    if (aborted) throw Error('Campanha interrompida pelo supervisor.');
    if (performance.now() > deadline) throw Error('Prazo absoluto da campanha excedido.');
    if (actionMs > (largePaint ? 5000 : 1000)) throw Error('Limite de tempo por ação excedido: ' + actionMs);
    if (performance.memory?.usedJSHeapSize > 1073741824) throw Error('Limite de heap excedido.');
    const s = phase.stats();
    if (s.bytes > 8388608 || s.entries > 1024) throw Error('Limite do cache excedido.');
  }
  async function settle() {
    const start = performance.now();
    while (doc.FullRecalc.Id !== null) {
      if (performance.now() - start > 15000) throw Error('Recálculo não concluiu.');
      guard(); await frame();
    }
    await frame(); await frame(); guard();
  }
  function paint() {
    drawing.ClearCachePages();
    const start = performance.now();
    for (let page = 0; page < doc.GetPagesCount(); page++) drawing.StartRenderingPage(page);
    const ms = performance.now() - start; guard(ms, doc.GetPagesCount() > 10); return ms;
  }
  const stats = () => ({ phase: phase.stats(), heap: performance.memory?.usedJSHeapSize ?? null, pages: doc.GetPagesCount(), paragraphs: paragraphs().length, history: AscCommon.History.Index, nativeObjects: Object.keys(AscCommon.g_oTableId.m_aPairs).length, nativeHistoryBytes: AscCommon.History.BinaryWriter.GetCurPosition(), historyPoints: AscCommon.History.Points.length });
  async function setMode(enabled) {
    phase.enabled = enabled;
    AscCommon.g_fontManager.ClearFontsRasterCache();
    await settle(); paint(); await settle();
    if (initial === null) initial = geometry();
    if (geometry() !== initial) throw Error('Troca de fase alterou texto ou geometria.');
  }
  function selectTarget() {
    const p = target(); p.Document_SetThisElementCurrent(false); p.MoveCursorToStartPos(false);
    return p;
  }
  async function editUndo(record = true) {
    const p = selectTarget(), before = p.GetText();
    let start = performance.now(); inputMode === 'paste' ? api.asc_AddText('x') : doc.EnterText(120); const editSync = performance.now() - start;
    await settle(); const editPaint = performance.now() - start;
    if (p.GetText() === before) throw Error('Edição não alterou o alvo.');
    start = performance.now(); api.Undo(); const undoSync = performance.now() - start;
    await settle(); const undoPaint = performance.now() - start;
    if (p.GetText() !== before) throw Error('Undo não restaurou o texto.');
    guard(Math.max(editPaint, undoPaint));
    return record ? { editSync, editPaint, undoSync, undoPaint } : null;
  }
  async function block(enabled, n = 20) {
    guard(); await setMode(enabled);
    const out = { enabled, cold: [], warm: [], edits: [], scroll: [], before: stats() };
    for (let i = 0; i < 3; i++) {
      AscCommon.g_fontManager.ClearFontsRasterCache(); out.cold.push(paint()); out.warm.push(paint()); await frame();
    }
    for (let i = 0; i < 2; i++) await editUndo(false);
    for (let i = 0; i < n; i++) out.edits.push(await editUndo());
    for (let i = 0; i < 8; i++) {
      const recalc = doc.GetRecalcId(), masks = phase.stats().misses;
      const y = i % 2 ? 0 : Math.min(700, word.m_dScrollY_max), start = performance.now();
      word.m_oScrollVerApi.scrollToY(y); const sync = performance.now() - start;
      await frame(); await frame(); const twoFrames = performance.now() - start;
      if (doc.GetRecalcId() !== recalc) throw Error('Rolagem disparou recálculo.');
      out.scroll.push({ sync, twoFrames, target: y, actual: word.m_dScrollY, newMasks: phase.stats().misses - masks }); guard(twoFrames);
    }
    word.m_oScrollVerApi.scrollToY(0); await settle();
    out.after = stats(); out.geometryUnchanged = geometry() === initial;
    if (!out.geometryUnchanged) throw Error('O bloco não restaurou a geometria.');
    return out;
  }
  function observeKeys() {
    if (keyListener) return;
    keyListener = event => {
      if (event.key !== 'x') return;
      const row = { trusted: event.isTrusted, start: event.timeStamp, enabled: phase.enabled, processingStart: performance.now() };
      keyRows.push(row);
      requestAnimationFrame(() => requestAnimationFrame(() => { row.twoFrames = performance.now() - event.timeStamp; }));
    };
    document.addEventListener('keydown', keyListener, true);
    if (PerformanceObserver.supportedEntryTypes.includes('event')) {
      keyObserver = new PerformanceObserver(list => {
        for (const e of list.getEntries()) if (e.name === 'keydown' && e.interactionId) eventRows.push({ start: e.startTime, duration: e.duration, processing: e.processingEnd - e.processingStart, inputDelay: e.processingStart - e.startTime, interactionId: e.interactionId });
      });
      keyObserver.observe({ type: 'event', durationThreshold: 16, buffered: false });
    }
  }
  async function prepareKey(enabled) {
    if (phase.enabled !== enabled) await setMode(enabled);
    await settle(); const p = selectTarget();
    api.asc_enableKeyEvents(true); document.getElementById('area_id').focus();
    currentKey = { before: p.GetText(), p, index: keyRows.length, enabled }; return { ready: true, beforeLength: currentKey.before.length };
  }
  async function finishKey() {
    const p = currentKey.p; await settle();
    const actual = p.GetText(), typed = actual !== currentKey.before;
    if (typed) api.Undo();
    await settle();
    const row = keyRows[currentKey.index];
    if (!typed || !row?.trusted || p.GetText() !== currentKey.before) throw Error('Entrada real não comprovada: ' + JSON.stringify({ typed, row, restored: p.GetText() === currentKey.before }));
    const timing = eventRows.filter(e => Math.abs(e.start - row.start) < 1).at(-1) || null;
    guard(row.twoFrames || 0); return { ...row, eventTiming: timing, textRestored: true, chars: actual.length - currentKey.before.length };
  }
  async function repeatUse(seconds = 180, enabled = true) {
    await setMode(enabled); const start = performance.now(), samples = [], initialStats = stats(); let actions = 0;
    while (performance.now() - start < seconds * 1000) {
      await editUndo(false); actions += 2;
      const y = actions % 4 ? 0 : Math.min(700, word.m_dScrollY_max);
      const recalc = doc.GetRecalcId(); word.m_oScrollVerApi.scrollToY(y); await frame();
      if (doc.GetRecalcId() !== recalc) throw Error('Recálculo inesperado na rolagem do uso repetido.');
      if (!samples.length || performance.now() - start - samples.at(-1).elapsed > 15000) samples.push({ elapsed: performance.now() - start, actions, ...stats() });
      guard();
    }
    word.m_oScrollVerApi.scrollToY(0); await settle();
    const result = { elapsed: performance.now() - start, actions, initialStats, finalStats: stats(), samples, geometryUnchanged: geometry() === initial };
    if (!result.geometryUnchanged) throw Error('Uso repetido alterou a geometria.'); return result;
  }
  function cleanup() {
    if (keyListener) document.removeEventListener('keydown', keyListener, true);
    keyObserver?.disconnect(); keyListener = null; keyObserver = null;
  }
  return { setInputMode: mode => { if (!["paste","key"].includes(mode)) throw Error("Unknown input path"); inputMode=mode; }, block, setMode, stats, settle, observeKeys, prepareKey, finishKey, repeatUse, cleanup, geometry, abort: () => { aborted = true; } };
})()

export const version = '10.0.0-169';
export const hashes = {
  html: 'b33ed101b28245abc6213ee8ffcc47a9889656cf77d36227cf25429155d0ecbe',
  header: '645add8254358f7fe6e11b19e30ca54542d5cc95fa864d0f8c15708f6717a262'
};

export const wordPreferences = {
  'de-settings-unit': '1', 'de-hidden-leftmenu': '1', 'de-hidden-rulers': '1',
  'de-quick-access-save': '0', 'de-quick-access-print': '0', 'de-quick-access-quick-print': '0',
  'de-quick-access-undo': '1', 'de-quick-access-redo': '1', 'de-quick-access-download': '1',
};
export function seedPreferences(storage, preferences, force = false) {
  try {
    for (const [key, value] of Object.entries(preferences)) {
      if (force ? storage.getItem(key) !== value : storage.getItem(key) === null) storage.setItem(key, value);
    }
  } catch { /* The editor can still start when storage is blocked. */ }
}

function installPdfTocUpdate() {
  function onSdkLoad(event) {
    const script = event.target;
    if (script.tagName !== 'SCRIPT' || !script.src ||
        !/\/sdkjs\/word\/sdk-all(?:-min)?\.js$/.test(new URL(script.src).pathname)) return;
    const api = window.Asc?.asc_docs_api?.prototype;
    if (typeof api?.asc_DownloadAs !== 'function' || typeof api.asc_UpdateTableOfContents !== 'function') return;
    document.removeEventListener('load', onSdkLoad, true);
    const downloadAs = api.asc_DownloadAs;
    const { PDF, PDFA } = window.Asc.c_oAscFileType;
    const downloadAction = window.Asc.c_oAscAsyncAction.DownloadAs;
    const deferredExports = new WeakSet();
    const notify = status => window.parent.postMessage({ type: 'onlyoffice-pdf-export', status }, '*');
    api.asc_DownloadAs = function (options) {
      const format = options?.fileType;
      if (format !== PDF && format !== PDFA || this.isViewMode) return downloadAs.call(this, options);
      if (deferredExports.has(this) || this.isLongAction()) return;
      const word = this.WordControl;
      if (word?.ReaderModeCurrent === 1) return downloadAs.call(this, options);
      const fields = word?.m_oLogicDocument?.GetAllTablesOfContentsInDoc();
      if (!fields?.length) return downloadAs.call(this, options);
      for (const field of fields) this.asc_UpdateTableOfContents(true, field);
      const drawing = word.m_oDrawingDocument;
      if (!drawing?.m_bIsDocumentCalculating) return downloadAs.call(this, options);

      // The native print queue toggles reader mode. Export after pagination has settled.
      const finish = status => {
        clearTimeout(exportTimeout);
        deferredExports.delete(this);
        notify(status);
      };
      const stopExport = status => {
        if (!exportTimeout) return;
        this.asc_unregisterCallback('asc_onEndAction', onEndAction);
        finish(status);
        exportTimeout = null;
      };
      const onEndAction = (_type, action) => {
        if (action !== downloadAction) return;
        queueMicrotask(() => stopExport('ready'));
      };
      let exportTimeout;
      const onEndCalculate = () => queueMicrotask(() => {
        if (drawing.m_bIsDocumentCalculating || !paginationTimeout) return;
        clearTimeout(paginationTimeout);
        paginationTimeout = null;
        this.asc_unregisterCallback('asc_onEndCalculate', onEndCalculate);
        if (word.ReaderModeCurrent === 1 || this.isLongAction()) { finish('failed'); return; }
        this.asc_registerCallback('asc_onEndAction', onEndAction);
        exportTimeout = setTimeout(() => stopExport('failed'), 60000);
        try { downloadAs.call(this, options); }
        catch (error) {
          stopExport('failed');
          throw error;
        }
      });
      let paginationTimeout = setTimeout(() => {
        paginationTimeout = null;
        this.asc_unregisterCallback('asc_onEndCalculate', onEndCalculate);
        finish('failed');
      }, 30000);
      deferredExports.add(this);
      notify('waiting');
      this.asc_registerCallback('asc_onEndCalculate', onEndCalculate);
    };
  }
  document.addEventListener('load', onSdkLoad, true);
}

function notifyDocumentFocus() {
  if (window.parent === window) return;
  const origin = new URLSearchParams(location.search).get('parentOrigin');
  if (!origin) return;
  const notify = () => window.parent.postMessage({ type: 'onlyoffice-document-focus' }, origin);
  window.addEventListener('focus', notify);
  document.addEventListener('pointerdown', notify, { capture: true, passive: true });
}

export function patchHeader(source, { preferences = wordPreferences, force = true } = {}) {
  const anchor = '</head>';
  if (source.split(anchor).length !== 2) throw new Error('Cabeçalho incompatível; nenhuma adaptação aproximada foi aplicada.');
  return source.replace(anchor, `<style id="onlyoffice-local-header">
[data-layout-name="header-editMode"],
[data-layout-name="header-user"],
#slot-btn-back { visibility: hidden !important; }
.toolbar .box-tabs .extra.left .logo,
.toolbar .box-tabs #slot-btn-search { display: none !important; }
</style>
<script id="onlyoffice-local-editor-preferences">try{(${seedPreferences.toString()})(localStorage,${JSON.stringify(preferences)},${force});}catch(e){}</script>
<script id="onlyoffice-local-document-focus">(${notifyDocumentFocus.toString()})();</script>
<script id="onlyoffice-local-pdf-toc">(${installPdfTocUpdate.toString()})();</script>
${anchor}`);
}

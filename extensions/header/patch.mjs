export const version = '10.0.0-169';
export const hashes = {
  html: 'b33ed101b28245abc6213ee8ffcc47a9889656cf77d36227cf25429155d0ecbe',
  header: '645add8254358f7fe6e11b19e30ca54542d5cc95fa864d0f8c15708f6717a262'
};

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
    const waitingForPagination = new WeakSet();
    api.asc_DownloadAs = function (options) {
      const format = options?.fileType;
      if (format !== PDF && format !== PDFA || this.isViewMode || this.isLongAction()) return downloadAs.call(this, options);
      if (waitingForPagination.has(this)) return;
      const word = this.WordControl;
      const fields = word?.m_oLogicDocument?.GetAllTablesOfContentsInDoc();
      if (!fields?.length) return downloadAs.call(this, options);
      for (const field of fields) this.asc_UpdateTableOfContents(true, field);
      const drawing = word.m_oDrawingDocument;
      if (!drawing?.m_bIsDocumentCalculating) return downloadAs.call(this, options);

      // The native print queue toggles reader mode. Export after pagination has settled.
      const onEndCalculate = () => queueMicrotask(() => {
        if (drawing.m_bIsDocumentCalculating || !waitingForPagination.delete(this)) return;
        this.asc_unregisterCallback('asc_onEndCalculate', onEndCalculate);
        downloadAs.call(this, options);
      });
      waitingForPagination.add(this);
      this.asc_registerCallback('asc_onEndCalculate', onEndCalculate);
    };
  }
  document.addEventListener('load', onSdkLoad, true);
}

export function patchHeader(source) {
  const anchor = '</head>';
  if (source.split(anchor).length !== 2) throw new Error('Cabeçalho incompatível; nenhuma adaptação aproximada foi aplicada.');
  // Preserve the occupied space so the native search control does not move.
  return source.replace(anchor, `<style id="onlyoffice-local-header">
[data-layout-name="header-editMode"],
[data-layout-name="header-user"],
#slot-btn-back { visibility: hidden !important; }
</style>
<script id="onlyoffice-local-pdf-toc">(${installPdfTocUpdate.toString()})();</script>
${anchor}`);
}

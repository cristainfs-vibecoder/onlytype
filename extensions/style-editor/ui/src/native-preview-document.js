// The SDK uses CDocument(drawing, false) for auxiliary print/merge documents.
// It owns its layout/controllers and does not become the active editor document.
export function createNativePreviewDocument(host, scene, width, height, margin) {
  const live = host.Asc.editor.getLogicDocument();
  const drawing = Object.create(live.GetDrawingDocument());
  drawing.m_arrPages = [];
  // Same drawing callbacks as the native print-selection renderer, without UI.
  for (const method of ['OnStartRecalculate', 'OnRecalculatePage', 'OnEndRecalculate', 'ClearCachePages', 'FirePaint', 'TargetStart', 'TargetEnd', 'UpdateTarget', 'SetTargetColor', 'SetTargetSize', 'SetTextSelectionOutline', 'scrollToTarget']) drawing[method] = () => {};
  const document = new host.AscWord.CDocument(drawing, false);
  drawing.m_oLogicDocument = document;
  document.TurnOffInterfaceEvents = true;
  document.TurnOffRecalcCurPos = true;
  document.UpdateTargetOnRecalculate = false;
  document.TrackRevisions = false;
  document.NumeralType = live.NumeralType;
  document.UseTextShd = live.UseTextShd;
  document.TurnOffSpellCheck();
  document.Settings = Object.assign(Object.create(live.Settings), { LogicDocument: document });
  document.theme = live.theme.createDuplicate();
  document.clrSchemeMap = live.clrSchemeMap.createDuplicate();
  document.Styles = scene.styles; document.Styles.LogicDocument = document;
  document.Numbering = scene.numbering; document.Numbering.LogicDocument = document;
  document.SectPr.SetPageSize(width, height);
  document.SectPr.SetPageMargins(margin, margin, margin, margin);
  document.Content.length = 0;
  return document;
}

export function recalculateNativePreviewDocument(host, document, maximum) {
  const flag = 'NATIVE_EDITOR_ENJINE_SYNC_RECALC';
  const hadFlag = Object.prototype.hasOwnProperty.call(host, flag), previous = host[flag];
  try {
    // Native synchronous print path; never leave a recalculation on a timer
    // after leaving the caller's NoHistory section.
    host[flag] = true;
    document.UpdateAllSectionsInfo();
    document.RecalculateAllAtOnce(true, maximum);
    return { pages: Math.min(document.Pages.length, maximum), truncated: document.Pages.length > maximum || document.FullRecalc.Continue };
  } finally {
    if (hadFlag) host[flag] = previous;
    else delete host[flag];
  }
}

export function disposeNativePreviewDocument(host, document) {
  for (const [owner, key] of [[document.FullRecalc, 'Id'], [document.HdrFtrRecalc, 'Id'], [document.Statistics, 'Id'], [document.Statistics, 'PagesId']]) {
    if (owner[key] !== null && owner[key] !== undefined) host.clearTimeout(owner[key]);
    owner[key] = null;
  }
}

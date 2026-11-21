import { createNativePreviewDocument, recalculateNativePreviewDocument, disposeNativePreviewDocument } from './native-preview-document.js';
import { createNativePreviewTable, tablePreviewRows, nativeTablePreviewCells, nativeTablePreviewBands } from './native-table-preview.js';

// Uses the installed Word layout and text drawing classes. The fragment is
// transient: it never enters the document catalog, selection or history.
export function renderNativePreview(host, canvas, scene) {
  const api = host.Asc.editor, document = api.getLogicDocument();
  const common = host.AscCommon, word = host.AscWord;
  const viewportWidth = scene.width || 352, ratio = common.AscBrowser.retinaPixelRatio || 1;
  let width = viewportWidth;
  const mmPerPixel = common.g_dKoef_pix_to_mm, margin = (scene.marginPixels || 0) * common.g_dKoef_pix_to_mm || 5;
  const body = !scene.independentRows, pagePixels = scene.pagePixels || 380, gap = 12, maximumHeight = 8192;
  const pageHeight = pagePixels * mmPerPixel;
  const history = document.StartNoHistoryMode(), marks = api.ShowParaMarks;
  const collaboration = common.CollaborativeEditing, statePool = word.ParagraphStatePool;
  // NoHistory still tracks collaborative positions. Auxiliary content must
  // never enter that registry or the live paragraph pool (which keeps canvases).
  collaboration.StopTrackingPositions();
  word.ParagraphStatePool = Object.assign(Object.create(statePool), { wrap: [], endInfo: [], draw: [] });
  let auxiliary;
  try {
    api.ShowParaMarks = false;
    const styles = scene.styles || Object.create(document.GetStyles());
    if (!scene.styles) styles.Style = Object.create(styles.Style);
    const numbering = scene.numbering || Object.create(document.GetNumbering());
    const owner = body ? (auxiliary = createNativePreviewDocument(host, { styles, numbering }, width * mmPerPixel, pageHeight, margin)) : scene.owner || Object.create(document);
    scene.owner = owner;
    styles.LogicDocument = owner;
    numbering.LogicDocument = owner;
    owner.Styles = styles; owner.Numbering = numbering;
    if (!body) {
      owner.NumberingCollection = new word.CNumberingCollection(owner);
      owner.Spelling = new word.CDocumentSpellChecker();
      owner.Layout = Object.create(document.Layout); owner.Layout.LogicDocument = owner;
      const drawing = Object.create(document.GetDrawingDocument()); drawing.m_oLogicDocument = owner;
      owner.DrawingDocument = drawing;
      owner.DrawingObjects = Object.create(document.DrawingObjects);
      owner.DrawingObjects.graphicPages = []; owner.DrawingObjects.document = owner; owner.DrawingObjects.drawingDocument = drawing;
    }
    const rows = scene.tableStyleId ? tablePreviewRows.flat().map(text => ({ text })) : scene.rows || [
      { styleId: styles.Get_Default_Paragraph(), text: 'O texto também organiza o pensamento.' },
      { styleId: scene.styleId, text: 'Uma boa leitura: ação, ciência, office, ABC, 0123456789, 1/2 e 3/4.' },
      { styleId: scene.nextStyleId || styles.Get_Default_Paragraph(), text: 'O próximo parágrafo continua a leitura.' },
    ];
    // Each text context starts a native sequence and retains StartOverride.
    const contents = [], paragraphs = [];
    if (scene.tableStyleId) {
      paragraphs.push(...createNativePreviewTable(host, owner, scene.tableStyleId, width * mmPerPixel - 2 * margin));
      contents.push(owner);
    } else for (const group of scene.rowGroups || (scene.independentRows ? rows.map(row => [row]) : [rows])) {
      const content = body ? owner : new host.AscCommonWord.CHeaderFooter(document.HdrFtr, owner, owner.DrawingDocument, common.hdrftr_Header).Content;
      content.Content.length = 0; contents.push(content);
      for (const [index, row] of group.entries()) {
        const paragraph = new word.Paragraph(content, false);
        content.Internal_Content_Add(index, paragraph, false);
        paragraph.Style_Add(row.styleId, false);
        if (row.numPr) { paragraph.Pr.NumPr = new word.NumPr(row.numPr.id, row.numPr.level); paragraph.Recalc_CompileParaPr(); }
        if (row.spaceAfter !== undefined) { paragraph.Pr.Spacing.After = row.spaceAfter * 25.4 / 72; paragraph.Recalc_CompileParaPr(); }
        for (const [runIndex, segment] of (row.runs || [{ text: row.text, characterStyleId: row.characterStyleId }]).entries()) {
          const run = new word.ParaRun(paragraph, false);
          if (segment.characterStyleId) run.Pr.RStyle = segment.characterStyleId;
          if (row.fontSize !== undefined) run.Pr.FontSize = run.Pr.FontSizeCS = row.fontSize;
          paragraph.Add_ToContent(runIndex, run); run.AddText(segment.text);
        }
        paragraphs.push(paragraph);
      }
    }
    if (!body) owner.Content = paragraphs;
    const fontNames = {}, scheme = owner.Get_Theme().themeElements.fontScheme;
    for (const paragraph of paragraphs) {
      for (const properties of [paragraph.Get_CompiledPr2(false).TextPr, ...paragraph.Content.map(run => run.Get_CompiledPr?.(false)).filter(Boolean)]) {
        const text = properties.Copy(); text.ReplaceThemeFonts(scheme); text.Document_Get_AllFontNames(fontNames);
      }
      if (paragraph.GetNumPr()) { const marker = paragraph.GetNumberingTextPr().Copy(); marker.ReplaceThemeFonts(scheme); marker.Document_Get_AllFontNames(fontNames); }
    }
    host.AscFonts.FontPickerByCharacter.checkTextLight(rows.map((row, index) => row.text + paragraphs[index].GetNumberingText()).join(' '));
    const fonts = Object.keys(fontNames).map(name => new host.AscFonts.CFont(host.AscFonts.g_fontApplication.GetFontInfoName(name)));
    host.AscFonts.FontPickerByCharacter.extendFonts(fonts);
    if (common.g_font_loader.CheckFontsNeedLoading(fonts)) return { fontsNeeded: fonts };
    // Fit the native hierarchy as a whole. Its own indents and typography
    // determine the logical width; graphics zoom changes only the viewport.
    if (scene.fitToViewport && !body) width = Math.max(width, ...paragraphs.map(paragraph =>
      (paragraph.RecalculateMinMaxContentWidth().Max + 2 * margin) / mmPerPixel));
    let bottom = margin, pages = 1, truncated = false;
    if (body) {
      ({ pages, truncated } = recalculateNativePreviewDocument(host, owner, Math.min(20, Math.floor((maximumHeight + gap) / (pagePixels + gap)))));
    } else {
      const layout = () => {
        bottom = margin;
        for (const content of contents) {
          content.Reset(margin, bottom, width * mmPerPixel - margin, 10000);
          content.Recalculate_Page(0, true);
          bottom += content.GetSummaryHeight();
        }
      };
      layout();
      if (scene.fitToViewport) {
        // Min/max text width omits the numbering element. Its native layout
        // supplies the marker plus separator/tab advance after this pass.
        const required = Math.max(width, ...paragraphs.map(paragraph =>
          (paragraph.RecalculateMinMaxContentWidth().Max + Math.max(0, paragraph.Numbering?.WidthVisible || 0) + 2 * margin) / mmPerPixel));
        if (required > width + .01) { width = required; layout(); }
      }
      truncated = (bottom + margin) / mmPerPixel > maximumHeight;
    }
    const naturalHeight = body ? pages * pagePixels + (pages - 1) * gap : Math.max(pagePixels, Math.min(maximumHeight, Math.ceil((bottom + margin) / mmPerPixel)));
    const zoom = scene.fitToViewport && !body ? Math.min(1, viewportWidth / width, pagePixels / naturalHeight) : 1;
    const outputWidth = scene.fitToViewport ? viewportWidth : width;
    const height = scene.fitToViewport ? pagePixels : naturalHeight;
    canvas.width = Math.round(outputWidth * ratio); canvas.height = Math.round(height * ratio);
    canvas.style.width = outputWidth + 'px'; canvas.style.height = height + 'px';
    const context = canvas.getContext('2d'); context.fillStyle = body ? '#d9d9d9' : '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
    const graphicsFor = (context, pixels, millimeters) => {
      const graphics = new common.CGraphics();
      graphics.init(context, Math.round(outputWidth * ratio), Math.round(pixels * ratio), outputWidth * mmPerPixel / zoom, millimeters / zoom);
      graphics.m_oFontManager = common.g_fontManager; graphics.transform(1, 0, 0, 1, 0, 0);
      return graphics;
    };
    if (body) {
      // Reuse one detached bitmap to stack native page drawings, without
      // changing native coordinates or drawing a second version of the text.
      const page = canvas.ownerDocument.createElement('canvas');
      page.width = canvas.width; page.height = Math.round(pagePixels * ratio);
      const pageContext = page.getContext('2d');
      for (let index = 0; index < pages; index++) {
        pageContext.fillStyle = '#ffffff'; pageContext.fillRect(0, 0, page.width, page.height);
        const graphics = graphicsFor(pageContext, pagePixels, pageHeight);
        for (const block of owner.Content) {
          const relativePage = index - block.GetAbsolutePage(0);
          if (relativePage >= 0 && relativePage < block.Pages.length) block.Draw(relativePage, graphics);
        }
        context.drawImage(page, 0, Math.round(index * (pagePixels + gap) * ratio));
      }
    } else {
      const graphics = graphicsFor(context, height, height * mmPerPixel);
      for (const content of contents) content.Draw(0, graphics);
    }
    return { width:outputWidth, height, mmPerPixel:mmPerPixel / zoom, zoom, pageCount: body ? pages : undefined, truncated, tableBands:scene.tableStyleId ? nativeTablePreviewBands(owner.Content[0]) : undefined, tableCells:scene.tableStyleId ? nativeTablePreviewCells(owner.Content[0]) : undefined, paragraphs: paragraphs.map((paragraph, index) => {
      const compiled = paragraph.Get_CompiledPr();
      const first = paragraph.Pages.findIndex(page => page.EndLine >= page.StartLine);
      const page = first >= 0 ? paragraph.GetAbsolutePage(first) : undefined;
      const rawBounds = paragraph.Pages[first]?.Bounds;
      const offset = body && page !== undefined ? page * (pagePixels + gap) * mmPerPixel : 0;
      const bounds = rawBounds && { ...rawBounds, Top: rawBounds.Top + offset, Bottom: rawBounds.Bottom + offset };
      return { text: rows[index].text, level:rows[index].level, number: paragraph.GetNumberingText(), fontSize: compiled.TextPr.FontSize,
        fontSizeCS: compiled.TextPr.FontSizeCS, left: compiled.ParaPr.Ind.Left, right: compiled.ParaPr.Ind.Right, firstLine: compiled.ParaPr.Ind.FirstLine,
        pageBreakBefore: compiled.ParaPr.PageBreakBefore, keepNext: compiled.ParaPr.KeepNext, keepLines: compiled.ParaPr.KeepLines, widows: compiled.ParaPr.WidowControl, pages: paragraph.Pages.length,
        beforeLines: compiled.ParaPr.Spacing.BeforeLines, bidi: compiled.ParaPr.Bidi, page, bounds,
        runs: paragraph.Content.filter(run => run.Get_CompiledPr).map(run => { const text = run.Get_CompiledPr(false); return { fontSize: text.FontSize, fontSizeCS: text.FontSizeCS }; }) };
    }) };
  } finally {
    try {
      if (auxiliary) disposeNativePreviewDocument(host, auxiliary);
      const shaper = word.ParagraphTextShaper;
      // The native shaper keeps its last paragraph after FlushWord. Release
      // only our transient context, using the same reset as native Shape().
      if (scene.owner && shaper.Paragraph?.GetLogicDocument() === scene.owner) shaper.Init(false);
    } finally {
      word.ParagraphStatePool = statePool;
      collaboration.StartTrackingPositions();
      api.ShowParaMarks = marks;
      document.EndNoHistoryMode(history);
    }
  }
}

export async function updateNativePreview(host, canvas, scene, isCurrent = () => true) {
  if (!isCurrent()) return null;
  let result = renderNativePreview(host, canvas, scene);
  if (result.fontsNeeded) {
    await new Promise(resolve => {
      const loader = new host.AscCommon.CGlobalFontLoader();
      loader.put_Api(host.Asc.editor);
      loader.LoadDocumentFonts2(result.fontsNeeded, host.Asc.c_oAscAsyncActionType.Information, resolve);
    });
    if (!isCurrent()) return null;
    result = renderNativePreview(host, canvas, scene);
    if (result.fontsNeeded) throw Error('O motor não concluiu o carregamento das fontes da prévia.');
  }
  return result;
}

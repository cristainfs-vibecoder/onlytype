// Internal adapter for the pinned ONLYOFFICE 10.0.0-169. The engine has no
// command that resets every occurrence of a style, so this one walks the
// engine's own paragraph list and reuses its native resets in one action.
const reviewtype_Remove = 0x01; // Run.js, pinned engine review type.
// Types.js: note references in the text and note numbers inside notes.
const noteMarks = new Set([0x0039, 0x0049, 0x0040, 0x004a]);

function target(host, name) {
  const api = host.Asc?.editor || host.editor;
  const document = api?.WordControl?.m_oLogicDocument;
  if (!document?.CanEdit()) return null;
  const styles = document.GetStyles();
  const id = styles.GetStyleIdByName(name, false);
  const type = styles.Get(id)?.GetType();
  const kind = type === host.AscWord.styletype_Paragraph ? 'paragraph' : type === host.AscWord.styletype_Character ? 'character' : null;
  return kind && { document, styles, id, kind };
}

// Main story, tables, headers/footers and notes, as the engine enumerates them,
// without text already deleted in review. Glossary building blocks are not
// document text and stay untouched. Paragraph occurrences are paragraphs;
// character occurrences are continuous stretches of runs with the style.
function collect({ document, styles, id, kind }) {
  const paragraphs = [];
  const runs = [];
  let count = 0;
  const defaultParagraph = styles.GetDefaultParagraph();
  for (const paragraph of new Set(document.GetAllParagraphs({ All: true }))) {
    // GetReviewType reads only the paragraph mark. A deleted mark can still
    // follow live text; skip only when no live content (including the mark) remains.
    const markRemoved = paragraph.GetReviewType() === reviewtype_Remove;
    if (markRemoved && !paragraph.CheckRunContent(run =>
      run.GetReviewType() !== reviewtype_Remove && run.Content.length > 0)) continue;
    if (kind === 'paragraph') {
      if ((paragraph.Pr.PStyle ?? defaultParagraph) === id) { paragraphs.push(paragraph); count++; }
      continue;
    }
    let previous = false;
    const before = runs.length;
    paragraph.CheckRunContent(run => {
      if (run.GetReviewType() === reviewtype_Remove) return false;
      const match = run.Pr.RStyle === id;
      if (match) { runs.push(run); if (!previous) count++; }
      previous = match;
      return false;
    });
    if (runs.length > before || (!markRemoved && paragraph.TextPr.Value.RStyle === id)) paragraphs.push(paragraph);
  }
  return { paragraphs, runs, count };
}

export function countStyleOccurrences(host, name) {
  const style = target(host, name);
  return style ? collect(style).count : 0;
}

function noteStyles(styles) {
  return new Set([styles.GetDefaultFootnoteReference(), styles.GetDefaultEndnoteReference()].filter(id => id != null));
}

function isNoteReference(run, notes) {
  return notes.has(run.Pr.RStyle) || run.Content.some(item => noteMarks.has(item.Type));
}

// Note references keep their explicit vertical alignment in every mode.
function resetRun(run, hyperlink, all, id, note) {
  const vertAlign = note ? run.Pr.VertAlign : undefined;
  run.Clear_TextFormatting(hyperlink, all);
  if (id != null) run.Set_RStyle(id);
  if (vertAlign !== undefined) run.Set_VertAlign(vertAlign);
}

function resetParagraph(paragraph, { styles, id }, all) {
  // A drop cap is layout: its frame, letter size and exact line spacing stay.
  if (paragraph.IsDropCap()) return;
  const numbering = paragraph.Pr.NumPr?.Copy();
  const frame = paragraph.Pr.FramePr?.Copy();
  const { RStyle: markStyle, HighLight, HighlightColor } = paragraph.TextPr.Value;
  const kept = [];
  const hyperlink = styles.GetDefaultHyperlink();
  const notes = noteStyles(styles);
  paragraph.CheckRunContent(run => {
    // Equations keep their formatting, as in the native paragraph reset.
    if (run.GetReviewType() === reviewtype_Remove || run.IsMathRun()) return false;
    const note = isNoteReference(run, notes);
    const rstyle = (!all || note) && run.Pr.RStyle !== undefined ? run.Pr.RStyle : run.IsInHyperlink() ? hyperlink : undefined;
    kept.push([run, rstyle, note]);
    return false;
  });
  // A frame makes Style_Add clear every run, including deleted ones. Detach it
  // through history first; text is reset explicitly below, and layout restored.
  if (frame) paragraph.Set_FramePr2(undefined);
  // Style_Add is the native style reset, but it keeps every direct property
  // for the default list style. Resetting through the default paragraph style
  // and then setting the style without deleting covers every style alike.
  paragraph.Style_Add(styles.GetDefaultParagraph());
  paragraph.Style_Add(id, true);
  // Lists are content, not manual formatting: restore the original numbering.
  // SetNumPr cannot express a level-only override (undefined NumId removes
  // numbering), so the whole native property set is written back.
  if (numbering) {
    const pr = paragraph.Pr.Copy(true);
    pr.NumPr = numbering;
    paragraph.SetDirectParaPr(pr);
  }
  if (frame) paragraph.Set_FramePr2(frame);
  // Direct formatting goes and, as in Word, character styles (runs and the
  // paragraph mark) and highlight stay. With `all`, nothing prevails over the
  // style except language, hyperlinks and note references. Reset per run because
  // inline containers drop the native arguments and paragraph resets include deletions.
  for (const [run, rstyle, note] of kept) resetRun(run, hyperlink, all, rstyle, note);
  clearParagraphMark(paragraph, all, { HighLight, HighlightColor }, all ? undefined : markStyle);
}

function clearParagraphMark(paragraph, all, { HighLight, HighlightColor }, id) {
  if (paragraph.GetReviewType() === reviewtype_Remove) return;
  paragraph.TextPr.Clear_Style();
  if (id !== undefined) paragraph.TextPr.SetRStyle(id);
  if (!all) {
    if (HighLight !== undefined) paragraph.TextPr.Set_HighLight(HighLight);
    if (HighlightColor !== undefined) paragraph.TextPr.SetHighlightColor(HighlightColor);
  }
}

// `all` also removes character styles and highlight applied over the style.
export function clearStyleDirectFormatting(host, name, { all = false, emptyResult = 0 } = {}) {
  const style = target(host, name);
  if (!style) return emptyResult;
  const { document } = style;
  let found;
  if (document.Document_Is_SelectionLocked(host.AscCommon.changestype_None, {
    Type: host.AscCommon.changestype_2_ElementsArray_and_Type,
    // The native checker reads Elements after opening its lock check. Repeated
    // reads share this one collection, including paragraph-mark-only targets.
    get Elements() { return (found ||= collect(style)).paragraphs; }, CheckType: host.AscCommon.changestype_Paragraph_Properties
  })) return 0;
  if (!found?.count) return emptyResult;

  let completed;
  document.StartAction(host.AscDFH.historydescription_Document_ClearFormatting);
  try {
    if (style.kind === 'paragraph') {
      for (const paragraph of found.paragraphs) resetParagraph(paragraph, style, all);
    } else {
      const notes = noteStyles(style.styles);
      for (const run of found.runs) resetRun(run, null, all, style.id, isNoteReference(run, notes));
      for (const paragraph of found.paragraphs) {
        if (paragraph.TextPr.Value.RStyle === style.id) clearParagraphMark(paragraph, all, paragraph.TextPr.Value, style.id);
      }
    }
    document.Recalculate();
    document.UpdateInterface();
  } catch (error) {
    document.CancelAction();
    throw error;
  } finally {
    completed = document.FinalizeAction();
  }
  return completed === false ? 0 : found.count;
}

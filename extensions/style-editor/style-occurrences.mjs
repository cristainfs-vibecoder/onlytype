// Internal adapter for the pinned ONLYOFFICE 10.0.0-169. The engine has no
// command that resets every occurrence of a style, so this one walks the
// engine's own paragraph list and reuses its native resets in one action.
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
  for (const paragraph of new Set(document.GetAllParagraphs({ All: true, DoNotAddRemoved: true }))) {
    if (kind === 'paragraph') {
      if ((paragraph.Pr.PStyle ?? defaultParagraph) === id) { paragraphs.push(paragraph); count++; }
      continue;
    }
    let previous = false;
    const before = runs.length;
    paragraph.CheckRunContent(run => {
      const match = run.Pr.RStyle === id;
      if (match) { runs.push(run); if (!previous) count++; }
      previous = match;
      return false;
    });
    if (runs.length > before || paragraph.TextPr.Value.RStyle === id) paragraphs.push(paragraph);
  }
  return { paragraphs, runs, count };
}

export function countStyleOccurrences(host, name) {
  const style = target(host, name);
  return style ? collect(style).count : 0;
}

function resetParagraph(paragraph, { styles, id }, all) {
  const numbering = paragraph.Pr.NumPr?.Copy();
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
  clearParagraphText(paragraph, all);
}

// Direct formatting goes and, as in Word, character styles (runs and the
// paragraph mark) and highlight stay. With `all`, nothing prevails over the
// style except the language and the native hyperlink look.
function clearParagraphText(paragraph, all) {
  if (all) { paragraph.Clear_TextFormatting(true); return; }
  const kept = [];
  paragraph.CheckRunContent(run => { if (run.Pr.RStyle !== undefined) kept.push([run, run.Pr.RStyle]); return false; });
  const mark = paragraph.TextPr.Value.RStyle;
  paragraph.Clear_TextFormatting(false);
  for (const [run, id] of kept) run.Set_RStyle(id);
  if (mark !== undefined) paragraph.TextPr.SetRStyle(mark);
}

// `all` also removes character styles and highlight applied over the style.
export function clearStyleDirectFormatting(host, name, { all = false } = {}) {
  const style = target(host, name);
  if (!style) return 0;
  const { document } = style;
  const found = collect(style);
  if (!found.count || document.Document_Is_SelectionLocked(host.AscCommon.changestype_None, {
    Type: host.AscCommon.changestype_2_ElementsArray_and_Type, Elements: found.paragraphs, CheckType: host.AscCommon.changestype_Paragraph_Properties
  })) return 0;

  let completed;
  document.StartAction(host.AscDFH.historydescription_Document_ClearFormatting);
  try {
    if (style.kind === 'paragraph') {
      for (const paragraph of found.paragraphs) resetParagraph(paragraph, style, all);
    } else {
      for (const run of found.runs) { run.Clear_TextFormatting(null, all); run.Set_RStyle(style.id); }
      for (const paragraph of found.paragraphs) {
        if (paragraph.TextPr.Value.RStyle !== style.id) continue;
        paragraph.TextPr.Clear_Style();
        paragraph.TextPr.SetRStyle(style.id);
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

// Internal adapter for the pinned ONLYOFFICE 10.0.0-169. The public remove API
// restores builtins instead of excluding them. All writes use native history.
export function excludeStyle(host, name, checkOnly = false) {
  const api = host.Asc?.editor || host.editor;
  const document = api?.WordControl?.m_oLogicDocument;
  const styles = document?.GetStyles();
  if (!styles || !document.CanEdit()) return false;
  const id = styles.GetStyleIdByName(name, false);
  const style = styles.Get(id);
  const paragraphDefault = styles.GetDefaultParagraph();
  const characterDefault = styles.GetDefaultCharacter();
  if (!style || ![host.AscWord.styletype_Paragraph, host.AscWord.styletype_Character].includes(style.GetType()) || style.GetHidden() === true
    || id === paragraphDefault || id === characterDefault) return false;
  if (checkOnly) return true;
  if (document.Document_Is_SelectionLocked(host.AscCommon.changestype_Document_Styles)) return false;

  const builtin = Boolean(host.AscWord.getDefaultStyleObject(name));
  let completed;
  document.StartAction(host.AscDFH.historydescription_Document_RemoveStyle);
  document.CheckActionLock();
  try {
    // Includes main story, tables, headers/footers and notes through the engine.
    const paragraphs = document.GetAllParagraphs({ All: true });
    for (const part of Object.values(document.GetGlossaryDocument().DocParts)) part.GetAllParagraphs({ All: true }, paragraphs);
    for (const paragraph of new Set(paragraphs)) {
      if (paragraph.Pr.PStyle === id) paragraph.Style_Remove();
      if (paragraph.Pr.PrChange?.PStyle === id) paragraph.SetPStyleToPrChange(undefined);
      if (paragraph.TextPr.Value.RStyle === id) paragraph.TextPr.SetRStyle(undefined);
      paragraph.CheckRunContent(run => {
        if (run.Pr.RStyle === id) run.SetRStyle(undefined);
        if (run.Pr.PrChange?.RStyle === id) {
          const previous = run.Pr.PrChange.Copy();
          previous.RStyle = undefined;
          run.SetPrChange(previous, run.Pr.ReviewInfo);
        }
        return false;
      });
    }
    for (const related of styles.GetRelatedStyles(id)) {
      if (!builtin && related.GetBasedOn() === id) {
        const parent = styles.Get(style.GetBasedOn());
        related.SetBasedOn(parent && parent !== style && parent !== related && parent.GetType() === related.GetType()
          ? parent.GetId() : related.GetType() === host.AscWord.styletype_Character ? characterDefault : paragraphDefault);
      }
      if (related.GetNext() === id) related.SetNext(paragraphDefault);
      if (!builtin && related.GetLink() === id) related.SetLink(undefined);
    }
    for (const abstract of Object.values(document.GetNumbering().AbstractNum)) {
      for (let level = 0; level < 9; level++) {
        if (abstract.GetLvl(level).GetPStyle() === id) abstract.SetLvlPStyle(level, undefined);
      }
    }
    if (builtin) {
      // Builtins are recreated on import. OOXML visibility persists their
      // exclusion while retaining the engine's required internal definitions.
      style.SetHidden(true);
      style.SetQFormat(false);
      style.SetSemiHidden(true);
      style.SetUnhideWhenUsed(false);
    } else {
      styles.Remove(id);
    }
    styles.Update_Interface(id);
    document.Recalculate();
    document.UpdateInterface();
  } catch (error) {
    document.CancelAction();
    throw error;
  } finally {
    completed = document.FinalizeAction();
  }
  return completed !== false;
}

function readPanelStyles() {
  try {
    const document = Api.GetDocument();
    const defaults = { text: JSON.parse(document.GetDefaultTextPr().ToJSON()), paragraph: JSON.parse(document.GetDefaultParaPr().ToJSON()) };
    const styles = document.GetAllStyles().filter(style => ['paragraph', 'character'].includes(style.GetType())).map(style => {
      const data = JSON.parse(style.ToJSON());
      const item = { id: data.styleId, name: style.GetName(), type: style.GetType(), base: data.basedOn, linked: Boolean(data.link), text: data.rPr || {}, paragraph: data.pPr || {} };
      const family = style.GetTextPr().GetFontFamily();
      if (family) item.text.fontFamily = family;
      const current = style.GetType() === 'paragraph' ? style.GetParaPr().GetNumPr() : null;
      if (current) {
        const numbering = JSON.parse(current.GetNumbering().ToJSON());
        const number = Object.values(numbering.num)[0];
        const levels = numbering.abstractNum[number.abstractNumId].lvl;
        item.numbering = { level: current.GetLevelIndex(), levels: levels.map(level => ({ listFormat: level.numFmt.val, listText: level.lvlText, listStart: level.start ?? 1, paragraph: level.pPr || {} })) };
      }
      return item;
    });
    return JSON.stringify({ styles, defaults });
  } catch (error) { return { error: 'Não foi possível ler os estilos: ' + error.message }; }
}

function readPanelCurrent() {
  try {
    const paragraph = Api.GetDocument().GetCurrentParagraph();
    const style = paragraph && paragraph.GetStyle();
    return style ? { id: JSON.parse(style.ToJSON()).styleId, name: style.GetName() } : {};
  } catch { return {}; }
}

function applyPanelStyle() {
  try {
    const document = Api.GetDocument();
    const style = document.GetStyle(Asc.scope.panelStyleName);
    if (!style || !['paragraph', 'character'].includes(style.GetType())) return { error: 'O estilo não está mais disponível.' };
    const range = document.GetRangeBySelect();
    if (style.GetType() === 'character') {
      if (!range) return { error: 'Selecione um trecho de texto para aplicar este estilo de caractere.' };
      if (!range.SetStyle(style)) return { error: 'O editor recusou a aplicação do estilo.' };
    } else {
      const selected = range ? range.GetAllParagraphs() : [document.GetCurrentParagraph()];
      if (!selected?.length || selected.some(paragraph => !paragraph)) return { error: 'Posicione o cursor em um parágrafo.' };
      for (const paragraph of selected) if (paragraph.SetStyle(style) !== true) return { error: 'O editor recusou a aplicação do estilo.' };
    }
    return { applied: true };
  } catch (error) { return { error: 'Não foi possível aplicar o estilo: ' + error.message }; }
}

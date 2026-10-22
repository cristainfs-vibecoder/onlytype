function readPanelStyles(api) {
  try {
    const document = (api || Api).GetDocument();
    const defaults = { text: JSON.parse(document.GetDefaultTextPr().ToJSON()), paragraph: JSON.parse(document.GetDefaultParaPr().ToJSON()) };
    const styles = document.GetAllStyles().filter(style => ['paragraph', 'run', 'character'].includes(style.GetType())).map(style => {
      const data = JSON.parse(style.ToJSON());
      const item = { id: data.styleId, name: style.GetName(), type: style.GetType() === 'run' ? 'character' : style.GetType(), base: data.basedOn, linked: Boolean(data.link), text: data.rPr || {}, paragraph: data.pPr || {} };
      const family = style.GetTextPr().GetFontFamily();
      if (family) item.text.fontFamily = family;
      const current = style.GetType() === 'paragraph' ? style.GetParaPr().GetNumPr() : null;
      if (current) {
        const numbering = JSON.parse(current.GetNumbering().ToJSON());
        const number = Object.values(numbering.num)[0];
        const levels = numbering.abstractNum[number.abstractNumId].lvl;
        item.numbering = { level: current.GetLevelIndex(), levels: levels.map(level => ({ listFormat: level.numFmt.val, listText: level.lvlText, listStart: level.start ?? 1, paragraph: level.pPr || {} })) };
      }
      return data.hidden === true ? null : item;
    }).filter(Boolean);
    let current = '';
    try {
      const paragraph = document.GetCurrentParagraph();
      const style = paragraph && paragraph.GetStyle();
      current = style ? style.GetName() : '';
    } catch {}
    return JSON.stringify({ styles, defaults, current });
  } catch (error) { return { error: 'Não foi possível ler os estilos: ' + error.message }; }
}

function applyPanelStyle(api, scope) {
  try {
    const document = (api || Api).GetDocument();
    const commandScope = scope || Asc.scope;
    const style = document.GetStyle(commandScope.panelStyleName);
    if (!style || JSON.parse(style.ToJSON()).hidden === true || !['paragraph', 'run', 'character'].includes(style.GetType())) return { error: 'O estilo não está mais disponível.' };
    const range = document.GetRangeBySelect();
    if (['run', 'character'].includes(style.GetType())) {
      if (!range || !range.GetText()) return { error: 'Selecione um trecho de texto para aplicar este estilo de caractere.' };
      if (api) return { validated: true };
      const text = Api.CreateTextPr();
      text.SetStyle(style);
      if (!range.SetTextPr(text)) return { error: 'O editor recusou a aplicação do estilo.' };
    } else {
      const selected = range ? range.GetAllParagraphs() : [document.GetCurrentParagraph()];
      if (!selected?.length || selected.some(paragraph => !paragraph)) return { error: 'Posicione o cursor em um parágrafo.' };
      if (api) return { validated: true };
      for (const paragraph of selected) {
        const applied = paragraph.SetStyle(style);
        if (applied !== paragraph && applied !== true) return { error: 'O editor recusou a aplicação do estilo.' };
      }
    }
    return { applied: true };
  } catch (error) { return { error: 'Não foi possível aplicar o estilo: ' + error.message }; }
}

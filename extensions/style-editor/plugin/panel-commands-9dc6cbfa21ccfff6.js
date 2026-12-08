function readPanelDefaults(api) {
  try {
    const document = (api || Api).GetDocument();
    return { defaults: { text: JSON.parse(document.GetDefaultTextPr().ToJSON()), paragraph: JSON.parse(document.GetDefaultParaPr().ToJSON()) } };
  } catch (error) { return { error: 'Não foi possível ler os padrões do documento: ' + error.message }; }
}

function readPanelStyles(api) {
  try {
    const document = (api || Api).GetDocument();
    const defaults = { text: JSON.parse(document.GetDefaultTextPr().ToJSON()), paragraph: JSON.parse(document.GetDefaultParaPr().ToJSON()) };
    // SDK 10.0.0-169: Builder has no default-comparison API; reach the public editor signals used by the native restore menu.
    const editor = document.Document?.GetApi?.();
    // SDK 10.0.0-169: the public API exposes no built-in role list; read the logic document's Styles.Default ids once.
    const builtInIds = new Set(Object.values(document.Document?.Styles?.Default || {}).flat());
    const styles = document.GetAllStyles().filter(style => ['paragraph', 'run', 'character', 'table', 'numbering'].includes(style.GetType())).map(style => {
      const data = JSON.parse(style.ToJSON());
      const item = { id: data.styleId, name: style.GetName(), type: style.GetType() === 'run' ? 'character' : style.GetType(), base: data.basedOn, linked: Boolean(data.link), text: data.rPr || {}, paragraph: data.pPr || {} };
      // Table defaults have no safe public reference catalog/comparison; never construct CStyles during a read.
      item.custom = data.customStyle === true ? true : editor?.asc_IsStyleDefault && editor?.asc_IsDefaultStyleChanged ? (editor.asc_IsStyleDefault(item.name) ? editor.asc_IsDefaultStyleChanged(item.name) : item.type === 'table' || builtInIds.has(item.id) ? null : true) : null;
      const family = style.GetTextPr().GetFontFamily();
      if (family) item.text.fontFamily = family;
      const current = ['paragraph', 'numbering'].includes(style.GetType()) ? style.GetParaPr().GetNumPr() : null;
      if (current) {
        const numbering = JSON.parse(current.GetNumbering().ToJSON());
        const number = Object.values(numbering.num)[0];
        const levels = numbering.abstractNum[number.abstractNumId].lvl;
        item.numbering = { level: Number.isInteger(current.GetLevelIndex()) ? current.GetLevelIndex() : 0, levels: levels.map(level => ({ listFormat: level.numFmt.val, listText: level.lvlText, listStart: level.start ?? 1, paragraph: level.pPr || {} })) };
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

function readPanelStyleUsage(api) {
  try {
    // SDK 10.0.0-169 internals are indispensable: Builder omits complete document/run traversal and implicit default ids.
    const document = (api || Api).GetDocument().Document;
    const styles = document.GetStyles(), used = new Set(), unknownTypes = new Set();
    const add = id => { if (id != null && styles.Get(id)) used.add(id); };
    const numbering = document.GetNumbering(), visited = new Set();
    const checkNumbering = id => {
      if (visited.has(id)) return;
      visited.add(id);
      // GetAbstractNum follows NumStyleLink and loses the original link; inspect the native registry before resolving it.
      const num = numbering?.GetNum(id);
      let abstract = num && numbering.AbstractNum?.[num.AbstractNumId];
      const nsid = abstract?.GetNsid();
      if (nsid && numbering.AbstractNumByNsid?.[nsid]) abstract = numbering.AbstractNumByNsid[nsid];
      if (!abstract) { unknownTypes.add('numbering'); return; }
      for (const link of [abstract.GetStyleLink(), abstract.GetNumStyleLink()]) if (link) {
        const style = styles.Get(link);
        if (!style || style.Get_Type() !== 2) { unknownTypes.add('numbering'); continue; } // SDK styletype_Numbering, not a paragraph's linked character style.
        add(link);
        const next = style.GetParaPr().NumPr;
        if (next?.IsValid()) checkNumbering(next.NumId);
      }
    };
    // One on-demand pass per native traversal; no basedOn/link expansion or default character style.
    for (const paragraph of document.GetAllParagraphs()) {
      add(paragraph.GetParagraphStyle() || styles.GetDefaultParagraph());
      const numPr = paragraph.GetNumPr(); // Effective NumPr includes numbering inherited from a paragraph style.
      if (numPr) checkNumbering(numPr.NumId);
    }
    for (const table of document.GetAllTables()) add(table.GetTableStyle() || styles.Get_Default_Table());
    // GetRStyle reads compiled properties; only the pinned native Pr.RStyle proves an explicit run application.
    document.CheckAllRunContent(run => {
      // A run can retain its formatting after the last character is deleted.
      if (run.GetElementsCount() > 0) add(run.Pr.RStyle);
    });
    return JSON.stringify({ used: [...used], unknownTypes: [...unknownTypes] });
  } catch (error) { return { error: 'Não foi possível ler os estilos em uso: ' + error.message }; }
}

function applyPanelStyle(api, scope) {
  try {
    const document = (api || Api).GetDocument();
    const commandScope = scope || Asc.scope;
    const style = document.GetStyle(commandScope.panelStyleName);
    if (!style || JSON.parse(style.ToJSON()).hidden === true || !['paragraph', 'run', 'character', 'table', 'numbering'].includes(style.GetType())) return { error: 'O estilo não está mais disponível.' };
    const range = document.GetRangeBySelect();
    if (['run', 'character'].includes(style.GetType())) {
      if (!range || !range.GetText()) return { error: 'Selecione um trecho de texto para aplicar este estilo de caractere.' };
      if (api) return { validated: true };
      const text = Api.CreateTextPr();
      text.SetStyle(style);
      if (!range.SetTextPr(text)) return { error: 'O editor recusou a aplicação do estilo.' };
    } else if (style.GetType() === 'table') {
      const table = typeof document.GetActiveTable === 'function' ? document.GetActiveTable() : null;
      if (!table) return { error: 'Posicione o cursor dentro de uma tabela para aplicar este estilo.' };
      if (api) return { validated: true };
      const applied = table.SetStyle(style);
      if (applied !== table && applied !== true) return { error: 'O editor recusou o estilo da tabela.' };
    } else if (style.GetType() === 'numbering') {
      const binding = style.GetParaPr().GetNumPr();
      if (!binding) return { error: 'Este estilo de numeração ainda não está vinculado a uma lista.' };
      const raw = JSON.parse(style.ToJSON());
      const index = commandScope.panelStyleLevel ?? raw.pPr?.numPr?.ilvl ?? 0;
      if (!Number.isInteger(index) || index < 0 || index > 8) return { error: 'Nível de numeração inválido.' };
      const paragraphs = range ? range.GetAllParagraphs() : [document.GetCurrentParagraph()];
      if (!paragraphs?.length || paragraphs.some(item => !item)) return { error: 'Posicione o cursor em um parágrafo.' };
      if (api) return { validated: true };
      const level = binding.GetNumbering().GetLevel(index);
      for (const paragraph of paragraphs) if (paragraph.SetNumbering(level) !== true) return { error: 'O editor recusou a numeração.' };
    } else {
      const selected = range ? range.GetAllParagraphs() : [document.GetCurrentParagraph()];
      if (!selected?.length || selected.some(paragraph => !paragraph)) return { error: 'Posicione o cursor em um parágrafo.' };
      // The Builder setter changes only PStyle. Reuse the pinned native commands
      // to remove pasted overrides, inside this existing Builder history action.
      if (selected.some(paragraph => typeof paragraph.Paragraph?.SetParagraphStyle !== 'function' || typeof paragraph.Paragraph?.Clear_TextFormatting !== 'function')) return { error: 'A aplicação nativa de estilos não está disponível.' };
      if (api) return { validated: true };
      for (const paragraph of selected) {
        paragraph.Paragraph.SetParagraphStyle(commandScope.panelStyleName);
        paragraph.Paragraph.Clear_TextFormatting(true);
      }
    }
    return { applied: true };
  } catch (error) { return { error: 'Não foi possível aplicar o estilo: ' + error.message }; }
}

function readPanelOrganization(api) {
  try {
    const document=(api||Api).GetDocument();
    if(typeof document.GetCustomProperties!=='function')return {error:'A gravação da organização não está disponível nesta versão.'};
    return {organization:document.GetCustomProperties().Get('Scopel.StylePanel.Organization')};
  }catch(error){return {error:'Não foi possível ler a organização: '+error.message};}
}

function writePanelOrganization(api,scope) {
  try {
    const input = scope || Asc.scope;
    const raw = input.panelOrganization;
    if(typeof raw!=='string'||raw.length>262144)throw Error('Organização inválida ou muito grande.');
    const parsed=JSON.parse(raw);
    if(![1,2].includes(parsed?.version)||!Array.isArray(parsed.groups)||!parsed.groups.length||parsed.groups.length>30)throw Error('Versão de organização inválida.');
    const properties=(api||Api).GetDocument().GetCustomProperties();
    const previous=properties.Get('Scopel.StylePanel.Organization');
    if(input.panelOrganizationOnlyIfMissing===true&&previous!==null)return {saved:true,unchanged:true};
    if(previous!==null&&(typeof previous!=='string'||![1,2].includes(JSON.parse(previous)?.version)))throw Error('O arquivo contém uma organização incompatível; ela foi preservada.');
    if(previous===raw)return {saved:true,unchanged:true};
    if(previous!==input.panelOrganizationPrevious)return {conflict:true,current:previous};
    if(properties.Add('Scopel.StylePanel.Organization',raw)!==true)throw Error('O editor recusou a propriedade do documento.');
    return {saved:true};
  }catch(error){return {error:'Não foi possível gravar a organização: '+error.message};}
}

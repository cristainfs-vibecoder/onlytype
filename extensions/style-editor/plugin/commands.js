function nativePropertyReader(api) {
  const document = api.GetDocument();
  const colorRoles = { accent1: 0, accent2: 1, accent3: 2, accent4: 3, accent5: 4, accent6: 5, bg1: 6, bg2: 7, dk1: 8, dk2: 9, folHlink: 10, hlink: 11, lt1: 12, lt2: 13, tx1: 15, tx2: 16 };
  const rgbHex = color => color && [color.r, color.g, color.b].every(Number.isFinite) ? '#' + [color.r, color.g, color.b].map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('') : undefined;
  const readPaint = (color, fill) => {
    if (fill) {
      const uniColor = fill.fill?.color;
      const theme = Object.keys(colorRoles).find(role => colorRoles[role] === uniColor?.color?.id);
      const mods = (uniColor?.Mods?.Mods || []).map(modifier => ({ name: modifier.name, val: modifier.val }));
      const copy = fill.createDuplicate();
      copy.check?.(document.Document?.Get_Theme?.(), document.Document?.Get_ColorMap?.());
      const rgba = copy.getRGBAColor?.();
      const hex = rgba ? rgbHex({ r: rgba.R, g: rgba.G, b: rgba.B }) : undefined;
      const mod = mods.filter(modifier => modifier.name === 'lumMod'), off = mods.filter(modifier => modifier.name === 'lumOff');
      const luminosity = mod.length <= 1 && off.length <= 1;
      const m = mod[0]?.val ?? 100000, o = off[0]?.val ?? 0;
      const wordTint = mods.filter(modifier => modifier.name === 'wordTint'), wordShade = mods.filter(modifier => modifier.name === 'wordShade');
      const tint = wordTint.length + wordShade.length ? mod.length || off.length || wordTint.length + wordShade.length !== 1 ? null : wordTint.length ? 1 - wordTint[0].val / 255 : wordShade[0].val / 255 - 1 : luminosity && o === 0 && m >= 0 && m <= 100000 ? m / 100000 - 1 : luminosity && o > 0 && m + o === 100000 ? o / 100000 : null;
      return { kind: theme ? 'theme' : 'imported', ...(theme ? { theme, tint } : {}), hex, mods };
    }
    if (color) return color.Auto ? { kind: 'auto', hex: '#000000' } : { kind: 'rgb', hex: rgbHex(color) };
    return undefined;
  };
  const readShading = shading => {
    if (!shading) return undefined;
    const densityByValue = { 0: 0, 2: 75, 3: 50, 4: 50, 5: 50, 6: 10, 7: 12, 8: 15, 9: 20, 10: 25, 11: 30, 12: 35, 13: 37, 14: 40, 15: 45, 16: 5, 17: 50, 18: 55, 19: 60, 20: 62, 21: 65, 22: 70, 23: 75, 24: 80, 25: 85, 26: 87, 27: 90, 28: 95, 29: 50, 30: 100, 31: 50, 32: 25, 33: 50, 34: 25, 35: 25, 36: 25, 37: 50 };
    return { nativeValue: shading.Value, none: shading.Value === 1, density: densityByValue[shading.Value], base: readPaint(shading.Fill, shading.ThemeFill), foreground: readPaint(shading.Color, shading.Unifill) };
  };
  const readBorder = border => border ? { nativeValue: border.Value, type: border.Value === 1 ? 'single' : border.Value === -1 || border.Value === 0 ? 'none' : 'imported', size: border.Size, space: border.Space, paint: readPaint(border.Color, border.Unifill) } : undefined;
  const colorBuilder = api;
  const themeColors = typeof colorBuilder.ThemeColor === 'function' ? Object.fromEntries(Object.keys(colorRoles).map(role => [role, rgbHex(colorBuilder.ThemeColor(role).GetRGB?.())])) : {};
  const scheme = document.Document?.Get_Theme?.()?.themeElements?.fontScheme;
  const textFields = ['Bold', 'Italic', 'Underline', 'Strikeout', 'DStrikeout', 'Caps', 'SmallCaps', 'FontSize', 'FontSizeCS', 'BoldCS', 'ItalicCS', 'CS', 'RTL', 'Spacing', 'Position', 'VertAlign', 'Ligatures', 'FontFeatures', 'HighLight', 'RFonts.Hint', 'Lang.Val', 'Lang.EastAsia', 'Lang.Bidi', 'Color', 'Shd'];
  const slots = ['Ascii', 'HAnsi', 'EastAsia', 'CS'];
  const readText = (native, resolveThemes = false) => {
    const data = {};
    for (const path of textFields) {
      if (path === 'Color' || path === 'Shd' || path === 'HighLight') continue;
      const value = path.split('.').reduce((object, part) => object?.[part], native);
      if (value !== undefined) data[path] = value;
    }
    const color = readPaint(native.Color, native.Unifill), shading = readShading(native.Shd);
    if (color) data.Color = color;
    if (shading) data.Shd = shading;
    for (const slot of slots) {
      const font = native.RFonts?.[slot], theme = native.RFonts?.[slot + 'Theme'];
      if (font !== undefined || theme !== undefined) data['RFonts.' + slot] = { ...(font ? { name: font.Name } : {}), ...(theme !== undefined ? { theme } : {}) };
    }
    if (native.HighLight !== undefined && typeof api.CreateTextPr === 'function') { const wrapper = api.CreateTextPr(); wrapper.TextPr = native; const value = wrapper.GetHighlight?.(); if (value !== undefined) data.HighLight = value; }
    if (resolveThemes && scheme) {
      const resolved = native.Copy(); resolved.ReplaceThemeFonts(scheme);
      for (const slot of slots) if (data['RFonts.' + slot]) data['RFonts.' + slot].resolved = resolved.RFonts?.[slot]?.Name;
    }
    return data;
  };
  const paragraphFields = ['Bidi', 'ContextualSpacing', 'KeepNext', 'KeepLines', 'WidowControl', 'PageBreakBefore', 'SuppressLineNumbers', 'SuppressAutoHyphens', 'ParagraphComposer', 'ComposerWidthAdjustment', 'OpticalMarginAlignment', 'OpticalIntensity', 'SpaceRedistribution', 'LastLineAdjustment', 'BalanceLines', 'Jc', 'OutlineLvl', 'Ind.Left', 'Ind.Right', 'Ind.FirstLine', 'Spacing.Before', 'Spacing.After', 'Spacing.BeforeLines', 'Spacing.AfterLines', 'Spacing.BeforeAutoSpacing', 'Spacing.AfterAutoSpacing', 'Spacing.Line', 'Spacing.LineRule', 'Shd', 'Brd.Top', 'Brd.Bottom', 'Brd.Left', 'Brd.Right', 'Brd.Between'];
  const readParagraph = properties => Object.fromEntries(paragraphFields.map(path => [path, path === 'Shd' ? readShading(properties.Shd) : path.startsWith('Brd.') ? readBorder(properties.Brd?.[path.slice(4)]) : path.split('.').reduce((object, part) => object?.[part], properties)]).filter(([, value]) => value !== undefined));
  const themeFonts = scheme ? Object.fromEntries(['majorAscii', 'majorHAnsi', 'majorEastAsia', 'majorBidi', 'minorAscii', 'minorHAnsi', 'minorEastAsia', 'minorBidi'].map(theme => [theme, scheme.checkFont(theme)])) : {};
  const readTabs = (tabs, origins) => tabs?.Tabs.map(tab => ({ position: tab.Pos, alignment: tab.Value, leader: tab.Leader, ...(origins ? { source: origins.find(item => Math.abs(item.position - tab.Pos) < .001)?.source || { kind: 'document' } } : {}) }));
  // Provenance only: CTextPr.Merge remains responsible for feature values.
  const featureOrigins = (layers, origin) => {
    let sources = {}, defaultSource = origin;
    for (const { settings, source } of layers) {
      if (settings == null) continue;
      if (settings === '') { sources = {}; defaultSource = source; continue; }
      for (const entry of settings.split(';')) sources[entry.split('=')[0]] = source;
    }
    return { sources, defaultSource };
  };
  return { text: readText, paragraph: readParagraph, paint:readPaint, shading:readShading, border:readBorder, tabs: readTabs, featureOrigins, textFields, paragraphFields, slots, themeFonts, themeColors };
}

function nativeTableStyleData(document, style, reader) {
  const manager = document.Document?.GetStyles?.(), native = style.Style;
  if (style.GetType() !== 'table' || !manager?.Get_Pr || !native?.Get_Type) return undefined;
  const fields = { wholeTable:'TableWholeTable', firstRow:'TableFirstRow', lastRow:'TableLastRow', firstColumn:'TableFirstCol', lastColumn:'TableLastCol', bandedRow:'TableBand1Horz', bandedRowEven:'TableBand2Horz', bandedColumn:'TableBand1Vert', bandedColumnEven:'TableBand2Vert', topLeftCell:'TableTLCell', topRightCell:'TableTRCell', bottomLeftCell:'TableBLCell', bottomRightCell:'TableBRCell' };
  const parts = ['TextPr','ParaPr','TablePr','TableRowPr','TableCellPr'];
  const compound = value => {
    const result = native.TableWholeTable.Copy();
    for (const key of parts) result[key] = value[key].Copy();
    return result;
  };
  const compiled = manager.Get_Pr(native.Get_Id(),native.Get_Type());
  const inherited = native.BasedOn ? manager.Get_Pr(native.BasedOn,native.Get_Type()) : manager.Default;
  const read = (value, area, effective = false) => {
    const text = reader.text(value.TextPr,true), cell = value.TableCellPr, table = value.TablePr, para = value.ParaPr, row = value.TableRowPr;
    const a = text['RFonts.Ascii'], h = text['RFonts.HAnsi'], font = slot => slot?.resolved || slot?.name || slot?.theme;
    const result = {};
    const put = (key, value) => { if (value !== undefined) result[key] = value; };
    const measurement = v => v === null ? null : v && ({type:v.Type,value:v.W});
    const margins = v => v === null ? null : v && Object.fromEntries(Object.entries(v).filter(([,v])=>v!==undefined).map(([side,v])=>[side,measurement(v)]));
    if (a || h) { result.fontFamily = font(a)||font(h); result.mixedFonts = Boolean(font(a)&&font(h)&&font(a)!==font(h)); }
    for (const [key,field] of Object.entries({bold:'Bold',italic:'Italic',underline:'Underline',fontSize:'FontSize',caps:'Caps',smallCaps:'SmallCaps'})) put(key,value.TextPr[field]);
    put('textColor',text.Color); put('background',reader.shading(cell.Shd));
    put('cellMargins',margins(cell.TableCellMar)); put('margins',margins(cell.TableCellMar));
    put('cellWidth',measurement(cell.TableCellW)); put('vAlign',cell.VAlign); put('noWrap',cell.NoWrap);
    for (const [key,path] of Object.entries({paraAlignment:'Jc',before:'Spacing.Before',after:'Spacing.After',indentLeft:'Ind.Left',indentRight:'Ind.Right',indentFirst:'Ind.FirstLine',keepNext:'KeepNext',keepLines:'KeepLines',widowControl:'WidowControl',noHyphen:'SuppressAutoHyphens'})) put(key,path.split('.').reduce((v,k)=>v?.[k],para));
    if (para.Spacing?.Line !== undefined || para.Spacing?.LineRule !== undefined) put('line',{rule:para.Spacing.LineRule,value:para.Spacing.Line});
    const sides = ['Top','Bottom','Left','Right',...(area==='wholeTable'?['InsideH','InsideV']:[])];
    const borders = area==='wholeTable'?table.TableBorders:cell.TableCellBorders;
    for (const side of sides) {
      // Match TableCell.Get_Border: an undeclared cell edge uses the table's
      // outer edge or inside rule at the boundary of this conditional area.
      const horizontal = side === 'Top' || side === 'Bottom';
      const outerAreas = horizontal ? ['firstColumn','lastColumn','bandedColumn','bandedColumnEven'] : ['firstRow','lastRow','bandedRow','bandedRowEven'];
      const edgeAreas = {Top:['firstRow','topLeftCell','topRightCell'],Bottom:['lastRow','bottomLeftCell','bottomRightCell'],Left:['firstColumn','topLeftCell','bottomLeftCell'],Right:['lastColumn','topRightCell','bottomRightCell']};
      const outerEdge = value.TableRowPr.TableCellSpacing == null && (outerAreas.includes(area) || edgeAreas[side]?.includes(area));
      const tableSide = outerEdge ? side : horizontal ? 'InsideH' : 'InsideV';
      put('border.'+side,reader.border(borders?.[side] ?? (effective && area !== 'wholeTable' ? table.TableBorders?.[tableSide] : undefined)));
    }
    const declaredBorders=Object.fromEntries(sides.map(side=>[side,result['border.'+side]]).filter(([,v])=>v!==undefined));
    if(Object.keys(declaredBorders).length) put('borders',declaredBorders);
    if (area==='wholeTable') {
      for (const [key,field] of Object.entries({tableAlignment:'Jc',tableIndent:'TableInd',tableLayout:'TableLayout',tableSpacing:'TableCellSpacing',rowBandSize:'TableStyleRowBandSize',colBandSize:'TableStyleColBandSize'})) put(key,table[field]);
      put('tableWidth',measurement(table.TableW)); put('tableBackground',reader.shading(table.Shd));
      for (const side of ['Top','Bottom','Left','Right']) put('tableMargin'+side,table.TableCellMar?.[side]?.W);
    }
    if (['wholeTable','firstRow','lastRow','bandedRow','bandedRowEven'].includes(area)) {
      put('rowHeight',row.Height && {rule:row.Height.HRule,value:row.Height.Value}); put('cantSplit',row.CantSplit); put('rowSpacing',row.TableCellSpacing);
      if (['wholeTable','firstRow'].includes(area)) put('tableHeader',row.TableHeader);
    }
    return result;
  };
  const ownWhole = compound(native); ownWhole.Merge(native.TableWholeTable);
  const regions = {};
  for (const [key,field] of Object.entries(fields)) {
    const value = compound(compiled), fallback = compound(key === 'wholeTable' ? inherited : compiled);
    if (value.TablePr.TableCellSpacing !== undefined) value.TableRowPr.TableCellSpacing = value.TablePr.TableCellSpacing;
    if (fallback.TablePr.TableCellSpacing !== undefined) fallback.TableRowPr.TableCellSpacing = fallback.TablePr.TableCellSpacing;
    if (key !== 'wholeTable') { value.Merge(compiled[field]); if (native.BasedOn && inherited[field]) fallback.Merge(inherited[field]); }
    regions[key] = { own:read(key === 'wholeTable' ? ownWhole : native[field],key), values:read(value,key,true), inherited:read(fallback,key,true) };
  }
  return { regions, storage: { root:read(native,'wholeTable'), wholeTable:read(native.TableWholeTable,'wholeTable') } };
}

function readStyle(api, scope) {
  try {
    const document = (api || Api).GetDocument();
    const name = (scope || Asc.scope).styleName || document.GetCurrentParagraph().GetStyle().GetName();
    const style = document.GetStyle(name);
    if (!style || !['paragraph', 'run', 'character', 'table', 'numbering'].includes(style.GetType())) return { error: 'Escolha um estilo.' };
    const reader = nativePropertyReader(api || Api), themeColors = reader.themeColors;
    const definition = JSON.parse(style.ToJSON());
    const nativeStyle = style.Style, nativeStyles = document.Document?.GetStyles?.(), nativeId = nativeStyle?.Get_Id?.() ?? definition.styleId;
    const forcedGallery = Boolean(nativeId && ['Header', 'Footer', 'FootnoteText', 'EndnoteText'].some(key => nativeStyles?.Default?.[key] === nativeId));
    const general = { next: nativeStyle?.Next ?? null, qFormat: nativeStyle?.qFormat ?? null, uiPriority: nativeStyle?.uiPriority ?? null,
      gallery: nativeStyle?.IsExpressStyle?.(nativeStyles) ?? nativeStyle?.qFormat === true, forcedGallery,
      capabilities: { next: typeof nativeStyle?.Set_Next === 'function', gallery: typeof nativeStyle?.SetQFormat === 'function', priority: typeof nativeStyle?.SetUiPriority === 'function' } };
    const readValues = (text, paragraph, rawText, rawPara) => {
    const values = {};
    for (const [key, method] of [['fontFamily', 'GetFontFamily'], ['fontSize', 'GetFontSize'], ['bold', 'GetBold'], ['italic', 'GetItalic']]) values[key] = text[method]();
    for (const [key, method] of [['alignment', 'GetJc'], ['left', 'GetIndLeft'], ['right', 'GetIndRight'], ['firstLine', 'GetIndFirstLine'], ['before', 'GetSpacingBefore'], ['after', 'GetSpacingAfter'], ['lineRule', 'GetSpacingLineRule'], ['lineValue', 'GetSpacingLineValue'], ['keepNext', 'GetKeepNext'], ['keepLines', 'GetKeepLines'], ['widows', 'GetWidowControl']]) values[key] = paragraph[method]();
    for (const [key, raw] of [['caps', 'caps'], ['smallCaps', 'smallCaps'], ['underline', 'u'], ['strike', 'strike'], ['doubleStrike', 'dstrike'], ['position', 'position'], ['tracking', 'spacing'], ['vertAlign', 'vertAlign']]) values[key] = rawText[raw];
    values.language = text.GetLanguage();
    values.contextual = paragraph.GetContextualSpacing();
    values.breakBefore = paragraph.GetPageBreakBefore();
    values.outline = paragraph.GetOutlineLvl();
    const hex = color => color && Number.isFinite(color.r) && Number.isFinite(color.g) && Number.isFinite(color.b) ? '#' + [color.r, color.g, color.b].map(value => value.toString(16).padStart(2, '0')).join('') : undefined;
    values.color = rawText.color?.auto ? 'auto' : hex(rawText.color);
    values.highlight = text.GetHighlight();
    values.fill = hex(rawPara.shd?.fill || rawPara.shd?.color);
    values.tabs = rawPara.tabs;
    values.borders = rawPara.pBdr;
    return values;
    };
    const characterFields = { fontFamily: 'rFonts', fontSize: 'sz', bold: 'b', italic: 'i', underline: 'u', strike: 'strike', doubleStrike: 'dstrike', caps: 'caps', smallCaps: 'smallCaps', vertAlign: 'vertAlign', color: 'color', highlight: 'highlight', tracking: 'spacing', position: 'position', language: 'lang' };
    const present = (raw, key) => {
      const entry = raw[characterFields[key]];
      if (key === 'fontFamily') return entry && Object.keys(entry).some(slot => slot !== 'hint' && entry[slot] != null);
      if (key === 'language') return entry?.val != null;
      return entry != null;
    };
    const ownRaw = definition.rPr || {};
    const ownValues = readValues(style.GetTextPr(), style.GetParaPr(), ownRaw, definition.pPr || {});
    for (const key of Object.keys(characterFields)) if (!present(ownRaw, key)) delete ownValues[key];
    const propertySources = Object.fromEntries(Object.keys(characterFields).map(key => [key, { kind: 'paragraph' }]));
    const catalog = document.GetAllStyles().filter(item => ['paragraph', 'run', 'character', 'table', 'numbering'].includes(item.GetType())).map(item => {
      const data = JSON.parse(item.ToJSON());
      return { id: data.styleId, name: item.GetName(), type: item.GetType() === 'run' ? 'character' : item.GetType(), base: data.basedOn, linked: Boolean(data.link), text: data.rPr, paragraph: data.pPr };
    });
    const defaultText = document.GetDefaultTextPr();
    const defaultPara = document.GetDefaultParaPr();
    let contextText = defaultText;
    const currentParagraph = typeof document.GetCurrentParagraph === 'function' ? document.GetCurrentParagraph() : null;
    const contextStyle = currentParagraph?.GetStyle();
    if (typeof contextStyle?.GetEffectiveTextPr === 'function') contextText = contextStyle.GetEffectiveTextPr();
    const paragraphValues = readValues(contextText, defaultPara, JSON.parse(contextText.ToJSON()), JSON.parse(defaultPara.ToJSON()));
    const defaultValues = readValues(defaultText, defaultPara, JSON.parse(defaultText.ToJSON()), JSON.parse(defaultPara.ToJSON()));
    const values = { ...(['run', 'character'].includes(style.GetType()) ? paragraphValues : defaultValues) };
    const chain = [];
    const visited = new Set([definition.styleId]);
    let base = catalog.find(item => item.id === definition.basedOn);
    while (base) {
      if (visited.has(base.id)) throw Error('A herança do estilo contém um ciclo.');
      visited.add(base.id);
      const parent = document.GetStyle(base.name);
      const inherited = readValues(parent.GetTextPr(), parent.GetParaPr(), base.text || {}, base.paragraph || {});
      for (const key of Object.keys(characterFields)) if (!present(base.text || {}, key)) delete inherited[key];
      chain.unshift({ values: inherited, style: base });
      base = catalog.find(item => item.id === base.base);
    }
    for (const inherited of chain) {
      for (const [key, value] of Object.entries(inherited.values)) if (value != null) values[key] = key === 'borders' ? { ...values.borders, ...value } : value;
      for (const key of Object.keys(characterFields)) if (present(inherited.style.text || {}, key)) propertySources[key] = { kind: 'base', id: inherited.style.id, name: inherited.style.name };
    }
    const inheritedValues = { ...values };
    const inheritedSources = { ...propertySources };
    for (const [key, value] of Object.entries(ownValues)) if (value != null) values[key] = key === 'borders' ? { ...values.borders, ...value } : value;
    for (const key of Object.keys(characterFields)) if (present(ownRaw, key)) propertySources[key] = { kind: 'self' };
    for (const key of ['bold', 'italic', 'underline', 'strike', 'doubleStrike', 'caps', 'smallCaps', 'keepNext', 'keepLines', 'contextual', 'breakBefore']) values[key] ??= false;
    for (const key of ['tracking', 'position', 'left', 'right', 'firstLine', 'before', 'after']) values[key] ??= 0;
    values.vertAlign ??= 'baseline';
    values.highlight ??= 'none';
    values.lineRule ??= 'auto';
    values.lineValue ??= 240;
    values.tabs ??= [];
    values.borders ??= {};
    values.noIndentAfter = typeof style.GetNoIndentAfter === 'function' ? style.GetNoIndentAfter() : false;
    let ruleInherited = false, ruleInheritedSource = { kind: 'document' };
    for (const item of chain) { const owner = document.GetStyle(item.style.name); const own = owner.Style?.NoIndentAfter; if (typeof own === 'boolean') { ruleInherited = own; ruleInheritedSource = { kind: 'base', id: item.style.id, name: item.style.name }; } }
    const ruleOwn = style.Style?.NoIndentAfter;
    const noIndentAfterState = { value: values.noIndentAfter, own: ruleOwn, inherited: ruleInherited, source: typeof ruleOwn === 'boolean' ? { kind: 'self' } : ruleInheritedSource, inheritedSource: ruleInheritedSource };
    values.noSpacingAfter = typeof style.GetNoSpacingAfter === 'function' ? style.GetNoSpacingAfter() : false;
    let spacingInherited = false, spacingInheritedSource = { kind: 'document' };
    for (const item of chain) { const owner = document.GetStyle(item.style.name); const own = owner.Style?.NoSpacingAfter; if (typeof own === 'boolean') { spacingInherited = own; spacingInheritedSource = { kind: 'base', id: item.style.id, name: item.style.name }; } }
    const spacingOwn = style.Style?.NoSpacingAfter;
    const noSpacingAfterState = { value: values.noSpacingAfter, own: spacingOwn, inherited: spacingInherited, source: typeof spacingOwn === 'boolean' ? { kind: 'self' } : spacingInheritedSource, inheritedSource: spacingInheritedSource };
    const fontFeaturesSupported = typeof style.GetEffectiveTextPr === 'function' && typeof style.GetTextPr().SetFontFeatures === 'function';
    let ownFontFeatures, inheritedFontFeatures, paragraphFontFeatures;
    if (fontFeaturesSupported) {
      ownFontFeatures = style.GetTextPr().GetFontFeatures();
      const parent = catalog.find(item => item.id === definition.basedOn);
      inheritedFontFeatures = (parent ? document.GetStyle(parent.name).GetEffectiveTextPr() : defaultText).GetFontFeatures();
      paragraphFontFeatures = contextText.GetFontFeatures();
      if (['run', 'character'].includes(style.GetType())) {
        const merge = (base, own) => {
          if (own == null) return base;
          if (own === '') return '';
          const entries = input => (input || '').split(';').filter(Boolean).map(entry => entry.split('='));
          return Object.entries(Object.fromEntries([...entries(base), ...entries(own)])).sort(([a], [b]) => a.localeCompare(b)).map(([tag, setting]) => tag + '=' + setting).join(';') || undefined;
        };
        inheritedFontFeatures = paragraphFontFeatures;
        for (const inherited of chain) inheritedFontFeatures = merge(inheritedFontFeatures, inherited.style.text?.fontFeatures);
        values.fontFeatures = merge(inheritedFontFeatures, ownFontFeatures);
      } else values.fontFeatures = style.GetEffectiveTextPr().GetFontFeatures();
    }
    const nativeText = style.GetTextPr().TextPr;
    const inheritanceCapabilities = { nativeReset: typeof nativeText?.Copy === 'function' && typeof nativeText?.Apply === 'function', clearBase: typeof style.Style?.Set_BasedOn === 'function', properties: Object.keys(characterFields) };
    const paragraphContext = { id: contextStyle?.Style?.Get_Id?.(), name: typeof contextStyle?.GetName === 'function' ? contextStyle.GetName() : 'Padrão do documento' };
    let nativeTextData;
    const characterStyle = ['run', 'character'].includes(style.GetType());
    const nativeDefault = (characterStyle ? contextText : defaultText).TextPr;
    if (typeof nativeText?.Copy === 'function' && typeof nativeDefault?.Copy === 'function') {
      const fields = reader.textFields, slots = reader.slots, read = reader.text;
      const inherited = nativeDefault.Copy();
      const origin = characterStyle && contextStyle ? { kind: 'paragraph', name: paragraphContext.name } : { kind: characterStyle ? 'paragraph' : 'document' };
      const featureLayers = [{ settings: nativeDefault.FontFeatures, source: origin }];
      const sources = Object.fromEntries([...fields, ...slots.map(slot => 'RFonts.' + slot)].map(path => [path, origin]));
      for (const item of chain) {
        const properties = document.GetStyle(item.style.name).GetTextPr().TextPr;
        inherited.Merge(properties);
        const source = { kind: 'base', id: item.style.id, name: item.style.name };
        featureLayers.push({ settings: properties.FontFeatures, source });
        for (const path of Object.keys(read(properties))) sources[path] = source;
      }
      const featureInheritance = reader.featureOrigins(featureLayers, origin);
      const inheritedOrigins = { ...sources }, own = read(nativeText);
      const effective = !characterStyle && typeof style.GetEffectiveTextPr === 'function' ? style.GetEffectiveTextPr().TextPr : inherited.Copy();
      if (characterStyle || typeof style.GetEffectiveTextPr !== 'function') effective.Merge(nativeText);
      for (const path of Object.keys(own)) sources[path] = { kind: 'self' };
      const resolve = properties => reader.text(properties, true), themeFonts = reader.themeFonts;
      nativeTextData = { values: resolve(effective), inherited: resolve(inherited), defaults: resolve(nativeDefault), own, sources, inheritedSources: inheritedOrigins, themeFonts,
        inheritedFeatureSources: featureInheritance.sources, inheritedFeatureDefaultSource: featureInheritance.defaultSource };
    }
    let nativeParagraphData;
    let nativeTabsData;
    const nativePara = style.GetParaPr().ParaPr, nativeDefaultPara = defaultPara.ParaPr;
    if (!characterStyle && typeof nativePara?.Copy === 'function' && typeof nativeDefaultPara?.Copy === 'function') {
      const fields = reader.paragraphFields, read = reader.paragraph;
      const effective = nativeDefaultPara.Copy();
      const sources = Object.fromEntries(fields.map(path => [path, { kind: 'document' }]));
      const nativeAsc = typeof Asc !== 'undefined' && Asc.c_oAscTabType ? Asc : typeof window !== 'undefined' ? window.parent?.Asc : null;
      const tabOrigins = [];
      const mergeTabOrigins = (properties, source) => {
        for (const tab of properties.Tabs?.Tabs || []) {
          const index = tabOrigins.findIndex(item => Math.abs(item.position - tab.Pos) < .001);
          if (index >= 0) tabOrigins.splice(index, 1);
          if (tab.Value !== nativeAsc?.c_oAscTabType?.Clear) tabOrigins.push({ position: tab.Pos, source });
        }
      };
      const readTabs = reader.tabs;
      mergeTabOrigins(nativeDefaultPara, { kind: 'document' });
      const numbering = document.Document?.GetNumbering?.();
      let inherited, inheritedOrigins, inheritedTabOrigins;
      const layers = [...chain.map(item => ({ properties: document.GetStyle(item.style.name).GetParaPr().ParaPr, source: { kind: 'base', id: item.style.id, name: item.style.name } })), { properties: nativePara, source: { kind: 'self' } }];
      for (const layer of layers) {
        const reference = layer.properties.NumPr;
        if (reference && numbering) {
          const id = reference.NumId ?? effective.NumPr?.NumId, level = reference.Lvl ?? effective.NumPr?.Lvl ?? 0;
          if (id === 0 || id === '0') {
            effective.Ind.Left = 0; effective.Ind.FirstLine = 0;
            sources['Ind.Left'] = sources['Ind.FirstLine'] = layer.source;
          } else if (numbering.GetNum(id)) {
            const properties = numbering.GetParaPr(id, level);
            effective.Merge(properties);
            mergeTabOrigins(properties, { kind: 'level', level, id });
            for (const path of Object.keys(read(properties))) sources[path] = { kind: 'level', level, id };
          }
        }
        if (layer.source.kind === 'self') { inherited = effective.Copy(); inheritedOrigins = { ...sources }; inheritedTabOrigins = tabOrigins.slice(); }
        effective.Merge(layer.properties);
        mergeTabOrigins(layer.properties, layer.source);
        for (const path of Object.keys(read(layer.properties))) sources[path] = layer.source;
      }
      // Use the installed compiler as the value oracle. The trace above only
      // identifies the contributing owner, including NumPr on a style.
      const manager = document.Document?.GetStyles?.();
      const compiled = manager && style.Style ? manager.Get_Pr(style.Style.Get_Id(), style.Style.Get_Type()).ParaPr : effective;
      nativeParagraphData = { values: read(compiled), inherited: read(inherited), defaults: read(nativeDefaultPara), own: read(nativePara), sources, inheritedSources: inheritedOrigins };
      const nativeWord = typeof AscWord !== 'undefined' ? AscWord : typeof window !== 'undefined' ? window.parent?.AscWord : null;
      if (nativeWord?.ParagraphComposer) for (const field of ['ParagraphComposer', 'ComposerWidthAdjustment', 'OpticalMarginAlignment', 'OpticalIntensity', 'SpaceRedistribution', 'LastLineAdjustment', 'BalanceLines']) {
        if (!nativeWord.ParagraphComposer.compatible(document.Document, field)) delete nativeParagraphData.values[field];
      }
      nativeTabsData = { own: readTabs(nativePara.Tabs), defaults: readTabs(nativeDefaultPara.Tabs) || [], values: readTabs(compiled.Tabs, tabOrigins) || [], inherited: readTabs(inherited.Tabs, inheritedTabOrigins) || [], types: nativeAsc?.c_oAscTabType, leaders: nativeAsc?.c_oAscTabLeader };
    }
    const nativeTable = nativeTableStyleData(document,style,reader);
    return JSON.stringify({ name, general, themeColors, nativeTable, nativeText: nativeTextData, nativeParagraph: nativeParagraphData, nativeTabs: nativeTabsData, paragraphContext, paragraphFontFeatures, defaultValues, ownValues, inheritedValues, inheritedSources, paragraphValues, propertySources, inheritanceCapabilities, fontFeaturesSupported, ownFontFeatures, inheritedFontFeatures, noIndentAfterState, noIndentAfterSupported: typeof style.SetNoIndentAfter === 'function', noSpacingAfterState, noSpacingAfterSupported: typeof style.SetNoSpacingAfter === 'function', canRename: typeof style.SetName === 'function', type: style.GetType() === 'run' ? 'character' : style.GetType(), id: definition.styleId, base: definition.basedOn, linked: Boolean(definition.link), definition: style.ToJSON(), values, catalog });
  } catch (error) { return { error: 'Não foi possível ler o estilo: ' + error.message }; }
}

function writeStyle(api, scope, apply) {
  try {
    const builder = api || Api;
    const document = builder.GetDocument();
    const commandScope = scope || Asc.scope;
    const preview = Boolean(api && commandScope.stylePreview === true);
    const creation = commandScope.styleCreate;
    const types = { character: 'run', paragraph: 'paragraph', table: 'table', numbering: 'numbering' };
    let sourceStyle;
    if (creation) {
      if (typeof creation !== 'object' || !Object.prototype.hasOwnProperty.call(types, creation.type) || typeof creation.name !== 'string' || !preview && !creation.name.trim() || creation.name.trim().length > 128 || Object.keys(creation).some(key => !['name', 'type', 'sourceId', 'sourceDefinition', 'base', 'changes'].includes(key))) return { error: 'Criação de estilo inválida.' };
      const normalized = creation.name.trim().normalize('NFC').toLocaleLowerCase('pt-BR');
      if (!preview && document.GetAllStyles().some(item => item.GetName().normalize('NFC').toLocaleLowerCase('pt-BR') === normalized)) return { error: 'Já existe outro estilo com esse nome.' };
      if (typeof document.CreateStyle !== 'function' || typeof builder.CreateTextPr !== 'function' || typeof builder.CreateParaPr !== 'function') return { error: 'Criação de estilos indisponível.' };
      if (creation.sourceId != null) {
        sourceStyle = document.GetAllStyles().find(item => (item.Style?.Get_Id() ?? JSON.parse(item.ToJSON()).styleId) === creation.sourceId);
        if (!sourceStyle || sourceStyle.ToJSON() !== creation.sourceDefinition) return { error: 'O estilo de origem mudou. Reabra a janela.' };
      }
      if (creation.type === 'numbering' && (typeof document.CreateNumbering !== 'function' || typeof document.Document?.GetNumbering !== 'function')) return { error: 'Vínculo nativo de numeração indisponível.' };
    }
    const copyParagraph = Boolean(sourceStyle && ['paragraph', 'table'].includes(creation.type) && !['run', 'character'].includes(sourceStyle.GetType()));
    let style = creation ? {
      GetType: () => types[creation.type], GetName: () => creation.name.trim(), ToJSON: () => '{}',
      GetTextPr: () => sourceStyle && creation.type !== 'numbering' ? sourceStyle.GetTextPr() : builder.CreateTextPr(),
      GetParaPr: () => copyParagraph ? sourceStyle.GetParaPr() : builder.CreateParaPr(), Style: sourceStyle?.Style, SetNoIndentAfter: document.GetAllStyles().find(item => typeof item.SetNoIndentAfter === 'function')?.SetNoIndentAfter, SetNoSpacingAfter: document.GetAllStyles().find(item => typeof item.SetNoSpacingAfter === 'function')?.SetNoSpacingAfter,
    } : document.GetStyle(commandScope.styleName);
    if (!style || !['paragraph', 'run', 'character', 'table', 'numbering'].includes(style.GetType())) return { error: 'O estilo não está mais disponível.' };
    const definition = style.ToJSON ? style.ToJSON() : '{}';
    const input = creation ? creation.changes || {} : commandScope.styleChanges;
    if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Propriedades de estilo inválidas.' };
    const changes = { ...input };
    if (creation && 'base' in creation) changes.base = creation.base;
    if (creation?.type === 'table' && sourceStyle?.GetType() === 'table' && !('base' in changes) && sourceStyle.Style?.BasedOn != null) {
      const parent = document.GetAllStyles().find(item => (item.Style?.Get_Id() ?? JSON.parse(item.ToJSON()).styleId) === sourceStyle.Style.BasedOn);
      if (!parent) return { error: 'O estilo base da tabela não está mais disponível. Reabra a janela.' };
      changes.base = parent.GetName();
    }
    if (creation?.type === 'paragraph' && sourceStyle?.GetType() === 'paragraph' && typeof sourceStyle.Style?.NoIndentAfter === 'boolean' && !('noIndentAfter' in changes)) changes.noIndentAfter = sourceStyle.Style.NoIndentAfter;
    if (creation?.type === 'paragraph' && sourceStyle?.GetType() === 'paragraph' && typeof sourceStyle.Style?.NoSpacingAfter === 'boolean' && !('noSpacingAfter' in changes)) changes.noSpacingAfter = sourceStyle.Style.NoSpacingAfter;
    const nativeResets = { bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikeout', doubleStrike: 'DStrikeout', caps: 'Caps', smallCaps: 'SmallCaps', highlight: 'HighLight' };
    // Typed leaves on the detached native copy. Never reconstruct TextPr from
    // the preset JSON codec: it does not represent every theme/modifier/field.
    const textLeaves = {
      'RFonts.Ascii': ['font'], 'RFonts.HAnsi': ['font'], 'RFonts.EastAsia': ['font'], 'RFonts.CS': ['font'],
      'RFonts.Hint': ['number', 0, 2, true],
      FontSizeCS: ['number', .5, 1638], BoldCS: ['boolean'], ItalicCS: ['boolean'], CS: ['boolean'], RTL: ['boolean'],
      Bold: ['boolean'], Italic: ['boolean'], Underline: ['boolean'], Strikeout: ['boolean'], DStrikeout: ['boolean'], Caps: ['boolean'], SmallCaps: ['boolean'],
      FontSize: ['number', .5, 1638], Spacing: ['number', -20 * 25.4 / 72, 100 * 25.4 / 72], Position: ['number', -100 * 25.4 / 72, 100 * 25.4 / 72],
      VertAlign: ['number', 0, 2, true], Ligatures: ['number', 0, 15, true],
      'Lang.Val': ['number', 0, 65535, true], 'Lang.EastAsia': ['number', 0, 65535, true], 'Lang.Bidi': ['number', 0, 65535, true],
    };
    const paragraphLeaves = {
      Bidi: ['boolean'], ContextualSpacing: ['boolean'], KeepNext: ['boolean'], KeepLines: ['boolean'], WidowControl: ['boolean'], PageBreakBefore: ['boolean'], SuppressLineNumbers: ['boolean'], SuppressAutoHyphens: ['boolean'], ParagraphComposer: ['boolean'], ComposerWidthAdjustment: ['number', 2, 9, true], OpticalMarginAlignment: ['boolean'], OpticalIntensity: ['number', 0, 40803, true], SpaceRedistribution: ['number', 0, 21, true], LastLineAdjustment: ['lastLine'], BalanceLines: ['balanceLines'],
      Jc: ['number', 0, 3, true], OutlineLvl: ['number', 0, 9, true],
      'Ind.Left': ['number', -558.8, 558.8], 'Ind.Right': ['number', -558.8, 558.8], 'Ind.FirstLine': ['number', -558.8, 558.8],
      'Spacing.Before': ['number', 0, 558.8], 'Spacing.After': ['number', 0, 558.8],
      'Spacing.BeforeLines': ['number', 0, 13200, true], 'Spacing.AfterLines': ['number', 0, 13200, true],
      'Spacing.BeforeAutoSpacing': ['boolean'], 'Spacing.AfterAutoSpacing': ['boolean'],
      'Spacing.Line': ['number', .0001, 558.8], 'Spacing.LineRule': ['number', 0, 2, true],
    };
    const fontThemes = ['majorAscii', 'majorHAnsi', 'majorEastAsia', 'majorBidi', 'minorAscii', 'minorHAnsi', 'minorEastAsia', 'minorBidi'];
    const colorRoles = { accent1: 0, accent2: 1, accent3: 2, accent4: 3, accent5: 4, accent6: 5, bg1: 6, bg2: 7, dk1: 8, dk2: 9, folHlink: 10, hlink: 11, lt1: 12, lt2: 13, tx1: 15, tx2: 16 };
    // Hash-pinned 10.0.0-169 shading enums. BuilderScript's Asc only exposes scope.
    const densities = { 0: 0, 5: 16, 10: 6, 12: 7, 15: 8, 20: 9, 25: 10, 30: 11, 35: 12, 37: 13, 40: 14, 45: 15, 50: 17, 55: 18, 60: 19, 62: 20, 65: 21, 70: 22, 75: 23, 80: 24, 85: 25, 87: 26, 90: 27, 95: 28, 100: 30 };
    const validPaint = value => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
      const keys = Object.keys(value);
      if (keys.length === 1 && value.auto === true) return true;
      if (keys.length === 1 && typeof value.hex === 'string' && /^#[a-f0-9]{6}$/i.test(value.hex)) return true;
      return keys.length > 0 && keys.every(key => ['theme', 'tint'].includes(key)) &&
        (!('theme' in value) || Object.prototype.hasOwnProperty.call(colorRoles, value.theme)) &&
        (!('tint' in value) || Number.isFinite(value.tint) && value.tint >= -1 && value.tint <= 1);
    };
    const preparePaint = (native, colorKey, fillKey, value, effective, keepFallback = false) => {
      const generated = builder.CreateTextPr();
      if ('theme' in value || 'tint' in value) {
        const prior = native[fillKey] || effective?.[fillKey];
        const priorId = prior?.fill?.color?.color?.id;
        const priorRole = Object.keys(colorRoles).find(role => colorRoles[role] === priorId);
        if (!value.theme && !priorRole) throw Error('A luminosidade exige uma cor de tema.');
        const role = value.theme || priorRole;
        generated.SetColor(builder.ThemeColor(role, value.tint ?? 0));
        const fill = priorRole ? prior.createDuplicate() : generated.TextPr.Unifill;
        fill.fill.color.color.id = colorRoles[role];
        if ('tint' in value && priorRole) {
          const modifiers = fill.fill.color.Mods;
          const luminosity = generated.TextPr.Unifill.fill.color.Mods;
          if (modifiers) modifiers.Mods = modifiers.Mods.filter(modifier => !['lumMod', 'lumOff', 'wordTint', 'wordShade'].includes(modifier.name)).concat(luminosity?.Mods || []);
          else fill.fill.color.Mods = luminosity;
        }
        native[fillKey] = fill;
        native[colorKey] = undefined;
        // Shading's public SetShd keeps an RGB fallback beside the theme fill.
        // Match that native representation; its copy constructor supplies white
        // when Color is absent, which would otherwise become a false fallback.
        if (keepFallback) {
          fill.check(document.Document.Get_Theme(), document.Document.Get_ColorMap());
          const rgba = fill.getRGBAColor();
          generated.SetColor(builder.Color(rgba.R, rgba.G, rgba.B));
          native[colorKey] = generated.TextPr.Color;
        }
      } else {
        generated.SetColor(value.auto ? builder.Color('auto') : builder.Color(...value.hex.slice(1).match(/.{2}/g).map(part => parseInt(part, 16))));
        native[colorKey] = generated.TextPr.Color;
        native[fillKey] = generated.TextPr.Unifill;
      }
    };
    const prepareShading = (native, effective, value) => {
      if (value === null) return undefined;
      if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length || Object.keys(value).some(key => !['none', 'density', 'base', 'foreground'].includes(key)) || 'none' in value && (typeof value.none !== 'boolean' || value.none && Object.keys(value).length !== 1) || 'density' in value && !Object.prototype.hasOwnProperty.call(densities, value.density) || ['base', 'foreground'].some(key => key in value && !validPaint(value[key]))) throw Error('Sombreamento inválido.');
      let shading = (native.Shd || effective?.Shd)?.Copy();
      if (!shading) { const properties = builder.CreateTextPr(); properties.SetShd('clear', builder.Color('auto')); shading = properties.TextPr.Shd; }
      if (value.none) shading.Value = 1;
      else {
        // Enabling keeps the native pattern; the UI density can be approximate.
        if (shading.Value === 1) shading.Value = 0;
        if ('density' in value) shading.Value = densities[value.density];
        if ('base' in value) preparePaint(shading, 'Fill', 'ThemeFill', value.base, undefined, true);
        if ('foreground' in value) preparePaint(shading, 'Color', 'Unifill', value.foreground, undefined, true);
      }
      return shading;
    };
    const nativeWord = typeof AscWord !== 'undefined' ? AscWord : typeof window !== 'undefined' ? window.parent?.AscWord : null;
    const validLeaf = (value, rule) => value === null || rule && (
      rule[0] === 'boolean' ? typeof value === 'boolean' :
      rule[0] === 'balanceLines' ? Boolean(nativeWord?.BalanceLines?.decode(value)) :
      rule[0] === 'lastLine' ? Boolean(nativeWord?.LastLineAdjustment?.decode(value)) :
      rule[0] === 'number' ? Number.isFinite(value) && value >= rule[1] && value <= rule[2] && (!rule[3] || Number.isInteger(value)) :
      rule[0] === 'font' && value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1 && (
        typeof value.name === 'string' && value.name.trim().length > 0 && value.name.length <= 128 || fontThemes.includes(value.theme)
      )
    );
    const advancedFields = ['ParagraphComposer', 'ComposerWidthAdjustment', 'OpticalMarginAlignment', 'OpticalIntensity', 'SpaceRedistribution', 'LastLineAdjustment', 'BalanceLines'];
    if (!creation && commandScope.styleDefinition) {
      const baseline = commandScope.styleTypography;
      const fields = Object.keys(changes.paragraphNative || {});
      const typographyOnly = baseline && style.GetType() === 'paragraph' &&
        Object.keys(changes).every(key => ['paragraphNative', 'noIndentAfter', 'noSpacingAfter'].includes(key)) &&
        fields.every(field => advancedFields.includes(field));
      let stale = commandScope.styleDefinition !== definition;
      if (typographyOnly) {
        // Only merge changes whose authored values are still as seen in the dialog.
        const original = JSON.parse(commandScope.styleDefinition);
        const current = JSON.parse(definition);
        const paragraph = style.GetParaPr().ParaPr;
        stale = original.styleId !== current.styleId || original.basedOn !== current.basedOn ||
          fields.some(field => paragraph[field] !== baseline.paragraph[field]) ||
          ('noIndentAfter' in changes && style.Style?.NoIndentAfter !== baseline.noIndentAfter) ||
          ('noSpacingAfter' in changes && style.Style?.NoSpacingAfter !== baseline.noSpacingAfter);
      }
      if (stale) return { error: 'O estilo mudou. Reabra a janela antes de aplicar.' };
    }
    let baseStyle;
    let numberingEdit;
    let renamed, organizationRename;
    if (commandScope.stylePanelOrganization) {
      const plan = commandScope.stylePanelOrganization;
      const properties = document.GetCustomProperties();
      if (properties.Get('Scopel.StylePanel.Organization') !== plan.before) return { error: 'A organização dos estilos mudou. Reabra o diálogo para aplicar a alteração.' };
      if (typeof plan.after !== 'string' || plan.after.length > 262144 || ![1, 2].includes(JSON.parse(plan.after)?.version)) return { error: 'Organização de estilos inválida.' };
      if (plan.after !== plan.before) organizationRename = plan.after;
    }
    let metadataEdits = creation ? { qFormat: null, uiPriority: null } : null;
    const styleId = JSON.parse(definition).styleId;
    if ('base' in changes) {
      if (changes.base === null) {
        if (!creation && typeof style.Style?.Set_BasedOn !== 'function') return { error: 'Remoção de base indisponível para este estilo.' };
      } else {
        baseStyle = document.GetStyle(changes.base);
        if (!baseStyle || baseStyle.GetType() !== style.GetType() || baseStyle.GetName() === style.GetName()) return { error: 'Estilo base inválido.' };
        const definitions = document.GetAllStyles().map(item => JSON.parse(item.ToJSON()));
        const visited = new Set([styleId]);
        let current = JSON.parse(baseStyle.ToJSON());
        while (current) {
          if (visited.has(current.styleId)) return { error: 'A herança formaria um ciclo.' };
          visited.add(current.styleId);
          current = definitions.find(item => item.styleId === current.basedOn);
        }
      }
    }
    const levelOwner = level => level?.GetPStyle?.() ?? level?.PStyle;
    let oldBinding;
    const readOldBinding = () => {
      const reference = !creation && style.GetParaPr?.().ParaPr?.NumPr;
      const number = reference && document.Document?.GetNumbering?.().GetNum(reference.NumId);
      return number && levelOwner(number.GetLvl(reference.Lvl ?? 0)) === styleId ? { number, level: reference.Lvl ?? 0 } : null;
    };
    const bindingWritable = (number, index) => {
      const current = number?.GetLvl?.(index);
      return typeof current?.Copy === 'function' && typeof current?.SetPStyle === 'function' && typeof number.SetLvl === 'function' && (!number.LvlOverride?.[index]?.GetLvl() || typeof number.SetLvlOverride === 'function');
    };
    const writeBinding = (number, index, owner) => {
      if (levelOwner(number.GetLvl(index)) === owner) return;
      const copy = number.GetLvl(index).Copy();
      copy.SetPStyle(owner);
      const override = number.LvlOverride?.[index];
      if (override?.GetLvl()) number.SetLvlOverride(copy, index, override.GetStartOverride());
      else number.SetLvl(copy, index);
    };
    const setters = {
      fontFamily: ['text', 'SetFontFamily', 'string'], fontSize: ['text', 'SetFontSize', 'number', 1, 3276],
      bold: ['text', 'SetBold', 'boolean'], italic: ['text', 'SetItalic', 'boolean'],
      alignment: ['paragraph', 'SetJc', 'alignment'], left: ['paragraph', 'SetIndLeft', 'number', -31680, 31680],
      right: ['paragraph', 'SetIndRight', 'number', -31680, 31680], firstLine: ['paragraph', 'SetIndFirstLine', 'number', -31680, 31680],
      before: ['paragraph', 'SetSpacingBefore', 'number', 0, 31680], after: ['paragraph', 'SetSpacingAfter', 'number', 0, 31680],
      keepNext: ['paragraph', 'SetKeepNext', 'boolean'], keepLines: ['paragraph', 'SetKeepLines', 'boolean'], widows: ['paragraph', 'SetWidowControl', 'boolean'],
      caps: ['text', 'SetCaps', 'boolean'], smallCaps: ['text', 'SetSmallCaps', 'boolean'], underline: ['text', 'SetUnderline', 'boolean'],
      strike: ['text', 'SetStrikeout', 'boolean'], doubleStrike: ['text', 'SetDoubleStrikeout', 'boolean'],
      tracking: ['text', 'SetSpacing', 'number', -400, 2000], position: ['text', 'SetPosition', 'number', -200, 200],
      vertAlign: ['text', 'SetVertAlign', 'vertical'], language: ['text', 'SetLanguage', 'language'], highlight: ['text', 'SetHighlight', 'highlight'],
      contextual: ['paragraph', 'SetContextualSpacing', 'boolean'], breakBefore: ['paragraph', 'SetPageBreakBefore', 'boolean'],
      outline: ['paragraph', 'SetOutlineLvl', 'number', 1, 9]
    };
    const nativeKeys = ['textNative', 'paragraphNative', 'textPaint', 'textShading', 'paragraphShading', 'borderChanges', 'tabChanges', 'fontFeatures'];
    const fontsToRegister = new Set();
    const assignLeaves = (native, values, leaves) => {
      for (const [path, value] of Object.entries(values)) {
        const parts = path.split('.'), leaf = parts.pop();
        const target = parts.reduce((object, part) => object[part], native);
        if (leaves[path][0] === 'font') {
          if (value?.name) fontsToRegister.add(value.name);
          target[leaf] = value?.name ? { Name: value.name, Index: -1 } : undefined;
          target[leaf + 'Theme'] = value?.theme;
        } else target[leaf] = value === null ? undefined : value;
      }
    };
    const prepareProperty = (owner, key, value, changes) => {
      let preparedTabs, preparedBorders, preparedTextPaint, preparedTextShading, preparedParagraphShading;
      if (key === 'borderChanges') {
        const sides = ['Top', 'Bottom', 'Left', 'Right', 'Between'];
        if (owner.type !== 'paragraph' || 'borders' in changes || !value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length || Object.keys(value).some(side => !sides.includes(side))) throw Error('Lados de borda inválidos.');
        for (const delta of Object.values(value)) {
          // 6pt/31pt are the existing integration bounds, not native SDK maxima.
          // Imported measures are retained unless that measure is explicitly edited.
          if (delta !== null && (!delta || typeof delta !== 'object' || Array.isArray(delta) || !Object.keys(delta).length || Object.keys(delta).some(leaf => !['type', 'size', 'space', 'paint'].includes(leaf)) || 'type' in delta && !['none', 'single'].includes(delta.type) || 'size' in delta && (!Number.isFinite(delta.size) || delta.size < .25 || delta.size > 6) || 'space' in delta && (!Number.isFinite(delta.space) || delta.space < 0 || delta.space > 31) || 'paint' in delta && !validPaint(delta.paint))) throw Error('Propriedade de borda inválida.');
        }
        const own = owner.paragraph().ParaPr;
        const effective = owner.effectiveParagraph?.() || own;
        preparedBorders = {};
        for (const [side, delta] of Object.entries(value)) {
          if (delta === null) { preparedBorders[side] = undefined; continue; }
          let border = (own.Brd?.[side] || effective.Brd?.[side])?.Copy();
          if (!border) { const properties = builder.CreateParaPr(); properties.SetBottomBorder('single', 4, 0, builder.Color('auto')); border = properties.ParaPr.Brd.Bottom; }
          if ('type' in delta) border.Value = delta.type === 'single' ? 1 : -1;
          if ('size' in delta) border.Size = delta.size * 25.4 / 72;
          if ('space' in delta) border.Space = delta.space * 25.4 / 72;
          if ('paint' in delta) preparePaint(border, 'Color', 'Unifill', delta.paint, undefined, true);
          preparedBorders[side] = border;
        }
        return (text, paragraph) => { for (const [side, border] of Object.entries(preparedBorders)) paragraph.ParaPr.Brd[side] = border; };
      }
      if (['textPaint', 'textShading', 'paragraphShading'].includes(key)) {
        if (typeof builder.CreateTextPr !== 'function' || typeof builder.Color !== 'function' || typeof builder.ThemeColor !== 'function') throw Error('Cores nativas indisponíveis.');
        if (key === 'textPaint') {
          if ('color' in changes || value !== null && !validPaint(value)) throw Error('Cor nativa inválida.');
          preparedTextPaint = owner.text().TextPr?.Copy();
          if (!preparedTextPaint) throw Error('Cópia nativa das cores indisponível.');
          if (value === null) { preparedTextPaint.Color = undefined; preparedTextPaint.Unifill = undefined; }
          else preparePaint(preparedTextPaint, 'Color', 'Unifill', value, owner.effectiveText?.());
        } else {
          const isParagraph = key === 'paragraphShading';
          if (isParagraph && (['run', 'character'].includes(owner.type) || 'fill' in changes)) throw Error('Sombreamento de parágrafo inválido.');
          const native = isParagraph ? owner.paragraph().ParaPr : owner.text().TextPr;
          if (typeof native?.Copy !== 'function') throw Error('Cópia nativa do sombreamento indisponível.');
          const effective = isParagraph ? owner.effectiveParagraph?.() || native : owner.effectiveText?.();
          const shading = prepareShading(native, effective, value);
          if (isParagraph) preparedParagraphShading = shading;
          else preparedTextShading = shading;
        }
        return (text, paragraph) => { if (key === 'textPaint') { text.TextPr.Color = preparedTextPaint.Color; text.TextPr.Unifill = preparedTextPaint.Unifill; } else if (key === 'textShading') text.TextPr.Shd = preparedTextShading; else paragraph.ParaPr.Shd = preparedParagraphShading; };
      }
      if (key === 'textNative' || key === 'paragraphNative') {
        const leaves = key === 'textNative' ? textLeaves : paragraphLeaves;
        if (!value || typeof value !== 'object' || Array.isArray(value) || Object.entries(value).some(([path, next]) => !Object.prototype.hasOwnProperty.call(leaves, path) || !validLeaf(next, leaves[path]))) throw Error('Propriedade nativa inválida.');
        if (key === 'paragraphNative' && ['run', 'character'].includes(owner.type)) throw Error('Este é um estilo de caractere.');
        const native = key === 'textNative' ? owner.text().TextPr : owner.paragraph().ParaPr;
        if (typeof native?.Copy !== 'function') throw Error('Cópia nativa das propriedades indisponível.');
        if (key === 'paragraphNative') for (const field of advancedFields) {
          if (!(field in value)) continue;
          const nativeWord = typeof AscWord !== 'undefined' ? AscWord : typeof window !== 'undefined' ? window.parent?.AscWord : null;
          if (owner.type !== 'paragraph' || !(field in native) || !nativeWord?.ParagraphComposer?.compatible(document.Document, field)) throw Error('Configuração de composição indisponível ou incompatível para este estilo.');
        }
        return (text, paragraph) => assignLeaves(key === 'textNative' ? text.TextPr : paragraph.ParaPr, value, leaves);
      }
      if (key === 'fontFeatures') {
        if (value !== null && (typeof value !== 'string' || value.length > 4096 || value !== '' && value.split(';').some(item => !/^[a-zA-Z0-9]{4}=\d{1,5}$/.test(item) || Number(item.split('=')[1]) > 65535))) throw Error('Recursos da fonte inválidos.');
        if (typeof owner.text().SetFontFeatures !== 'function') throw Error('Suporte a recursos da fonte indisponível.');
        return text => { text.SetFontFeatures(null); if (value !== null) text.SetFontFeatures(value); };
      }
      if (key === 'highlight') {
        if (value !== null && !['none', 'yellow', 'green', 'cyan', 'magenta', 'red', 'blue', 'darkBlue', 'darkCyan', 'darkGreen', 'darkMagenta', 'darkRed', 'darkYellow', 'darkGray', 'lightGray', 'white', 'black'].includes(value)) throw Error('Realce inválido.');
        if (typeof owner.text().SetHighlight !== 'function') throw Error('Realce nativo indisponível.');
        return text => { if (value === null) text.TextPr.Apply({ HighLight: null }); else text.SetHighlight(value); };
      }
      if (key === 'tabChanges') {
        if ('tabs' in changes || ['run', 'character', 'numbering'].includes(owner.type) || !Array.isArray(value) || value.length > 128) throw Error('Alterações de tabulação inválidas.');
        const nativeWord = typeof AscCommonWord !== 'undefined' ? AscCommonWord : typeof window !== 'undefined' ? window.parent?.AscCommonWord : null;
        if (!nativeWord?.CParaTabs || !nativeWord?.CParaTab) throw Error('Propriedades nativas de tabulação indisponíveis.');
        // BuilderScript replaces Asc with its scope-only facade. These native
        // enum values belong to the hash-pinned 10.0.0-169 SDK (commonDefines).
        const types = { Bar: 0, Center: 1, Clear: 2, Decimal: 3, Num: 5, Right: 7, Left: 8 };
        const leaders = { Dot: 0, Heavy: 1, Hyphen: 2, MiddleDot: 3, None: 4, Underscore: 5 };
        // CNumberingLvl.SetStopTab uses Num. Keep this type confined to levels;
        // editing one stop must not replace the other native Tabs entries.
        const editableTypes = ['Left', 'Center', 'Right', ...(owner.level ? ['Num'] : [])];
        const own = owner.paragraph().ParaPr?.Tabs;
        const effective = owner.effectiveParagraph?.()?.Tabs || own;
        const samePosition = (first, second) => Math.abs(first - second) < .001;
        const positionValid = position => Number.isFinite(position) && position >= 0 && position <= 558.8;
        let tabs = own?.Copy();
        for (const operation of value) {
          if (!operation || typeof operation !== 'object' || Array.isArray(operation) || Object.keys(operation).some(field => !['action', 'position', 'from', 'alignment', 'leader'].includes(field)) || !['set', 'clear', 'inherit', 'inheritAll'].includes(operation.action)) throw Error('Operação de tabulação inválida.');
          if (operation.action === 'inheritAll') {
            if (Object.keys(operation).length !== 1) throw Error('Restauração de tabulações inválida.');
            tabs = undefined; continue;
          }
          if (!positionValid(operation.position) || operation.from !== undefined && (operation.action !== 'set' || !positionValid(operation.from)) || operation.alignment !== undefined && (operation.action !== 'set' || !editableTypes.includes(operation.alignment)) || operation.leader !== undefined && (operation.action !== 'set' || !['None', 'Dot', 'Hyphen', 'MiddleDot', 'Underscore', 'Heavy'].includes(operation.leader))) throw Error('Propriedade de tabulação inválida.');
          const originalPosition = operation.from ?? operation.position;
          const source = effective?.Tabs.find(tab => samePosition(tab.Pos, originalPosition));
          if (operation.action === 'set' && source && !editableTypes.some(type => types[type] === source.Value)) throw Error('O tipo especial dessa parada foi preservado.');
          if (operation.from !== undefined && !source) throw Error('A parada original não está mais disponível.');
          if (operation.from !== undefined && !samePosition(operation.from, operation.position) && effective?.Tabs.some(tab => samePosition(tab.Pos, operation.position))) throw Error('Já existe uma parada nessa posição.');
          tabs ||= new nativeWord.CParaTabs();
          tabs.Tabs = tabs.Tabs.filter(tab => !samePosition(tab.Pos, operation.position));
          if (operation.action !== 'inherit') {
            const tab = operation.action === 'clear' ? new nativeWord.CParaTab(types.Clear, operation.position, leaders.None) : source?.Copy() || new nativeWord.CParaTab(types.Left, operation.position, leaders.None);
            tab.Pos = operation.position;
            if (operation.alignment !== undefined) tab.Value = types[operation.alignment];
            if (operation.leader !== undefined) tab.Leader = leaders[operation.leader];
            tabs.Tabs.push(tab);
            tabs.Tabs.sort((first, second) => first.Pos - second.Pos);
          }
        }
        if ((tabs?.Tabs.length || 0) > Math.max(64, own?.Tabs.length || 0)) throw Error('O estilo permite até 64 paradas próprias.');
        preparedTabs = tabs;
        return (text, paragraph) => { paragraph.ParaPr.Tabs = preparedTabs; };
      }
      throw Error('Propriedade nativa desconhecida.');
    };
    let effectiveProperties;
    const draftEffectiveProperties = tableDraft => {
      if (effectiveProperties && !tableDraft) return effectiveProperties;
      const live = document.Document, manager = live?.GetStyles?.();
      if (!manager?.Style) throw Error('Compilador nativo da herança indisponível.');
      const word = typeof AscWord !== 'undefined' ? AscWord : typeof window !== 'undefined' ? window.parent?.AscWord : null;
      const type = { paragraph: word?.styletype_Paragraph, run: word?.styletype_Character, character: word?.styletype_Character, table: word?.styletype_Table, numbering: word?.styletype_Numbering }[style.GetType()];
      if (type === undefined) throw Error('Tipo nativo da herança indisponível.');
      const owner = Object.create(live), styles = Object.create(manager);
      styles.Style = Object.create(manager.Style); styles.LogicDocument = owner; owner.Styles = styles;
      const liveNumbers = live.GetNumbering?.();
      if (liveNumbers) {
        const numbers = Object.create(liveNumbers); numbers.LogicDocument = owner; numbers.Num = Object.create(liveNumbers.Num);
        numbers.GetNum = id => {
          if (Object.prototype.hasOwnProperty.call(numbers.Num, id)) return numbers.Num[id];
          const number = liveNumbers.GetNum(id);
          if (number) numbers.Num[id] = Object.assign(Object.create(number), { Numbering: numbers });
          return number;
        };
        owner.Numbering = numbers;
      }
      const id = creation ? '__style_effective__' : styleId;
      const template = creation ? sourceStyle?.Style || manager.Get(manager.Get_Default_Paragraph()) : style.Style;
      const root = Object.assign(Object.create(template), { Id: id, Type: type, TextPr: style.GetTextPr().TextPr.Copy(), ParaPr: style.GetParaPr().ParaPr.Copy(),
        BasedOn: 'base' in changes ? baseStyle?.Style.Get_Id() : creation ? undefined : style.Style.BasedOn });
      if (creation) { root.Link = undefined; if (copyParagraph) root.ParaPr.NumPr = undefined; }
      if (tableDraft) {
        for (const [field,value] of Object.entries({ ...tableDraft.roots, ...tableDraft.regions })) root[field] = value.Copy();
        for (const key of tableDraft.rootTextResets) clearTableProperty(root,key);
      }
      styles.Style[id] = root;
      const result = styles.Get_Pr(id, type);
      if (['run', 'character'].includes(style.GetType())) {
        const context = document.GetCurrentParagraph().GetStyle();
        const text = styles.Get_Pr(context.Style.Get_Id(), context.Style.Get_Type()).TextPr.Copy();
        text.Merge(result.TextPr); result.TextPr = text;
      }
      if (!tableDraft) effectiveProperties = result;
      return result;
    };
    const needsDraftContext = creation || 'base' in changes || ['run', 'character'].includes(style.GetType());
    const propertyOwner = { type: style.GetType(), text: () => style.GetTextPr(), paragraph: () => style.GetParaPr(), effectiveText: () => needsDraftContext ? draftEffectiveProperties().TextPr : style.GetEffectiveTextPr?.().TextPr, effectiveParagraph: () => {
      if (needsDraftContext) return draftEffectiveProperties().ParaPr;
      const manager = document.Document?.GetStyles?.(); return manager && style.Style ? manager.Get_Pr(style.Style.Get_Id(), style.Style.Get_Type()).ParaPr : style.GetParaPr().ParaPr;
    } };
    const prepareLevelChanges = (numbering, value) => {
      if (value.levelChanges === undefined) return [];
      if (!Array.isArray(value.levelChanges) || value.levelChanges.length > 9 || value.levels.length || !value.create && value.nativeLevels) throw Error('Alterações de nível inválidas.');
      const seen = new Set();
      const NativeLevel = typeof AscWord !== 'undefined' ? AscWord.CNumberingLvl : typeof window !== 'undefined' ? window.parent?.AscWord?.CNumberingLvl : null;
      return value.levelChanges.map(entry => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry) || !Number.isInteger(entry.index) || entry.index < 0 || entry.index > 8 || seen.has(entry.index) || Object.keys(entry).length < 2 || Object.keys(entry).some(key => !['index', 'properties', 'format', 'text', 'alignment', 'start', 'restart', 'separator', 'legal', 'startOverride', 'styleId', 'reassign'].includes(key))) throw Error('Alteração de nível inválida.');
        seen.add(entry.index);
        if ('styleId' in entry && entry.styleId !== null && (typeof entry.styleId !== 'string' || !entry.styleId) || 'reassign' in entry && (!('styleId' in entry) || typeof entry.reassign !== 'boolean')) throw Error('Vínculo de nível inválido.');
        for (const key of ['start', 'startOverride']) if (key in entry && (!Number.isInteger(entry[key]) || entry[key] < (key === 'startOverride' ? -1 : 0) || entry[key] > 32767)) throw Error('Início de nível inválido.');
        if ('restart' in entry && (!Number.isInteger(entry.restart) || entry.restart < -1 || entry.restart > entry.index) || 'legal' in entry && typeof entry.legal !== 'boolean' || 'separator' in entry && !['tab', 'space', 'nothing'].includes(entry.separator) || 'alignment' in entry && !['left', 'center', 'right'].includes(entry.alignment)) throw Error('Sequência do nível inválida.');
        if ('text' in entry && (typeof entry.text !== 'string' || entry.text.length > 512 || Array.from(entry.text.matchAll(/%([1-9])/g)).some(match => Number(match[1]) > entry.index + 1)) || 'format' in entry && (typeof entry.format !== 'string' || !entry.format || entry.format.length > 64)) throw Error('Formato do nível inválido.');
        const current = numbering ? numbering.Num.GetLvl(entry.index) : NativeLevel.FromJson(value.nativeLevels[entry.index]);
        const copy = current.Copy();
        if ('format' in entry || 'text' in entry) {
          if (!NativeLevel?.FromJson) throw Error('Codec de formato de nível indisponível.');
          const format = entry.format || current.ToJson().numFmt.val;
          const parsed = NativeLevel.FromJson({ numFmt: { val: format }, lvlText: entry.text || '' });
          if (parsed.ToJson().numFmt.val !== format) throw Error('Formato de nível desconhecido.');
          if ('format' in entry) copy.Format = parsed.Format;
          if ('text' in entry) copy.LvlText = entry.text ? parsed.LvlText : [];
        }
        if ('alignment' in entry) copy.Jc = { left: 1, center: 2, right: 0 }[entry.alignment];
        for (const [key, field] of [['start', 'Start'], ['restart', 'Restart'], ['legal', 'IsLgl']]) if (key in entry) copy[field] = entry[key];
        if ('separator' in entry) copy.Suff = { nothing: 0, space: 1, tab: 2 }[entry.separator];
        if ('properties' in entry) {
          if (!entry.properties || typeof entry.properties !== 'object' || Array.isArray(entry.properties) || !Object.keys(entry.properties).length || Object.keys(entry.properties).some(key => !nativeKeys.includes(key) && key !== 'highlight')) throw Error('Propriedade contextual de nível inválida.');
          const text = builder.CreateTextPr(), paragraph = builder.CreateParaPr();
          text.Parent = paragraph.Parent = null;
          text.TextPr = copy.TextPr; paragraph.ParaPr = copy.ParaPr;
          const contextOwner = 'styleId' in entry ? entry.styleId : levelOwner(current);
          const contextStyle = (contextOwner && document.GetAllStyles().find(item => item.GetType() === 'paragraph' && (item.Style?.Get_Id() ?? JSON.parse(item.ToJSON()).styleId) === contextOwner)) || style;
          const owner = { type: 'paragraph', level: true, text: () => text, paragraph: () => paragraph,
            effectiveText: () => { const p = (contextStyle.GetEffectiveTextPr?.().TextPr || document.GetDefaultTextPr().TextPr).Copy(); p.Merge(current.TextPr); return p; },
            effectiveParagraph: () => { const p = document.GetDefaultParaPr().ParaPr.Copy(); p.Merge(current.ParaPr); return p; } };
          const edits = Object.entries(entry.properties).map(([key, next]) => prepareProperty(owner, key, next, entry.properties));
          for (const applyProperty of edits) applyProperty(text, paragraph);
          copy.TextPr = text.TextPr; copy.ParaPr = paragraph.ParaPr;
        }
        const changed = Object.keys(entry).some(key => !['index', 'startOverride', 'styleId', 'reassign'].includes(key)) && (typeof current.IsEqual !== 'function' || !current.IsEqual(copy));
        return { index: entry.index, copy, changed, startOverride: entry.startOverride };
      });
    };
    const prepareLevelBindings = (numbering, value) => {
      const entries = (value.levelChanges || []).filter(entry => 'styleId' in entry);
      if (!entries.length) return null;
      const styles = document.GetAllStyles().filter(item => item.GetType() === 'paragraph');
      const idOf = item => item.Style?.Get_Id() ?? JSON.parse(item.ToJSON()).styleId;
      const byId = id => styles.find(item => idOf(item) === id);
      const sameRef = (ref, numId, index) => ref?.NumId === numId && (ref.Lvl ?? 0) === index;
      const ownRef = item => item?.GetParaPr().ParaPr.NumPr;
      const rootAttaches = style.GetType() === 'paragraph' && value.attachToStyle !== false;
      const implicitRoot = !creation && rootAttaches;
      const desired = new Map(), styleChanges = new Map(), removals = [];
      for (const entry of entries) {
        if (rootAttaches && entry.index === value.level && (creation || entry.styleId !== styleId) || implicitRoot && entry.styleId === styleId && entry.index !== value.level) throw Error('O vínculo do estilo e o vínculo do nível precisam indicar o mesmo destino.');
        if (entry.styleId !== null && (!byId(entry.styleId) || [...desired.values()].includes(entry.styleId))) throw Error('Escolha um estilo de parágrafo diferente para cada nível.');
        desired.set(entry.index, entry.styleId);
      }
      const willMove = id => implicitRoot && id === styleId || [...desired.values()].includes(id);
      for (const entry of entries) {
        const target = numbering?.Num.GetLvl(entry.index), previousId = levelOwner(target), previousStyle = byId(previousId);
        const previousRef = ownRef(previousStyle);
        const targetOwned = numbering && sameRef(previousRef, value.id, entry.index);
        if (entry.styleId !== null && previousId !== entry.styleId && targetOwned && !entry.reassign && !willMove(previousId)) throw Error('Confirme a reassociação do estilo que já ocupa este nível.');
        if (previousId && previousId !== entry.styleId && targetOwned && !willMove(previousId)) styleChanges.set(previousId, { style: previousStyle, index: null });
        if (entry.styleId === null) continue;
        const nextStyle = byId(entry.styleId), reference = ownRef(nextStyle);
        if (reference && !sameRef(reference, value.id, entry.index)) {
          if (!entry.reassign) throw Error('Confirme a reassociação do estilo que já está vinculado a outro nível.');
          const oldNumber = document.Document?.GetNumbering?.().GetNum(reference.NumId);
          if (oldNumber && levelOwner(oldNumber.GetLvl(reference.Lvl ?? 0)) === entry.styleId) removals.push({ number: oldNumber, index: reference.Lvl ?? 0, owner: entry.styleId });
        }
        if (!(implicitRoot && entry.styleId === styleId) && !sameRef(reference, value.id, entry.index)) styleChanges.set(entry.styleId, { style: nextStyle, index: entry.index });
      }
      for (const entry of entries) if (numbering && !bindingWritable(numbering.Num, entry.index)) throw Error('Vínculo recíproco nativo indisponível.');
      for (const entry of removals) if (!bindingWritable(entry.number, entry.index)) throw Error('Vínculo recíproco anterior indisponível.');
      for (const edit of styleChanges.values()) {
        if (typeof edit.style.SetParaPr !== 'function' || typeof builder.CreateParaPr !== 'function' || typeof edit.style.GetParaPr().ParaPr.Copy !== 'function') throw Error('Cópia nativa do vínculo de estilo indisponível.');
        const properties = builder.CreateParaPr(); properties.Parent = null; properties.ParaPr = edit.style.GetParaPr().ParaPr.Copy();
        if (typeof properties.SetNumPr !== 'function') throw Error('Vínculo nativo de estilo indisponível.');
        edit.paragraph = properties;
      }
      return { entries, desired, styleChanges, removals };
    };
    const tableFields = { wholeTable:'TableWholeTable', firstRow:'TableFirstRow', lastRow:'TableLastRow', firstColumn:'TableFirstCol', lastColumn:'TableLastCol', bandedRow:'TableBand1Horz', bandedRowEven:'TableBand2Horz', bandedColumn:'TableBand1Vert', bandedColumnEven:'TableBand2Vert', topLeftCell:'TableTLCell', topRightCell:'TableTRCell', bottomLeftCell:'TableBLCell', bottomRightCell:'TableBRCell' };
    const tablePaths = {
      bold:['TextPr','Bold'], italic:['TextPr','Italic'], underline:['TextPr','Underline'], fontSize:['TextPr','FontSize'], caps:['TextPr','Caps'], smallCaps:['TextPr','SmallCaps'],
      paraAlignment:['ParaPr','Jc'], before:['ParaPr','Spacing','Before'], after:['ParaPr','Spacing','After'], indentLeft:['ParaPr','Ind','Left'], indentRight:['ParaPr','Ind','Right'], indentFirst:['ParaPr','Ind','FirstLine'], keepNext:['ParaPr','KeepNext'], keepLines:['ParaPr','KeepLines'], widowControl:['ParaPr','WidowControl'], noHyphen:['ParaPr','SuppressAutoHyphens'],
      tableAlignment:['TablePr','Jc'], tableIndent:['TablePr','TableInd'], tableWidth:['TablePr','TableW'], tableLayout:['TablePr','TableLayout'], tableSpacing:['TablePr','TableCellSpacing'], tableBackground:['TablePr','Shd'], rowBandSize:['TablePr','TableStyleRowBandSize'], colBandSize:['TablePr','TableStyleColBandSize'],
      vAlign:['TableCellPr','VAlign'], noWrap:['TableCellPr','NoWrap'], cellMargins:['TableCellPr','TableCellMar'], cellWidth:['TableCellPr','TableCellW'], background:['TableCellPr','Shd'],
      rowHeight:['TableRowPr','Height'], cantSplit:['TableRowPr','CantSplit'], tableHeader:['TableRowPr','TableHeader'], rowSpacing:['TableRowPr','TableCellSpacing'],
      ...Object.fromEntries(['Top','Bottom','Left','Right'].map(side=>['tableMargin'+side,['TablePr','TableCellMar',side]])),
    };
    const clearTableProperty = (owner, key) => {
      if (key === 'fontFamily') for (const slot of ['Ascii','HAnsi']) { owner.TextPr.RFonts[slot] = undefined; owner.TextPr.RFonts[slot+'Theme'] = undefined; }
      else if (key === 'textColor') { owner.TextPr.Color = undefined; owner.TextPr.Unifill = undefined; }
      else if (key === 'line') { owner.ParaPr.Spacing.Line = undefined; owner.ParaPr.Spacing.LineRule = undefined; }
      else if (key === 'margins') owner.TableCellPr.TableCellMar = undefined;
      else if (key === 'borders') for (const side of ['Top','Bottom','Left','Right']) owner.TableCellPr.TableCellBorders[side] = undefined;
      else {
        const path = key.startsWith('border.') ? ['TablePr','TableBorders',key.slice(7)] : tablePaths[key];
        const object = path?.slice(0,-1).reduce((v,k)=>v?.[k],owner);
        if (object) object[path.at(-1)] = undefined;
        if (['before','after'].includes(key)) { const side=key==='before'?'Before':'After'; owner.ParaPr.Spacing[side+'Lines']=undefined; owner.ParaPr.Spacing[side+'AutoSpacing']=undefined; }
      }
    };
    const prepareTableChanges = value => {
      if (style.GetType() !== 'table' || !value || typeof value !== 'object' || Array.isArray(value) || !creation && !Object.keys(value).length || Object.keys(value).length > 13) throw Error('Áreas de tabela inválidas.');
      const native = style.Style, regions = {}, rootTextResets = [], rootParagraphResets = [], changedRoots = new Set();
      const roots = { TextPr:style.GetTextPr().TextPr.Copy(), ParaPr:style.GetParaPr().ParaPr.Copy(), TablePr:native?.TablePr.Copy(), TableCellPr:native?.TableCellPr.Copy(), TableRowPr:native?.TableRowPr.Copy() };
      const emptyRegion = () => {
        const word = typeof AscWord !== 'undefined' ? AscWord : typeof window !== 'undefined' ? window.parent?.AscWord : null;
        const result = word?.DEFAULT_TABLE_STYLE_PR?.Copy();
        if (!result || !builder.CreateTablePr || !builder.CreateTableRowPr || !builder.CreateTableCellPr) throw Error('As propriedades nativas de tabela não estão disponíveis.');
        result.TextPr = builder.CreateTextPr().TextPr; result.ParaPr = builder.CreateParaPr().ParaPr;
        result.TablePr = builder.CreateTablePr().TablePr; result.TableRowPr = builder.CreateTableRowPr().RowPr; result.TableCellPr = builder.CreateTableCellPr().CellPr;
        return result;
      };
      if (creation) {
        for (const field of Object.values(tableFields)) regions[field] = sourceStyle?.GetType() === 'table' ? sourceStyle.Style[field].Copy() : emptyRegion();
        const empty = sourceStyle?.GetType() === 'table' ? null : emptyRegion();
        for (const field of ['TablePr','TableCellPr','TableRowPr']) { roots[field]=(empty?.[field] || sourceStyle.Style[field]).Copy(); changedRoots.add(field); }
      }
      const mm = 25.4/72, sides = ['Top','Bottom','Left','Right'];
      const number = (v,min,max,integer=false) => { if (!Number.isFinite(v) || v<min || v>max || integer&&!Number.isInteger(v)) throw Error('Medida de tabela inválida.'); return v; };
      const measurement = () => { const generated=builder.CreateTableCellPr(); generated.SetCellMarginLeft(0); return generated.CellPr.TableCellMar.Left.Copy(); };
      const measure = v => { if (!v || !['auto','fixed','percent'].includes(v.type) || Object.keys(v).some(k=>!['type','value'].includes(k))) throw Error('Largura inválida.'); const result=measurement(); result.Type={auto:0,fixed:1,percent:3}[v.type]; result.W=v.type==='auto'?0:number(v.value,0,v.type==='percent'?100:558.8/mm,v.type==='percent')*(v.type==='fixed'?mm:1); return result; };
      for (const [region, patch] of Object.entries(value).sort(([a],[b])=>Number(b==='wholeTable')-Number(a==='wholeTable'))) {
        const field = tableFields[region], whole=region==='wholeTable', rowArea=['wholeTable','firstRow','lastRow','bandedRow','bandedRowEven'].includes(region);
        if (!Object.prototype.hasOwnProperty.call(tableFields,region) || !patch || typeof patch !== 'object' || Array.isArray(patch) || !Object.keys(patch).length) throw Error('Propriedade de área de tabela inválida.');
        if (!creation && typeof native?.['Set_'+field] !== 'function') throw Error('A área nativa da tabela não pode ser alterada.');
        const copy = regions[field] || native?.[field]?.Copy() || emptyRegion(); regions[field] = copy;
        const effective = () => {
          const resolved=draftEffectiveProperties({ roots, regions, rootTextResets });
          if (resolved.TablePr.TableCellSpacing !== undefined) resolved.TableRowPr.TableCellSpacing=resolved.TablePr.TableCellSpacing;
          const value={}; for (const part of ['TextPr','ParaPr','TablePr','TableRowPr','TableCellPr']) { value[part]=resolved[part].Copy(); if (!whole && (part!=='TablePr') && (part!=='TableRowPr'||rowArea)) value[part].Merge(resolved[field][part]); }
          return value;
        };
        // Compile with just this declaration removed, including both whole-table storage locations.
        const inherited = key => {
          const own=copy.Copy(), rootCopies=Object.fromEntries(Object.entries(roots).map(([k,v])=>[k,v.Copy()]));
          clear(own,key); if (whole) clear(rootCopies,key);
          const resolved=draftEffectiveProperties({ roots:rootCopies, regions:{...regions,[field]:own}, rootTextResets });
          if (resolved.TablePr.TableCellSpacing !== undefined) resolved.TableRowPr.TableCellSpacing=resolved.TablePr.TableCellSpacing;
          if (!whole) for (const part of ['TextPr','ParaPr','TableCellPr',...(rowArea?['TableRowPr']:[])]) resolved[part].Merge(resolved[field][part]);
          return resolved;
        };
        const borderOwner = owner => whole?owner.TablePr.TableBorders:owner.TableCellPr.TableCellBorders;
        const effectiveBorder = side => {
          const resolved = effective(), cellBorder = resolved.TableCellPr.TableCellBorders[side];
          if (whole) return resolved.TablePr.TableBorders[side];
          if (cellBorder != null) return cellBorder;
          // Same TableCell.Get_Border fallback used by the snapshot reader.
          const horizontal = side === 'Top' || side === 'Bottom';
          const outerAreas = horizontal ? ['firstColumn','lastColumn','bandedColumn','bandedColumnEven'] : ['firstRow','lastRow','bandedRow','bandedRowEven'];
          const edgeAreas = {Top:['firstRow','topLeftCell','topRightCell'],Bottom:['lastRow','bottomLeftCell','bottomRightCell'],Left:['firstColumn','topLeftCell','bottomLeftCell'],Right:['lastColumn','topRightCell','bottomRightCell']};
          const outerEdge = resolved.TableRowPr.TableCellSpacing == null && (outerAreas.includes(region) || edgeAreas[side]?.includes(region));
          return resolved.TablePr.TableBorders[outerEdge ? side : horizontal ? 'InsideH' : 'InsideV'];
        };
        const clear = (owner,key) => { if (key.startsWith('border.')) borderOwner(owner)[key.slice(7)]=undefined; else clearTableProperty(owner,key); };
        for (const [key, delta] of Object.entries(patch)) {
          const path=tablePaths[key], border=key.startsWith('border.'), side=key.slice(7);
          if (!path && !['fontFamily','textColor','line','margins','borders'].includes(key) && !(border&&[...sides,...(whole?['InsideH','InsideV']:[])].includes(side))) throw Error('Propriedade de área de tabela inválida.');
          if (path?.[0]==='TablePr'&&!whole || path?.[0]==='TableRowPr'&&!rowArea || key==='tableHeader'&&!['wholeTable','firstRow'].includes(region)) throw Error('Propriedade indisponível nesta área.');
          if (delta === null) {
            clear(copy,key);
            if (whole) {
              const owner=border?'TablePr':path?.[0] || (key==='line'?'ParaPr':key==='margins'||key==='borders'?'TableCellPr':'TextPr');
              if (owner==='TextPr') rootTextResets.push(key); else { clear(roots,key); if(owner==='ParaPr') rootParagraphResets.push(key); else changedRoots.add(owner); }
            }
            continue;
          }
          if (key==='fontFamily') {
            if (typeof delta!=='string'||!delta.trim()||delta.length>128) throw Error('Família de fonte inválida.');
            assignLeaves(copy.TextPr,{'RFonts.Ascii':{name:delta},'RFonts.HAnsi':{name:delta}},textLeaves);
          } else if (key==='textColor') {
            if (!validPaint(delta)) throw Error('Cor do texto inválida.'); preparePaint(copy.TextPr,'Color','Unifill',delta,copy.TextPr.Unifill || !('theme' in delta || 'tint' in delta)?undefined:effective().TextPr);
          } else if (['background','tableBackground'].includes(key)) {
            const owner=key==='background'?'TableCellPr':'TablePr';
            if (delta?.none) { const base=inherited(key)[owner].Shd; if (base&&base.Value!==1) throw Error('Não é preservado ao salvar em DOCX; restaure a herança no estilo base.'); clear(copy,key); if (whole) { clear(roots,key);changedRoots.add(owner); } }
            else copy[owner].Shd=prepareShading(copy[owner],effective()[owner],delta);
          } else if (border || key==='borders') {
            const edits=border?{[side]:delta}:Object.fromEntries(sides.map(s=>[s,{type:delta}]));
            for (const [side,edit] of Object.entries(edits)) {
              if (!edit||typeof edit!=='object'||!Object.keys(edit).length||Object.keys(edit).some(k=>!['type','size','paint'].includes(k))||'type'in edit&&!['none','single'].includes(edit.type)) throw Error('Borda inválida.');
              let b=(border?borderOwner(copy)[side]||effectiveBorder(side):copy.TableCellPr.TableCellBorders[side]||effective().TableCellPr.TableCellBorders[side]||(!whole?effectiveBorder(side):undefined))?.Copy();
              if (!b) {const generated=builder.CreateParaPr();generated.SetBottomBorder('single',4,0,builder.Color('auto'));b=generated.ParaPr.Brd.Bottom.Copy();}
              if ('type'in edit) b.Value=edit.type==='single'?1:-1;
              if ('size'in edit) b.Size=number(edit.size,.125,6)*mm;
              if ('paint'in edit) {if(!validPaint(edit.paint))throw Error('Cor inválida.');preparePaint(b,'Color','Unifill',edit.paint);}
              (border?borderOwner(copy):copy.TableCellPr.TableCellBorders)[side]=b;
            }
          } else if (key==='cellMargins'||key==='margins') {
            if (delta==='default') {
              if (inherited(key).TableCellPr.TableCellMar != null) throw Error('Não é preservado ao salvar em DOCX; restaure a herança no estilo base.');
              copy.TableCellPr.TableCellMar=null;
            }
            else {
              const old=copy.TableCellPr.TableCellMar;
              const values=key==='margins'?Object.fromEntries(sides.map(side=>[side,['Left','Right'].includes(side)?number(delta,0,1584):old?.[side]?.W/mm||0])):delta;
              if (!values||typeof values!=='object'||Object.keys(values).length!==4||sides.some(side=>!Object.prototype.hasOwnProperty.call(values,side))) throw Error('Informe as quatro margens.');
              copy.TableCellPr.TableCellMar=Object.fromEntries(sides.map(side=>{const m=measurement();m.Type=1;m.W=number(values[side],0,(['Top','Bottom'].includes(side)?558.7:93.4)/mm)*mm;return[side,m];}));
            }
          } else if (key==='tableWidth'||key==='cellWidth') copy[path[0]][path[1]]=measure(delta);
          else if (key==='tableLayout') {if(!['fixed','autofit'].includes(delta))throw Error('Ajuste inválido.');copy.TablePr.TableLayout=delta==='fixed'?0:1;}
          else if (key==='rowHeight') {
            if (!delta||!['auto','atLeast','exact'].includes(delta.rule)||Object.keys(delta).some(k=>!['rule','value'].includes(k))) throw Error('Altura inválida.');
            if (delta.rule==='auto') {const base=inherited(key).TableRowPr.Height;if(base&&base.HRule!==1)throw Error('Não é preservado ao salvar em DOCX; restaure a herança no estilo base.');clear(copy,key);if(whole){clear(roots,key);changedRoots.add('TableRowPr');}}
            else {const generated=builder.CreateTableRowPr(); generated.SetHeight('atLeast',number(delta.value,0,558.8/mm)*20); const h=generated.RowPr.Height;h.HRule=delta.rule==='exact'?2:0;copy.TableRowPr.Height=h;}
          } else if (key==='line') {
            if (!delta||!['single','multiple','atLeast','exact'].includes(delta.rule)||Object.keys(delta).some(k=>!['rule','value'].includes(k))) throw Error('Entrelinha inválida.');
            copy.ParaPr.Spacing.LineRule={single:1,multiple:1,atLeast:0,exact:2}[delta.rule];copy.ParaPr.Spacing.Line=delta.rule==='single'?1:number(delta.value,.01,delta.rule==='multiple'?100:558.8/mm)*(delta.rule==='multiple'?1:mm);
          } else {
            let v=delta;
            if (['tableSpacing','rowSpacing'].includes(key)) {
              if (delta==='none') {const base=inherited(key)[path[0]][path[1]];if(base!=null)throw Error('Não é preservado ao salvar em DOCX; restaure a herança no estilo base.');v=undefined;if(whole){clear(roots,key);changedRoots.add(path[0]);}}
              else v=number(delta,0,21.4/mm)*mm;
            } else if (['bold','italic','underline','caps','smallCaps','keepNext','keepLines','widowControl','noHyphen','noWrap','cantSplit','tableHeader'].includes(key)) {
              if (typeof delta!=='boolean') throw Error('Estado inválido.');
              if (key==='tableHeader'&&!delta) {if(inherited(key).TableRowPr.TableHeader)throw Error('Não é preservado ao salvar em DOCX; restaure a herança no estilo base.');v=undefined;if(whole){clear(roots,key);changedRoots.add('TableRowPr');}}
            } else if (key==='fontSize') v=number(delta,.5,1638);
            else if (['rowBandSize','colBandSize'].includes(key)) v=number(delta,1,Number.MAX_SAFE_INTEGER,true);
            else if (['tableAlignment','paraAlignment','vAlign'].includes(key)) v=number(delta,0,key==='paraAlignment'?3:2,true);
            else if (key.startsWith('tableMargin')) {v=measurement();v.Type=1;v.W=number(delta,0,(['tableMarginTop','tableMarginBottom'].includes(key)?558.7:93.4)/mm)*mm;}
            else v=number(delta,['tableIndent','indentLeft','indentRight','indentFirst'].includes(key)?-(key==='tableIndent'?380.9:558.8)/mm:0,(key==='tableIndent'?380.9:558.8)/mm)*mm;
            let target=copy;for(const part of path.slice(0,-1)) target=target[part] ||= {};target[path.at(-1)]=v;
            if (['before','after'].includes(key)) {const side=key==='before'?'Before':'After';copy.ParaPr.Spacing[side+'Lines']=undefined;copy.ParaPr.Spacing[side+'AutoSpacing']=false;}
          }
        }
      }
      if (!creation && [...changedRoots].some(field=>typeof native?.['Set_'+field]!=='function')) throw Error('O padrão nativo da tabela não pode ser restaurado.');
      return { regions, roots:changedRoots.size?Object.fromEntries([...changedRoots].map(field=>[field,roots[field]])):undefined, rootTextResets, rootParagraphResets };
    };
    let tableEdit = creation?.type === 'table' && sourceStyle?.GetType() === 'table' ? prepareTableChanges({}) : undefined;
    const propertyEdits = [];
    for (const key of Object.keys(changes)) {
      const value = changes[key];
      if (nativeKeys.includes(key)) { propertyEdits.push(prepareProperty(propertyOwner, key, value, changes)); continue; }
      if (key === 'tableChanges') { tableEdit = prepareTableChanges(value); continue; }
      if (key === 'styleMeta') {
        if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(field => !['next', 'qFormat', 'uiPriority'].includes(field))) return { error: 'Metadados de estilo inválidos.' };
        const owner = creation ? sourceStyle?.Style || document.GetAllStyles().find(item => item.Style)?.Style : style.Style;
        const registry = document.Document?.GetStyles?.();
        for (const [field, next] of Object.entries(value)) {
          const method = { next: 'Set_Next', qFormat: 'SetQFormat', uiPriority: 'SetUiPriority' }[field];
          if (typeof owner?.[method] !== 'function') return { error: 'Metadado nativo indisponível: ' + field };
          if (field === 'next') {
            if (style.GetType() !== 'paragraph') return { error: 'O próximo parágrafo exige um estilo de parágrafo.' };
            if (next !== null) {
              if (!next || typeof next !== 'object' || Array.isArray(next) || Object.keys(next).length !== 1 || !(next.self === true || typeof next.id === 'string' && next.id.length > 0)) return { error: 'Próximo parágrafo inválido.' };
              if ('id' in next) {
                const target = registry?.Get(next.id) || document.GetAllStyles().find(item => item.Style?.Get_Id() === next.id)?.Style;
                if (!target || target.Get_Type() !== 1) return { error: 'Escolha um estilo de parágrafo válido.' };
              }
            }
          } else if (field === 'qFormat') {
            if (next !== null && typeof next !== 'boolean') return { error: 'Estado da galeria inválido.' };
            if (!creation && ['Header', 'Footer', 'FootnoteText', 'EndnoteText'].some(key => registry?.Default?.[key] === owner.Get_Id())) return { error: 'O editor mantém este estilo na galeria.' };
          } else if (next !== null && (!Number.isInteger(next) || next < -2147483648 || next > 2147483647)) return { error: 'A prioridade deve ser um inteiro entre -2147483648 e 2147483647.' };
        }
        metadataEdits = { ...metadataEdits, ...value };
        continue;
      }
      if (key === 'noIndentAfter') {
        if (style.GetType() !== 'paragraph' || value !== null && typeof value !== 'boolean' || typeof style.SetNoIndentAfter !== 'function') return { error: 'Regra de recuo indisponível para este estilo.' };
        continue;
      }
      if (key === 'noSpacingAfter') {
        if (style.GetType() !== 'paragraph' || value !== null && typeof value !== 'boolean' || typeof style.SetNoSpacingAfter !== 'function') return { error: 'Regra de espaçamento indisponível para este estilo.' };
        continue;
      }
      if (key === 'name') {
        if (typeof style.SetName !== 'function' || typeof value !== 'string' || !value.trim() || value.trim().length > 128) return { error: 'Nome do estilo inválido.' };
        const normalized = value.trim().normalize('NFC').toLocaleLowerCase('pt-BR');
        const id = JSON.parse(definition).styleId;
        if (document.GetAllStyles().some(item => JSON.parse(item.ToJSON()).styleId !== id && item.GetName().normalize('NFC').toLocaleLowerCase('pt-BR') === normalized)) return { error: 'Já existe outro estilo com esse nome.' };
        if (value.trim() !== commandScope.styleName) renamed = value.trim();
        if (renamed && typeof document.GetCustomProperties === 'function') {
          const raw = organizationRename || document.GetCustomProperties().Get('Scopel.StylePanel.Organization');
          if (typeof raw === 'string' && raw.length <= 262144) {
            const organization = JSON.parse(raw);
            if ([1, 2].includes(organization.version)) {
              const type = style.GetType() === 'run' ? 'character' : style.GetType();
              const oldKey = JSON.stringify([type, commandScope.styleName]), newKey = JSON.stringify([type, renamed]);
              const remap = key => key === oldKey ? newKey : key;
              if (organization.moves) organization.moves = Object.fromEntries(Object.entries(organization.moves).map(([id, list]) =>
                [id, list.map(move => move.map(remap))]));
              organization.orders = Object.fromEntries(Object.entries(organization.orders || {}).map(([id, keys]) => [id, keys.map(remap)]));
              organization.overrides = Object.fromEntries(Object.entries(organization.overrides || {}).map(([key, group]) => [remap(key), group]));
              const serialized = JSON.stringify(organization);
              if (serialized.length > 262144) return { error: 'A organização dos estilos excede o limite de gravação.' };
              if (serialized !== raw) organizationRename = serialized;
            }
          }
        }
        continue;
      }
      if (key === 'numbering') {
        if (!['paragraph', 'numbering'].includes(style.GetType()) || !value) return { error: 'Lista inválida.' };
        if (value.remove === true) {
          if (style.GetType() === 'numbering') return { error: 'Um estilo de numeração precisa permanecer vinculado a uma lista.' };
          const NativeNumPr = typeof AscWord !== 'undefined' ? AscWord.NumPr : window.parent.AscWord?.NumPr;
          if (typeof NativeNumPr !== 'function') return { error: 'Supressão nativa de numeração indisponível.' };
          oldBinding = readOldBinding();
          if (oldBinding && !bindingWritable(oldBinding.number, oldBinding.level)) return { error: 'Vínculo recíproco nativo indisponível.' };
          numberingEdit = { remove: true }; continue;
        }
        if (typeof value.id !== 'string' || !Number.isInteger(value.level) || value.level < 0 || value.level > 8 || !Array.isArray(value.levels) || ![0, 9].includes(value.levels.length)) return { error: 'Lista inválida.' };
        if (!value.create && value.levels.length) return { error: 'Edite a tipografia de listas existentes por alterações explícitas de nível.' };
        if ('attachToStyle' in value && typeof value.attachToStyle !== 'boolean' || value.create && value.attachToStyle === false) return { error: 'Vínculo de lista inválido.' };
        if (value.create && (!['numbered', 'bullet'].includes(value.create) || value.levels.length !== 9 && !value.nativeLevels)) return { error: 'Tipo de lista inválido.' };
        if (value.nativeLevels !== undefined) {
          if (!value.create) return { error: 'Edite listas existentes por alterações explícitas de nível.' };
          if (value.levels.length || !Array.isArray(value.nativeLevels) || value.nativeLevels.length !== 9 || JSON.stringify(value.nativeLevels).length > 262144) return { error: 'Níveis nativos inválidos.' };
          const NativeLevel = typeof AscWord !== 'undefined' ? AscWord.CNumberingLvl : window.parent.AscWord?.CNumberingLvl;
          if (!NativeLevel?.FromJson) return { error: 'Codec nativo de numeração indisponível.' };
          for (const [index, entry] of value.nativeLevels.entries()) {
            if (!entry || typeof entry.numFmt?.val !== 'string' || typeof entry.lvlText !== 'string' || entry.lvlText.length > 512 || Array.from(entry.lvlText.matchAll(/%([1-9])/g)).some(match => Number(match[1]) > index + 1) || entry.start != null && (!Number.isInteger(entry.start) || entry.start < 0 || entry.start > 32767)) return { error: 'Nível nativo inválido.' };
            if (entry.startOverride !== undefined && (!Number.isInteger(entry.startOverride) || entry.startOverride < -1 || entry.startOverride > 32767)) return { error: 'Reinício nativo inválido.' };
            const parsed = NativeLevel.FromJson(entry);
            if (parsed.ToJson().numFmt.val !== entry.numFmt.val) return { error: 'Formato nativo desconhecido.' };
          }
        }
        for (const [index, next] of value.levels.entries()) {
          if (!['decimal', 'decimalZero', 'lowerLetter', 'upperLetter', 'lowerRoman', 'upperRoman', 'bullet', 'none'].includes(next.listFormat) || !Number.isInteger(next.listStart) || next.listStart < 1 || next.listStart > 9999 || typeof next.listText !== 'string' || next.listText.length > 128 || Array.from(next.listText.matchAll(/%([1-9])/g)).some(match => Number(match[1]) > index + 1) || !Number.isFinite(next.listLeft) || Math.abs(next.listLeft) > 1584 || !Number.isFinite(next.listHanging) || Math.abs(next.listHanging) > 1584 || !['parent', 'never'].includes(next.restart) || !['tab', 'space', 'nothing'].includes(next.separator) || !['left', 'center', 'right'].includes(next.alignment) || typeof next.markerFont !== 'string' || !next.markerFont.trim() || next.markerFont.length > 128 || next.markerSize != null && (!Number.isFinite(next.markerSize) || next.markerSize < 1 || next.markerSize > 3276) || ['markerBold', 'markerItalic'].some(key => next[key] != null && typeof next[key] !== 'boolean') || next.markerColor != null && !/^#[a-f0-9]{6}$/i.test(next.markerColor)) return { error: 'Propriedade de lista inválida.' };
        }
        if (value.create) { oldBinding = readOldBinding(); numberingEdit = { value, levels: [], preparedLevels: prepareLevelChanges(null, value), bindingPlan: prepareLevelBindings(null, value) }; continue; }
        if (preview) {
          const number = document.Document?.GetNumbering?.().GetNum(value.id);
          if (!number) return { error: 'A lista não está mais disponível.' };
          const numbering = { Num: number };
          oldBinding = readOldBinding();
          numberingEdit = { value, numbering, preparedLevels: prepareLevelChanges(numbering, value), bindingPlan: prepareLevelBindings(numbering, value) };
          continue;
        }
        const numbering = numberingById(document, value.id);
        if (!numbering) return { error: 'A lista não está mais disponível.' };
        const baseline = numbering.ToJSON();
        if (baseline !== value.baseline) return { error: 'A lista mudou. Reabra a janela.' };
        const found = { numbering, data: JSON.parse(baseline) };
        const number = Object.values(found.data.num)[0];
        const definition = found.data.abstractNum[number.abstractNumId];
        if (style.GetType() === 'numbering' && definition.styleLink && definition.styleLink !== JSON.parse(style.ToJSON()).styleId) return { error: 'A lista pertence a outro estilo de numeração.' };
        const target = found.numbering.Num.GetLvl(value.level);
        if (!target) return { error: 'Nível indisponível.' };
        if (value.attachToStyle !== false && style.GetType() !== 'numbering' && levelOwner(target) && levelOwner(target) !== styleId) {
          const owner = document.GetAllStyles().find(item => JSON.parse(item.ToJSON()).styleId === levelOwner(target));
          const ownerReference = owner?.GetParaPr().ParaPr?.NumPr;
          if (ownerReference?.NumId === value.id && (ownerReference.Lvl ?? 0) === value.level) return { error: 'Esse nível já está vinculado a outro estilo.' };
        }
        if (style.GetType() !== 'numbering') oldBinding = readOldBinding();
        if (value.attachToStyle !== false && style.GetType() !== 'numbering' && (!bindingWritable(found.numbering.Num, value.level) || oldBinding && !bindingWritable(oldBinding.number, oldBinding.level))) return { error: 'Vínculo recíproco nativo indisponível.' };
        numberingEdit = { ...found, value, levels: definition.lvl, preparedLevels: prepareLevelChanges(found.numbering, value), bindingPlan: prepareLevelBindings(found.numbering, value) };
        continue;
      }
      if (key === 'base') {
        continue;
      }
      if (key === 'lineRule' || key === 'lineValue') continue;
      if (key === 'color' && (value === null || value === 'auto')) continue;
      if (key === 'color' || key === 'fill') {
        if (!/^#[a-f0-9]{6}$/i.test(value)) return { error: 'Cor inválida.' };
        continue;
      }
      if (key === 'tabs') {
        if (!Array.isArray(value) || value.length > 64 || value.some(tab => !Number.isFinite(tab.pos) || tab.pos < 0 || tab.pos > 31680 || !['left', 'center', 'right'].includes(tab.val))) return { error: 'Tabulação inválida.' };
        const existing = JSON.parse(definition).pPr?.tabs || [];
        if (existing.some(tab => !['left', 'center', 'right'].includes(tab.val) || tab.leader && tab.leader !== 'none')) return { error: 'As tabulações especiais foram preservadas; edição indisponível.' };
        continue;
      }
      if (key === 'borders') {
        if (!Array.isArray(value) || value.length > 5 || value.some(border => !['top', 'bottom', 'left', 'right', 'between'].includes(border.side) || !['single', 'none'].includes(border.type) || !Number.isFinite(border.size) || border.size < 0 || border.size > 48 || !Number.isFinite(border.space) || border.space < 0 || border.space > 31 || !/^#[a-f0-9]{6}$/i.test(border.color))) return { error: 'Borda inválida.' };
        continue;
      }
      const rule = setters[key];
      if (value === null && rule?.[0] === 'text') {
        if (nativeResets[key]) {
          const native = style.GetTextPr().TextPr;
          if (typeof native?.Apply !== 'function' || typeof native?.Copy !== 'function') return { error: 'A candidata não oferece a capacidade nativa para herdar esta propriedade.' };
        }
        continue;
      }
      if (!rule || rule[2] === 'number' && (!Number.isFinite(value) || value < rule[3] || value > rule[4]) || rule[2] === 'boolean' && typeof value !== 'boolean' || rule[2] === 'string' && (typeof value !== 'string' || !value.trim() || value.length > 128) || rule[2] === 'alignment' && !['left', 'right', 'center', 'both'].includes(value)) return { error: 'Propriedade de estilo inválida: ' + key };
      if (rule[2] === 'vertical' && !['baseline', 'superscript', 'subscript'].includes(value) || rule[2] === 'language' && !['pt-BR', 'pt-PT', 'en-US', 'en-GB', 'es-ES', 'fr-FR', 'de-DE', 'ja-JP', 'zh-CN', 'ar-SA', 'he-IL'].includes(value) || rule[2] === 'highlight' && !['none', 'yellow', 'green', 'cyan', 'magenta', 'red', 'blue', 'darkBlue', 'darkCyan', 'darkGreen', 'darkMagenta', 'darkRed', 'darkYellow', 'darkGray', 'lightGray', 'white', 'black'].includes(value)) return { error: 'Propriedade de estilo inválida: ' + key };
      if (['run', 'character'].includes(style.GetType()) && rule[0] === 'paragraph') return { error: 'Este é um estilo de caractere.' };
    }
    if ('lineValue' in changes || 'lineRule' in changes) {
      if (!['auto', 'exact', 'atLeast'].includes(changes.lineRule) || !Number.isFinite(changes.lineValue) || changes.lineValue <= 0 || changes.lineValue > 31680) return { error: 'Entrelinha inválida.' };
    }
    if (['run', 'character'].includes(style.GetType()) && Object.keys(changes).some(key => ['lineValue', 'lineRule', 'fill', 'tabs', 'borders'].includes(key))) return { error: 'Este é um estilo de caractere.' };
    if (api && !preview && !apply) return { validated: true }; // UI preflight: validation only, no native action.
    if (!preview && !creation && Object.keys(changes).length === 1 && 'noIndentAfter' in changes) {
      if (style.SetNoIndentAfter(changes.noIndentAfter) !== true) return { error: 'O editor recusou a regra de recuo.' };
      return { saved: true, name: commandScope.styleName };
    }
    if (!preview && !creation && Object.keys(changes).length === 1 && 'noSpacingAfter' in changes) {
      if (style.SetNoSpacingAfter(changes.noSpacingAfter) !== true) return { error: 'O editor recusou a regra de espaçamento.' };
      return { saved: true, name: commandScope.styleName };
    }
    const text = style.GetTextPr();
    const paragraph = style.GetParaPr();
    // GetTextPr returns a native copy, but public setters notify its Parent.
    // Detach while preparing the requested delta, then commit once via SetTextPr.
    if ('Parent' in text) text.Parent = null;
    if ('Parent' in paragraph) paragraph.Parent = null;
    // A type copy keeps compatible native formatting, including imported leaves.
    // Its list remains owned by the original style and reciprocal PStyle binding.
    if (copyParagraph) paragraph.ParaPr.NumPr = undefined;
    if (!preview) {
      if (creation) style = document.CreateStyle(creation.name.trim(), types[creation.type]);
      // Builder omits the native UI's custom flag; set it in this same action for OOXML persistence.
      if (creation) style.Style.SetCustom?.(true);
      if (renamed && style.SetName(renamed) !== true) return { error: 'O editor recusou a renomeação do estilo.' };
      if (organizationRename) document.GetCustomProperties().Add('Scopel.StylePanel.Organization', organizationRename);
      if ('noIndentAfter' in changes && style.SetNoIndentAfter(changes.noIndentAfter) !== true) return { error: 'O editor recusou a regra de recuo.' };
      if ('noSpacingAfter' in changes && style.SetNoSpacingAfter(changes.noSpacingAfter) !== true) return { error: 'O editor recusou a regra de espaçamento.' };
    }
    const color = value => value === 'auto' ? builder.Color('auto') : builder.Color(...value.slice(1).match(/.{2}/g).map(part => parseInt(part, 16)));
    for (const key of Object.keys(changes)) {
      const rule = setters[key];
      if (rule) {
        if (key === 'fontFamily') assignLeaves(text.TextPr, { 'RFonts.Ascii': changes[key] === null ? null : { name: changes[key] }, 'RFonts.HAnsi': changes[key] === null ? null : { name: changes[key] } }, textLeaves);
        else if (changes[key] === null && nativeResets[key]) text.TextPr.Apply({ [nativeResets[key]]: null });
        else (rule[0] === 'text' ? text : paragraph)[rule[1]](changes[key]);
      }
    }
    for (const key of tableEdit?.rootParagraphResets || []) clearTableProperty({ ParaPr:paragraph.ParaPr },key);
    for (const applyProperty of propertyEdits) applyProperty(text, paragraph);
    for (const key of tableEdit?.rootTextResets || []) clearTableProperty({ TextPr:text.TextPr },key);
    if ('lineValue' in changes) paragraph.SetSpacingLine(changes.lineValue, changes.lineRule);
    if ('color' in changes) text.SetColor(changes.color === null ? null : color(changes.color));
    if ('fill' in changes) paragraph.SetShd('clear', color(changes.fill));
    if ('tabs' in changes) paragraph.SetTabs(changes.tabs.map(tab => tab.pos), changes.tabs.map(tab => tab.val));
    if ('borders' in changes) for (const border of changes.borders) paragraph['Set' + border.side[0].toUpperCase() + border.side.slice(1) + 'Border'](border.type, border.size, border.space, color(border.color));
    const writesText = Boolean(creation && sourceStyle && creation.type !== 'numbering' || tableEdit?.rootTextResets.length || Object.keys(changes).some(key => key === 'color' || key === 'textPaint' || key === 'textShading' || key === 'fontFeatures' || key === 'textNative' || setters[key]?.[0] === 'text'));
    if (preview) return { prepared: true, id: creation ? '__style_preview__' : styleId,
      type: style.GetType() === 'run' ? 'character' : style.GetType(), name: creation?.name.trim() || renamed || commandScope.styleName, writesText,
      nativeStyle: creation ? undefined : style.Style, text: text.TextPr, paragraph: paragraph.ParaPr,
      basedOn: 'base' in changes ? baseStyle ? baseStyle.Style?.Get_Id() ?? JSON.parse(baseStyle.ToJSON()).styleId : null : style.Style?.BasedOn,
      noIndentAfter: 'noIndentAfter' in changes ? changes.noIndentAfter === null ? undefined : changes.noIndentAfter : style.Style?.NoIndentAfter,
      noSpacingAfter: 'noSpacingAfter' in changes ? changes.noSpacingAfter === null ? undefined : changes.noSpacingAfter : style.Style?.NoSpacingAfter,
      numbering: numberingEdit, oldBinding, styleMeta: metadataEdits, table:tableEdit, creation: Boolean(creation) };
    const tableRefresh = [];
    if (!creation && style.GetType() === 'table' && Object.keys(changes).some(key => !['name', 'styleMeta'].includes(key))) {
      if (typeof document.GetAllTables !== 'function' || typeof document.GetAllStyles !== 'function') throw Error('A atualização nativa das tabelas não está disponível.');
      const catalog = new Map(document.GetAllStyles().filter(item => item.GetType() === 'table').map(item => [item.Style.Get_Id(), item]));
      const preferred = draftEffectiveProperties(tableEdit).TablePr;
      const widthPatch = changes.tableChanges?.wholeTable;
      const fitToPage = widthPatch && ('tableWidth' in widthPatch || 'tableLayout' in widthPatch) && preferred.TableW?.Type === 3 && preferred.TableW.W === 100 && preferred.TableLayout === 1;
      for (const table of document.GetAllTables()) {
        const ownId = table.Table.Get_TableStyle(), visited = new Set();
        let id = ownId, widthOverride = false, layoutOverride;
        while (id && !visited.has(id)) {
          if (id === styleId) {
            const ownStyle = catalog.get(ownId);
            if (!ownStyle || typeof table.SetStyle !== 'function') throw Error('A tabela não permite atualizar seu estilo.');
            const inheritWidth = fitToPage && !widthOverride;
            const inheritLayout = inheritWidth && (layoutOverride ?? preferred.TableLayout) === 1 && table.Table.Pr?.TableLayout !== undefined && table.Table.Pr.TableLayout !== 1;
            if (inheritWidth && typeof table.Table.Set_TableW !== 'function' || inheritLayout && typeof table.Table.SetTableLayout !== 'function') throw Error('A tabela não permite restaurar a largura herdada.');
            tableRefresh.push({ table, style: ownStyle, inheritWidth, inheritLayout });
            break;
          }
          const child = catalog.get(id)?.Style;
          if (child?.TableWholeTable?.TablePr.TableW !== undefined || child?.TablePr?.TableW !== undefined) widthOverride = true;
          layoutOverride ??= child?.TableWholeTable?.TablePr.TableLayout ?? child?.TablePr?.TableLayout;
          visited.add(id); id = child?.BasedOn;
        }
      }
    }
    // Public SetFontFamily queues each family for native loading before recalculation.
    for (const name of fontsToRegister) builder.CreateTextPr().SetFontFamily(name);
    if (writesText) style.SetTextPr(text);
    if (tableEdit) {
      if (tableEdit.roots) for (const [field,value] of Object.entries(tableEdit.roots)) style.Style['Set_'+field](value);
      for (const [field,value] of Object.entries(tableEdit.regions)) style.Style['Set_'+field](value);
    }
    if (!numberingEdit && (copyParagraph || tableEdit?.rootParagraphResets.length || Object.keys(changes).some(key => ['lineValue', 'fill', 'tabs', 'tabChanges', 'borders', 'borderChanges', 'paragraphNative', 'paragraphShading'].includes(key) || setters[key]?.[0] === 'paragraph'))) style.SetParaPr(paragraph);
    if (changes.base === null && !creation) style.Style.Set_BasedOn(undefined);
    else if (baseStyle) style.SetBasedOn(baseStyle);
    if (metadataEdits) for (const [field, value] of Object.entries(metadataEdits)) {
      const native = style.Style, key = field === 'next' ? 'Next' : field;
      const next = value === null ? undefined : field === 'next' ? value.self ? native.Get_Id() : value.id : value;
      if (native[key] === next || next === undefined && native[key] == null) continue;
      native[{ next: 'Set_Next', qFormat: 'SetQFormat', uiPriority: 'SetUiPriority' }[field]](next);
    }
    if (creation?.type === 'numbering' && !numberingEdit) {
      const numbering = document.CreateNumbering('numbered');
      if (!paragraph.SetNumPr(numbering) || !paragraph.ParaPr?.NumPr) throw Error('O editor recusou o vínculo nativo de numeração.');
      paragraph.ParaPr.NumPr.Lvl = 0;
      style.SetParaPr(paragraph);
      numbering.Num.GetAbstractNum().SetStyleLink(style.Style.Get_Id());
    }
    if (numberingEdit) {
      if (numberingEdit.remove) {
        if (oldBinding) writeBinding(oldBinding.number, oldBinding.level, undefined);
        const NativeNumPr = typeof AscWord !== 'undefined' ? AscWord.NumPr : window.parent.AscWord.NumPr;
        paragraph.ParaPr.NumPr = new NativeNumPr(0, 0);
        style.SetParaPr(paragraph);
      } else {
      const { value, levels } = numberingEdit;
      const numbering = numberingEdit.numbering || document.CreateNumbering(value.create);
      if (!numbering) throw Error('O editor não criou a lista.');
      if (value.nativeLevels) {
        const NativeLevel = typeof AscWord !== 'undefined' ? AscWord.CNumberingLvl : window.parent.AscWord.CNumberingLvl;
        // Preset JSON initializes new lists only. Imported lists use explicit
        // level deltas so codec omissions cannot erase unexposed properties.
        const fields = { numFmt: 'Format', lvlText: 'LvlText', lvlJc: 'Jc', start: 'Start', restart: 'Restart', suff: 'Suff', rPr: 'TextPr', pPr: 'ParaPr', isLgl: 'IsLgl' };
        for (let index = 0; index < 9; index += 1) {
          const current = numbering.Num.GetLvl(index), before = current.ToJson();
          const next = value.nativeLevels[index], parsed = NativeLevel.FromJson(next), copy = current.Copy();
          let changed = false;
          for (const [key, native] of Object.entries(fields)) if (JSON.stringify(before[key]) !== JSON.stringify(next[key])) { copy[native] = parsed[native]; changed = true; }
          const override = numbering.Num.LvlOverride?.[index];
          const overriddenLevel = override?.GetLvl();
          const priorStart = override?.GetStartOverride() ?? -1;
          const start = next.startOverride ?? priorStart;
          if (changed) {
            if (overriddenLevel) numbering.Num.SetLvlOverride(copy, index, start);
            else {
              numbering.Num.SetLvl(copy, index);
              if (start !== priorStart) numbering.Num.SetLvlOverride(undefined, index, start);
            }
          } else if (start !== priorStart) numbering.Num.SetLvlOverride(overriddenLevel?.Copy(), index, start);
        }
      }
      for (const edit of numberingEdit.preparedLevels || []) {
        const index = edit.index, override = numbering.Num.LvlOverride?.[index];
        const ownLevel = override?.GetLvl(), beforeStart = override?.GetStartOverride() ?? -1, nextStart = edit.startOverride ?? beforeStart;
        if (edit.changed) {
          if (ownLevel) numbering.Num.SetLvlOverride(edit.copy, index, nextStart);
          else { numbering.Num.SetLvl(edit.copy, index); if (nextStart !== beforeStart) numbering.Num.SetLvlOverride(undefined, index, nextStart); }
        } else if (nextStart !== beforeStart) numbering.Num.SetLvlOverride(ownLevel?.Copy(), index, nextStart);
      }
      for (let index = 0; index < value.levels.length; index += 1) {
        const next = value.levels[index];
        const previous = levels[index] || {};
        const level = numbering.GetLevel(index);
        const formatChanged = !previous.numFmt || next.listFormat !== previous.numFmt.val || next.listText !== previous.lvlText || next.alignment !== (previous.lvlJc || 'left');
        if (formatChanged && level.SetCustomType(next.listFormat, next.listText, next.alignment) !== true) throw Error('O editor recusou o formato.');
        if (next.listStart !== (previous.start ?? 1)) level.SetStart(next.listStart);
        if (next.separator !== (previous.suff === 'none' ? 'nothing' : previous.suff || 'tab')) level.SetSuff(next.separator === 'nothing' ? 'none' : next.separator);
        if (!levels.length || next.restart !== (previous.restart === 0 || index === 0 ? 'never' : 'parent')) level.SetRestart(next.restart !== 'never');
        if (!levels.length || next.listLeft !== (previous.pPr?.ind?.left || 0) / 20) level.GetParaPr().SetIndLeft(Math.round(next.listLeft * 20));
        if (!levels.length || next.listHanging !== -(previous.pPr?.ind?.firstLine || 0) / 20) level.GetParaPr().SetIndFirstLine(-Math.round(next.listHanging * 20));
        const raw = previous.rPr || {};
        const properties = [['markerFont', 'SetFontFamily', raw.rFonts?.ascii || 'inherit'], ['markerSize', 'SetFontSize', raw.sz ?? null], ['markerBold', 'SetBold', raw.b ?? null], ['markerItalic', 'SetItalic', raw.i ?? null], ['markerColor', 'SetColor', raw.color && [raw.color.r, raw.color.g, raw.color.b].every(Number.isFinite) ? '#' + [raw.color.r, raw.color.g, raw.color.b].map(part => part.toString(16).padStart(2, '0')).join('') : null]];
        for (const [key, method, prior] of properties) {
          const nextValue = next[key] === undefined ? prior : next[key];
          if (nextValue !== prior || formatChanged && nextValue != null && nextValue !== 'inherit') {
            const native = key === 'markerFont' && nextValue === 'inherit' ? null : key === 'markerColor' && nextValue != null ? color(nextValue) : ['markerBold', 'markerItalic'].includes(key) && nextValue == null ? undefined : nextValue;
            level.GetTextPr()[method](native);
          }
        }
      }
      if (value.attachToStyle === false) {
        if (!numberingEdit.bindingPlan?.styleChanges.has(styleId) && Object.keys(changes).some(key => ['lineValue', 'fill', 'tabs', 'tabChanges', 'borders', 'borderChanges', 'paragraphNative', 'paragraphShading'].includes(key) || setters[key]?.[0] === 'paragraph')) style.SetParaPr(paragraph);
      } else if (style.GetType() === 'numbering') {
        if (!paragraph.SetNumPr(numbering) || !paragraph.ParaPr?.NumPr) throw Error('O editor recusou o vínculo.');
        paragraph.ParaPr.NumPr.Lvl = value.level;
        style.SetParaPr(paragraph);
        numbering.Num.GetAbstractNum().SetStyleLink(style.Style.Get_Id());
      } else {
        // LinkWithStyle clears the old owner's NumPr and drops start overrides.
        // Commit the two reciprocal fields directly through native history,
        // preserving unrelated owners and each level's actual override scope.
        if (oldBinding && (oldBinding.number.GetId() !== numbering.Num.GetId() || oldBinding.level !== value.level)) writeBinding(oldBinding.number, oldBinding.level, undefined);
        writeBinding(numbering.Num, value.level, style.Style?.Get_Id() ?? styleId);
        if (!paragraph.SetNumPr(numbering) || !paragraph.ParaPr?.NumPr) throw Error('O editor recusou o vínculo.');
        paragraph.ParaPr.NumPr.Lvl = value.level;
        style.SetParaPr(paragraph);
      }
      const bindingPlan = numberingEdit.bindingPlan;
      if (bindingPlan) {
        for (const edit of bindingPlan.removals) {
          if (edit.number === numbering.Num && bindingPlan.desired.has(edit.index)) continue;
          if (levelOwner(edit.number.GetLvl(edit.index)) === edit.owner) writeBinding(edit.number, edit.index, undefined);
        }
        for (const entry of bindingPlan.entries) writeBinding(numbering.Num, entry.index, entry.styleId ?? undefined);
        for (const [id, edit] of bindingPlan.styleChanges) {
          const properties = !creation && id === styleId ? paragraph : edit.paragraph;
          if (!properties.SetNumPr(edit.index === null ? null : numbering)) throw Error('O editor recusou o vínculo do estilo do nível.');
          if (edit.index !== null) properties.ParaPr.NumPr.Lvl = edit.index;
          edit.style.SetParaPr(properties);
        }
      }
      }

    }
    // ApiTable.SetStyle reuses the current ID without clearing direct formatting.
    // Its native history item invalidates table/row/cell caches on Apply and
    // Undo/Redo; changing conditional style fields alone only refreshes paragraphs.
    for (const entry of tableRefresh) {
      // Release only the instance properties that mask the page-width preset.
      // Native setters record these changes in the caller's existing undo action.
      if (entry.inheritWidth) entry.table.Table.Set_TableW(undefined);
      if (entry.inheritLayout) entry.table.Table.SetTableLayout(undefined);
      entry.table.SetStyle(entry.style);
    }
    return creation ? { created: true, saved: true, name: creation.name.trim(), id: JSON.parse(style.ToJSON()).styleId, type: creation.type } : { saved: true, name: renamed || commandScope.styleName };
  } catch (error) { return { error: 'Não foi possível atualizar o estilo: ' + error.message }; }
}

// The alias serializes the same self-contained command, with one validation path.
var createStyle = writeStyle;

// The installed Builder exposes its wrapper but no public lookup by ID.
function numberingById(document, id) {
  const number = document.Document?.GetNumbering?.().GetNum(id);
  if (!number) return null;
  const Builder = typeof AscBuilder !== 'undefined' ? AscBuilder : window.parent.AscBuilder;
  return new Builder.ApiNumbering(number);
}

function readNumbering(api, scope) {
  try {
    const document = (api || Api).GetDocument();
    const options = scope || Asc.scope;
    if (options.id) {
      const numbering = numberingById(document, options.id);
      return JSON.stringify({ lists: numbering ? [{ id: options.id, definition: numbering.ToJSON() }] : [] });
    }
    const style = options.newStyle ? undefined : document.GetStyle(options.styleName);
    if (!style && !options.newStyle) return { error: 'O estilo não está mais disponível.' };
    const paragraph = style?.GetParaPr();
    const own = paragraph?.ParaPr?.NumPr;
    let current = paragraph?.GetNumPr(), inheritedFrom;
    // The Builder getter on a style only reads direct properties.
    // Ask the pinned native style manager for the effective numbering.
    if (!current && own?.NumId == null && (options.newStyle || style?.GetType() === 'paragraph')) {
      const changedBase = 'base' in options;
      const native = changedBase ? options.base && document.GetStyle(options.base)?.Style : style?.Style;
      const manager = document.Document?.GetStyles?.();
      const reference = native && manager?.Get_Pr(native.Get_Id(), native.Get_Type())?.ParaPr?.NumPr;
      if (reference?.IsValid()) {
        const index = (changedBase ? own?.Lvl ?? reference.Lvl : reference.Lvl) ?? 0;
        const numbering = numberingById(document, reference.NumId);
        const level = numbering?.Num.GetLvl(index);
        const owner = level?.GetPStyle();
        const visited = new Set([style?.Style?.Get_Id()]);
        let source;
        for (let id = changedBase ? native.Get_Id() : native.GetBasedOn(); id && !visited.has(id);) {
          const base = manager.Get(id);
          if (!base) break;
          visited.add(id);
          if (!source && base.ParaPr.NumPr?.NumId === reference.NumId) source = base;
          id = base.GetBasedOn();
        }
        // Paragraph compilation accepts an unbound level or an owner in this chain.
        if (level && source && (!owner || visited.has(owner))) {
          current = numbering.GetLevel(index);
          inheritedFrom = source.GetName();
        }
      }
    }
    const styles = document.GetAllStyles().filter(item => item.GetType() === 'paragraph');
    const definitions = new Map();
    const listDefinition = level => {
      const numbering = level.GetNumbering();
      // GetNumbering creates a new Builder wrapper around the same SDK list.
      const key = numbering.Num || numbering;
      if (!definitions.has(key)) {
        const definition = numbering.ToJSON();
        const data = JSON.parse(definition);
        definitions.set(key, { definition, data, id: Object.keys(data.num)[0] });
      }
      return definitions.get(key);
    };
    const bindings = styles.map(item => { const level = item.GetParaPr().GetNumPr(); return level ? { id: listDefinition(level).id, level: level.GetLevelIndex(), name: item.GetName() } : null; }).filter(Boolean);
    const candidates = [...styles, ...document.GetAllStyles().filter(item => item.GetType() === 'numbering')].map(item => item.GetParaPr().GetNumPr());
    if (current) candidates.push(current);
    for (const paragraph of document.GetAllParagraphs()) candidates.push(paragraph.GetNumbering());
    const lists = [], seen = new Set();
    for (const candidate of candidates) {
      if (!candidate) continue;
      const { definition, data, id } = listDefinition(candidate);
      if (seen.has(id)) continue;
      seen.add(id);
      const number = data.num[id];
      const levels = data.abstractNum[number.abstractNumId].lvl;
      const editable = !number.lvlOverride?.length && levels.length === 9 && levels.every(level => (level.restart == null || [-1, 0].includes(level.restart)) && typeof level.lvlText === 'string' && ['none', 'decimalZero', 'decimal', 'lowerLetter', 'upperLetter', 'lowerRoman', 'upperRoman', 'bullet'].includes(level.numFmt.val));
      lists.push({ id, name: (bindings.filter(binding => binding.id === id).map(binding => binding.name).join(', ') || 'Lista ' + (lists.length + 1)), bindings: bindings.filter(binding => binding.id === id), editable, definition, levels: levels.map((level, index) => ({
        markerSize: level.rPr?.sz ?? null, markerBold: level.rPr?.b ?? null, markerItalic: level.rPr?.i ?? null, markerColor: level.rPr?.color && [level.rPr.color.r, level.rPr.color.g, level.rPr.color.b].every(Number.isFinite) ? '#' + [level.rPr.color.r, level.rPr.color.g, level.rPr.color.b].map(part => part.toString(16).padStart(2, '0')).join('') : null,
        listFormat: level.numFmt.val, listText: level.lvlText, listStart: level.start ?? 1,
        formatEditable: Object.keys(level.rPr || {}).every(key => ['type', 'bFromDocument', 'rFonts', 'sz', 'b', 'i', 'color'].includes(key)) && (!level.rPr?.rFonts || Object.keys(level.rPr.rFonts).every(key => ['ascii', 'hAnsi', 'eastAsia', 'cs'].includes(key)) && ['ascii', 'hAnsi', 'eastAsia', 'cs'].every(key => typeof level.rPr.rFonts[key] === 'string' && level.rPr.rFonts[key] === level.rPr.rFonts.ascii)) && (!level.rPr?.color || level.rPr.color.auto === false && [level.rPr.color.r, level.rPr.color.g, level.rPr.color.b].every(Number.isFinite)),
        listLeft: (level.pPr?.ind?.left || 0) / 20, listHanging: -(level.pPr?.ind?.firstLine || 0) / 20,
        restart: level.restart === 0 || index === 0 ? 'never' : 'parent', separator: level.suff === 'none' ? 'nothing' : level.suff || 'tab', alignment: level.lvlJc || 'left', markerFont: level.rPr?.rFonts?.ascii || 'inherit'
      })) });
    }
    return JSON.stringify({ lists, current: current ? {
      id: listDefinition(current).id, level: Number.isInteger(current.GetLevelIndex()) ? current.GetLevelIndex() : 0,
      ...(inheritedFrom ? { inheritedFrom } : {}),
    } : null });
  } catch (error) { return { error: 'Não foi possível ler as listas: ' + error.message }; }
}

// Read-only, same-origin DTO for one owner. Never enters a BuilderScript action.
function readNumberingLevel(api, scope) {
  try {
    const builder = api || Api, options = scope || Asc.scope, document = builder.GetDocument();
    if (!Number.isInteger(options.index) || options.index < 0 || options.index > 8) return { error: 'Nível inválido.' };
    const NativeLevel = typeof AscWord !== 'undefined' ? AscWord.CNumberingLvl : window.parent.AscWord.CNumberingLvl;
    const number = options.id === '__new__' ? null : document.Document?.GetNumbering?.().GetNum(options.id);
    if (!number && !(options.id === '__new__' && options.nativeLevels?.length === 9)) return { error: 'A lista não está mais disponível.' };
    const level = number ? number.GetLvl(options.index) : NativeLevel.FromJson(options.nativeLevels[options.index]);
    const reader = nativePropertyReader(builder), definition = level.ToJson();
    const styles = document.GetAllStyles().filter(style => style.GetType() === 'paragraph');
    const identity = style => style.Style?.Get_Id() ?? JSON.parse(style.ToJSON()).styleId;
    const contextOwner = 'contextStyleId' in options ? options.contextStyleId : level.PStyle;
    const contextStyle = styles.find(style => identity(style) === contextOwner) || styles.find(style => style.GetName() === options.styleName);
    const inheritedText = typeof contextStyle?.GetEffectiveTextPr === 'function' ? contextStyle.GetEffectiveTextPr().TextPr : document.GetDefaultTextPr().TextPr;
    const inheritedPara = document.GetDefaultParaPr().ParaPr;
    const source = contextStyle ? { kind: contextOwner ? 'linked' : 'paragraph', name: contextStyle.GetName() } : { kind: 'document' };
    const snapshot = (own, inherited, read, fields, origin) => {
      const effective = inherited.Copy(); effective.Merge(own);
      const direct = read(own), inheritedSources = Object.fromEntries(fields.map(key => [key, origin]));
      return { own: direct, inherited: read(inherited, true), defaults: read(inherited, true), values: read(effective, true), inheritedSources,
        sources: { ...inheritedSources, ...Object.fromEntries(Object.keys(direct).map(key => [key, { kind: 'self', owner: 'level' }])) } };
    };
    const text = snapshot(level.TextPr, inheritedText, reader.text, [...reader.textFields, ...reader.slots.map(slot => 'RFonts.' + slot)], source);
    text.themeFonts = reader.themeFonts;
    const featureInheritance = reader.featureOrigins([{ settings: inheritedText.FontFeatures, source }], source);
    text.inheritedFeatureSources = featureInheritance.sources;
    text.inheritedFeatureDefaultSource = featureInheritance.defaultSource;
    const paragraph = snapshot(level.ParaPr, inheritedPara, reader.paragraph, reader.paragraphFields, { kind: 'document' });
    const effectivePara = inheritedPara.Copy(); effectivePara.Merge(level.ParaPr);
    const tabOrigins = (effectivePara.Tabs?.Tabs || []).map(tab => ({ position: tab.Pos, source: level.ParaPr.Tabs?.Tabs.some(own => Math.abs(own.Pos - tab.Pos) < .001) ? { kind: 'self', owner: 'level' } : { kind: 'document' } }));
    const nativeAsc = typeof Asc !== 'undefined' && Asc.c_oAscTabType ? Asc : window.parent.Asc;
    const formats = [], seen = new Set(), sample = level.Copy();
    for (const [name, code] of Object.entries(nativeAsc.c_oAscNumberingFormat || {})) {
      sample.Format = code; const value = sample.ToJson().numFmt.val;
      if (value && !seen.has(value)) { seen.add(value); formats.push({ value, name }); }
    }
    return JSON.stringify({ index: options.index, format: definition.numFmt.val, text: definition.lvlText, alignment: definition.lvlJc || 'left',
      start: level.Start, restart: level.Restart, separator: { 0: 'nothing', 1: 'space', 2: 'tab' }[level.Suff], legal: Boolean(level.IsLgl),
      startOverride: number?.GetStartOverride(options.index) ?? -1, fullOverride: Boolean(number?.LvlOverride?.[options.index]?.GetLvl()), boundStyleId: level.PStyle,
      nativeText: text, nativeParagraph: paragraph, nativeTabs: { own: reader.tabs(level.ParaPr.Tabs), values: reader.tabs(effectivePara.Tabs, tabOrigins) || [], inherited: reader.tabs(inheritedPara.Tabs) || [], defaults: reader.tabs(inheritedPara.Tabs) || [], types: nativeAsc.c_oAscTabType, leaders: nativeAsc.c_oAscTabLeader },
      themeColors: reader.themeColors, formats, styles: styles.map(style => ({ id: identity(style), name: style.GetName(), reference: style.GetParaPr().ParaPr.NumPr })) });
  } catch (error) { return { error: 'Não foi possível ler o nível: ' + error.message }; }
}

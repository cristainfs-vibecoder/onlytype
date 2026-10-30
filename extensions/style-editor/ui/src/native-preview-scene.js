// Only edited owners are copied. Native Get_Pr, numbering and paragraph layout
// consume these transient objects; no catalog is reconstructed or registered.
export function createNativePreviewScene(host, prepared, options = {}) {
  if (!prepared?.prepared) throw Error('Propriedades nativas da prévia indisponíveis.');
  const word = host.AscWord, document = host.Asc.editor.getLogicDocument();
  const liveStyles = document.GetStyles(), liveNumbers = document.GetNumbering();
  const owner = Object.create(document), styles = Object.create(liveStyles), numbering = Object.create(liveNumbers);
  styles.Style = Object.create(liveStyles.Style); styles.LogicDocument = owner;
  numbering.Num = Object.create(liveNumbers.Num); numbering.AbstractNum = Object.create(liveNumbers.AbstractNum);
  numbering.AbstractNumByNsid = Object.create(liveNumbers.AbstractNumByNsid); numbering.LogicDocument = owner;
  owner.Styles = styles; owner.Numbering = numbering;
  const copiedAbstract = new Map();
  const copyAbstract = source => {
    if (!source) return null;
    if (!copiedAbstract.has(source)) copiedAbstract.set(source, Object.assign(Object.create(source), { Numbering: numbering, Lvl: source.Lvl.map(level => level.Copy()) }));
    return copiedAbstract.get(source);
  };
  const ensureAbstract = id => {
    if (Object.hasOwn(numbering.AbstractNum, id)) return;
    const source = liveNumbers.AbstractNum[id]; if (!source) return;
    numbering.AbstractNum[id] = copyAbstract(source);
    const nsid = source.GetNsid();
    if (nsid) numbering.AbstractNumByNsid[nsid] = copyAbstract(liveNumbers.AbstractNumByNsid[nsid] || source);
  };
  numbering.GetNum = id => {
    if (Object.hasOwn(numbering.Num, id)) return numbering.Num[id];
    const source = liveNumbers.GetNum(id); if (!source) return null;
    ensureAbstract(source.AbstractNumId);
    const copy = Object.assign(Object.create(source), { Numbering: numbering,
      LvlOverride: source.LvlOverride.map((entry, index) => entry ? new word.CLvlOverride(entry.GetLvl()?.Copy(), index, entry.GetStartOverride()) : entry) });
    numbering.Num[id] = copy; return copy;
  };
  const type = { paragraph: word.styletype_Paragraph, character: word.styletype_Character, table: word.styletype_Table, numbering: word.styletype_Numbering }[prepared.type];
  const template = prepared.nativeStyle || liveStyles.Style[liveStyles.Get_Default_Paragraph()];
  const root = Object.assign(Object.create(template), { Id: prepared.id, Type: type, Name: prepared.name,
    TextPr: prepared.text.Copy(), ParaPr: prepared.paragraph.Copy(), BasedOn: prepared.basedOn, NoIndentAfter: prepared.noIndentAfter, NoSpacingAfter: prepared.noSpacingAfter });
  if (prepared.creation) { root.Default = false; root.Link = undefined; root.Next = null; }
  for (const [field, value] of Object.entries(prepared.styleMeta || {})) {
    root[field === 'next' ? 'Next' : field] = value === null ? undefined : field === 'next' ? value.self ? prepared.id : value.id : value;
  }
  styles.Style[prepared.id] = root;
  if (prepared.table) for (const [field,value] of Object.entries({ ...prepared.table.roots, ...prepared.table.regions })) root[field] = value.Copy();
  const ensureStyle = id => {
    if (!Object.hasOwn(styles.Style, id) && liveStyles.Style[id]) styles.Style[id] = Object.assign(Object.create(liveStyles.Style[id]), { ParaPr: liveStyles.Style[id].ParaPr.Copy() });
    return styles.Style[id];
  };
  const preset = (value, index) => {
    if (value.nativeLevels) return word.CNumberingLvl.FromJson(value.nativeLevels[index]);
    const entry = value.levels?.[index];
    if (!entry) return word.CNumberingLvl.CreateDefault(index, value.create === 'bullet' ? host.Asc.c_oAscMultiLevelNumbering.Bullet : host.Asc.c_oAscMultiLevelNumbering.Numbered);
    const text = {};
    if (entry.markerFont !== 'inherit') text.rFonts = Object.fromEntries(['ascii', 'hAnsi', 'eastAsia', 'cs'].map(slot => [slot, entry.markerFont]));
    for (const [key, field] of [['markerSize', 'sz'], ['markerBold', 'b'], ['markerItalic', 'i']]) if (entry[key] != null) text[field] = entry[key];
    if (entry.markerColor) { const [r, g, b] = entry.markerColor.slice(1).match(/../g).map(value => parseInt(value, 16)); text.color = { r, g, b, auto: false }; }
    return word.CNumberingLvl.FromJson({ numFmt: { val: entry.listFormat }, lvlText: entry.listText, lvlJc: entry.alignment, start: entry.listStart,
      restart: entry.restart === 'never' ? 0 : -1, suff: entry.separator === 'nothing' ? 'none' : entry.separator,
      rPr: text, pPr: { ind: { left: entry.listLeft * 20, firstLine: -entry.listHanging * 20 } } });
  };
  const createNumber = value => {
    const abstract = Object.assign(Object.create(word.CAbstractNum.prototype), { Id: '__preview_abstract__', Numbering: numbering,
      Lvl: Array.from({ length: 9 }, (_, index) => preset(value, index)), MultiLvlType: host.Asc.c_oAbstractNumMultiLvlTypes.MultiLevel });
    const number = Object.assign(Object.create(word.CNum.prototype), { Id: '__preview_number__', Numbering: numbering, AbstractNumId: abstract.Id, LvlOverride: [] });
    numbering.AbstractNum[abstract.Id] = abstract; numbering.Num[number.Id] = number; return number;
  };
  const setBinding = (number, index, id) => { number.GetLvl(index).SetPStyle(id); };
  const clearOldBinding = () => {
    const old = prepared.oldBinding;
    if (old) { const number = numbering.GetNum(old.number.GetId()); if (number.GetLvl(old.level).GetPStyle() === prepared.id) setBinding(number, old.level, undefined); }
  };
  let number;
  const edit = prepared.numbering;
  if (edit?.remove) { root.ParaPr.NumPr = undefined; clearOldBinding(); }
  else if (edit) {
    const value = edit.value; number = value.create ? createNumber(value) : numbering.GetNum(value.id);
    for (const level of edit.preparedLevels || []) {
      let override = number.LvlOverride[level.index];
      if (level.changed) {
        if (override?.GetLvl()) override.NumberingLvl = level.copy.Copy();
        else number.GetAbstractNum().Lvl[level.index] = level.copy.Copy();
      }
      if (level.startOverride !== undefined) {
        if (override) override.StartOverride = level.startOverride;
        else if (level.startOverride >= 0) number.LvlOverride[level.index] = new word.CLvlOverride(undefined, level.index, level.startOverride);
      }
    }
    if (value.attachToStyle !== false) {
      clearOldBinding(); root.ParaPr.NumPr = new word.NumPr(number.GetId(), value.level);
      if (prepared.type === 'numbering') number.GetAbstractNum().StyleLink = prepared.id;
      else setBinding(number, value.level, prepared.id);
    }
    const plan = edit.bindingPlan;
    if (plan) {
      for (const entry of plan.removals) {
        if (entry.number.GetId() === number.GetId() && plan.desired.has(entry.index)) continue;
        const previous = numbering.GetNum(entry.number.GetId());
        if (previous.GetLvl(entry.index).GetPStyle() === entry.owner) setBinding(previous, entry.index, undefined);
      }
      for (const entry of plan.entries) setBinding(number, entry.index, entry.styleId ?? undefined);
      for (const [id, entry] of plan.styleChanges) {
        const style = ensureStyle(id);
        if (id !== prepared.id || prepared.creation) style.ParaPr = entry.paragraph.ParaPr.Copy();
        style.ParaPr.NumPr = entry.index === null ? undefined : new word.NumPr(number.GetId(), entry.index);
      }
    }
  } else if (prepared.creation && prepared.type === 'numbering') {
    number = createNumber({ create: 'numbered' }); root.ParaPr.NumPr = new word.NumPr(number.GetId(), 0); number.GetAbstractNum().StyleLink = prepared.id;
  }
  const scene = { owner, styles, numbering, styleId: prepared.id, selectedLevel: options.selectedLevel,
    ...(prepared.type === 'table' ? { tableStyleId: prepared.id } : {}) };
  if (prepared.type === 'paragraph') {
    const next = styles.Get_Next?.(prepared.id) ?? root.Next;
    scene.nextStyleId = styles.Style[next]?.Type === word.styletype_Paragraph ? next : prepared.id;
  }
  const contextId = options.contextStyleId || liveStyles.Get_Default_Paragraph();
  if (options.active === 'numbering') {
    scene.independentRows = true;
    number ||= options.numberingId === '__new__' ? null : numbering.GetNum(options.numberingId || root.ParaPr.NumPr?.NumId);
    if (number) {
      const index = Math.max(0, Math.min(8, options.selectedLevel ?? 0));
      const level = number.GetLvl(index), linked = styles.Style[level.GetPStyle()];
      const baseId = linked?.Type === word.styletype_Paragraph ? level.GetPStyle() : prepared.type === 'paragraph' ? prepared.id : contextId;
      const temporary = (id, basedOn, family, size) => {
        const style = Object.assign(Object.create(template), { Id: id, Type: word.styletype_Paragraph, BasedOn: basedOn, TextPr: new word.CTextPr(), ParaPr: new word.CParaPr() });
        style.TextPr.FontSize = size; style.TextPr.RFonts.SetAll(family, -1); styles.Style[id] = style;
        return id;
      };
      const heading = temporary('__preview_number_heading__', liveStyles.Get_Default_Paragraph(), 'Inter', 9);
      const glyphStyleId = '__preview_marker_glyphs__';
      styles.Style[glyphStyleId] = Object.assign(Object.create(template), { Id:glyphStyleId, Type:word.styletype_Character, BasedOn:undefined, TextPr:level.TextPr.Copy(), ParaPr:new word.CParaPr() });
      scene.rowGroups = [['Source Serif 4', 10], ['Inter', 14]].map(([family, size], context) => {
        const styleId = temporary('__preview_number_context_' + context, baseId, family, size);
        return [{ styleId: heading, text: family + ' · ' + size + ' pt' }, ...['Primeiro item', 'Segundo item', 'Terceiro item'].map(text => ({
          text, styleId, level: index, numPr: { id: number.GetId(), level: index },
        })), { styleId, characterStyleId:glyphStyleId, text:'office · ação · ABC · 0123456789 · 1/2' }];
      });
      scene.rows = scene.rowGroups.flat();
    }
  } else if (prepared.type === 'character') {
    scene.rows = [10, 12].map(size => {
      const id = '__preview_context_' + size;
      const paragraph = Object.assign(Object.create(liveStyles.Style[liveStyles.Get_Default_Paragraph()]), { Id: id, Type: word.styletype_Paragraph, BasedOn: contextId, TextPr: new word.CTextPr(), ParaPr: new word.CParaPr() });
      paragraph.TextPr.FontSize = size; styles.Style[id] = paragraph;
      return { styleId: id, text: 'Parágrafo de ' + size + ' pt: mesmo destaque', runs: [{ text: 'Parágrafo de ' + size + ' pt: ' }, { text: 'mesmo destaque', characterStyleId: prepared.id }] };
    });
  } else if (options.active === 'tabs') {
    scene.rows = [
      { styleId: styles.Get_Default_Paragraph(), text: 'O texto também organiza o pensamento.' },
      { styleId: prepared.id, text: 'A\tB' },
      { styleId: styles.Get_Default_Paragraph(), text: 'O próximo parágrafo continua a leitura.' },
    ];
  }
  return scene;
}

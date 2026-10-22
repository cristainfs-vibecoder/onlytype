function readStyle(api, scope) {
  try {
    const document = (api || Api).GetDocument();
    const name = (scope || Asc.scope).styleName || document.GetCurrentParagraph().GetStyle().GetName();
    const style = document.GetStyle(name);
    if (!style || !['paragraph', 'run', 'character'].includes(style.GetType())) return { error: 'Escolha um estilo de texto.' };
    const definition = JSON.parse(style.ToJSON());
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
    values.color = hex(rawText.color);
    values.highlight = text.GetHighlight();
    values.fill = hex(rawPara.shd?.fill || rawPara.shd?.color);
    values.tabs = rawPara.tabs;
    values.borders = rawPara.pBdr;
    return values;
    };
    const ownValues = readValues(style.GetTextPr(), style.GetParaPr(), definition.rPr || {}, definition.pPr || {});
    const catalog = document.GetAllStyles().filter(item => ['paragraph', 'run', 'character'].includes(item.GetType())).map(item => {
      const data = JSON.parse(item.ToJSON());
      return { id: data.styleId, name: item.GetName(), type: item.GetType() === 'run' ? 'character' : item.GetType(), base: data.basedOn, linked: Boolean(data.link), text: data.rPr, paragraph: data.pPr };
    });
    const defaultText = document.GetDefaultTextPr();
    const defaultPara = document.GetDefaultParaPr();
    const values = readValues(defaultText, defaultPara, JSON.parse(defaultText.ToJSON()), JSON.parse(defaultPara.ToJSON()));
    const chain = [];
    const visited = new Set([definition.styleId]);
    let base = catalog.find(item => item.id === definition.basedOn);
    while (base) {
      if (visited.has(base.id)) throw Error('A herança do estilo contém um ciclo.');
      visited.add(base.id);
      const parent = document.GetStyle(base.name);
      chain.unshift(readValues(parent.GetTextPr(), parent.GetParaPr(), base.text || {}, base.paragraph || {}));
      base = catalog.find(item => item.id === base.base);
    }
    for (const inherited of [...chain, ownValues]) for (const [key, value] of Object.entries(inherited)) {
      if (value != null) values[key] = key === 'borders' ? { ...values.borders, ...value } : value;
    }
    for (const key of ['bold', 'italic', 'underline', 'strike', 'doubleStrike', 'caps', 'smallCaps', 'keepNext', 'keepLines', 'contextual', 'breakBefore']) values[key] ??= false;
    for (const key of ['tracking', 'position', 'left', 'right', 'firstLine', 'before', 'after']) values[key] ??= 0;
    values.vertAlign ??= 'baseline';
    values.highlight ??= 'none';
    values.lineRule ??= 'auto';
    values.lineValue ??= 240;
    values.tabs ??= [];
    values.borders ??= {};
    values.noIndentAfter = typeof style.GetNoIndentAfter === 'function' ? style.GetNoIndentAfter() : false;
    return JSON.stringify({ name, noIndentAfterSupported: typeof style.SetNoIndentAfter === 'function', canRename: typeof style.SetName === 'function', type: style.GetType() === 'run' ? 'character' : style.GetType(), id: definition.styleId, base: definition.basedOn, linked: Boolean(definition.link), definition: style.ToJSON(), values, catalog });
  } catch (error) { return { error: 'Não foi possível ler o estilo: ' + error.message }; }
}

function writeStyle(api, scope) {
  try {
    const document = (api || Api).GetDocument();
    const commandScope = scope || Asc.scope;
    const style = document.GetStyle(commandScope.styleName);
    if (!style || !['paragraph', 'run', 'character'].includes(style.GetType())) return { error: 'O estilo não está mais disponível.' };
    const definition = style.ToJSON ? style.ToJSON() : '{}';
    const changes = commandScope.styleChanges;
    if (commandScope.styleDefinition && commandScope.styleDefinition !== definition) return { error: 'O estilo mudou. Reabra a janela antes de aplicar.' };
    let baseStyle;
    let numberingEdit;
    let renamed;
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
    for (const key of Object.keys(changes)) {
      const value = changes[key];
      if (key === 'noIndentAfter') {
        if (style.GetType() !== 'paragraph' || typeof value !== 'boolean' || typeof style.SetNoIndentAfter !== 'function') return { error: 'Regra de recuo indisponível para este estilo.' };
        continue;
      }
      if (key === 'name') {
        if (typeof style.SetName !== 'function' || typeof value !== 'string' || !value.trim() || value.trim().length > 128) return { error: 'Nome do estilo inválido.' };
        const normalized = value.trim().normalize('NFC').toLocaleLowerCase('pt-BR');
        const id = JSON.parse(definition).styleId;
        if (document.GetAllStyles().some(item => JSON.parse(item.ToJSON()).styleId !== id && item.GetName().normalize('NFC').toLocaleLowerCase('pt-BR') === normalized)) return { error: 'Já existe outro estilo com esse nome.' };
        if (value.trim() !== commandScope.styleName) renamed = value.trim();
        continue;
      }
      if (key === 'numbering') {
        if (style.GetType() !== 'paragraph' || !value) return { error: 'Lista inválida.' };
        if (value.remove === true) { numberingEdit = { remove: true }; continue; }
        if (typeof value.id !== 'string' || !Number.isInteger(value.level) || value.level < 0 || value.level > 8 || !Array.isArray(value.levels) || ![0, 9].includes(value.levels.length)) return { error: 'Lista inválida.' };
        if (value.create && (!['numbered', 'bullet'].includes(value.create) || value.levels.length !== 9)) return { error: 'Tipo de lista inválido.' };
        for (const [index, next] of value.levels.entries()) {
          if (!['decimal', 'decimalZero', 'lowerLetter', 'upperLetter', 'lowerRoman', 'upperRoman', 'bullet', 'none'].includes(next.listFormat) || !Number.isInteger(next.listStart) || next.listStart < 1 || next.listStart > 9999 || typeof next.listText !== 'string' || next.listText.length > 128 || Array.from(next.listText.matchAll(/%([1-9])/g)).some(match => Number(match[1]) > index + 1) || !Number.isFinite(next.listLeft) || Math.abs(next.listLeft) > 1584 || !Number.isFinite(next.listHanging) || Math.abs(next.listHanging) > 1584 || !['parent', 'never'].includes(next.restart) || !['tab', 'space', 'nothing'].includes(next.separator) || !['left', 'center', 'right'].includes(next.alignment) || typeof next.markerFont !== 'string' || !next.markerFont.trim() || next.markerFont.length > 128 || next.markerSize != null && (!Number.isFinite(next.markerSize) || next.markerSize < 1 || next.markerSize > 3276) || ['markerBold', 'markerItalic'].some(key => next[key] != null && typeof next[key] !== 'boolean') || next.markerColor != null && !/^#[a-f0-9]{6}$/i.test(next.markerColor)) return { error: 'Propriedade de lista inválida.' };
        }
        if (value.create) { numberingEdit = { value, levels: [] }; continue; }
        const candidates = document.GetAllStyles().filter(item => item.GetType() === 'paragraph').map(item => item.GetParaPr().GetNumPr());
        for (const item of document.GetAllParagraphs()) candidates.push(item.GetNumbering());
        let found;
        for (const candidate of candidates) {
          if (!candidate) continue;
          const numbering = candidate.GetNumbering();
          const data = JSON.parse(numbering.ToJSON());
          if (Object.keys(data.num)[0] === value.id) { found = { numbering, data }; break; }
        }
        if (!found || found.numbering.ToJSON() !== value.baseline) return { error: 'A lista mudou. Reabra a janela.' };
        const number = Object.values(found.data.num)[0];
        const definition = found.data.abstractNum[number.abstractNumId];
        if (value.levels.length && (number.lvlOverride?.length || definition.lvl.length !== 9 || definition.lvl.some(level => level.restart != null && ![-1, 0].includes(level.restart)))) return { error: 'Esta lista especial foi preservada. O vínculo pode ser alterado sem editar seus níveis.' };
        const target = definition.lvl[value.level];
        if (!target) return { error: 'Nível indisponível.' };
        let restoreBinding;
        if (target.pStyle && target.pStyle !== JSON.parse(style.ToJSON()).styleId) {
          const owner = document.GetAllStyles().find(item => JSON.parse(item.ToJSON()).styleId === target.pStyle);
          const currentOwnerLevel = owner?.GetParaPr().GetNumPr();
          if (currentOwnerLevel) {
            const currentId = Object.keys(JSON.parse(currentOwnerLevel.GetNumbering().ToJSON()).num)[0];
            if (currentId === value.id && currentOwnerLevel.GetLevelIndex() === value.level) return { error: 'Esse nível já está vinculado a outro estilo.' };
            // LinkWithStyle clears the old pStyle owner's NumPr, even when that
            // reference is obsolete. Retain its current native binding in this action.
            restoreBinding = { owner, level: currentOwnerLevel };
          }
        }
        for (let index = 0; index < value.levels.length; index += 1) {
          const next = value.levels[index], previous = definition.lvl[index];
          // SetCustomType resets marker typography. Restore only representable properties;
          // complex font slots/theme/advanced typography retain the original format.
          const raw = previous.rPr || {};
          const simple = Object.keys(raw).every(key => ['type', 'bFromDocument', 'rFonts', 'sz', 'b', 'i', 'color'].includes(key)) && (!raw.rFonts || Object.keys(raw.rFonts).every(key => ['ascii', 'hAnsi', 'eastAsia', 'cs'].includes(key)) && ['ascii', 'hAnsi', 'eastAsia', 'cs'].every(key => typeof raw.rFonts[key] === 'string' && raw.rFonts[key] === raw.rFonts.ascii)) && (!raw.color || raw.color.auto === false && [raw.color.r, raw.color.g, raw.color.b].every(Number.isFinite));
          if ((next.listFormat !== previous.numFmt.val || next.listText !== previous.lvlText || next.alignment !== (previous.lvlJc || 'left')) && !simple) return { error: 'O formato deste nível preserva tipografia própria e não pode ser substituído.' };
        }
        numberingEdit = { ...found, value, levels: definition.lvl, restoreBinding };
        continue;
      }
      if (key === 'base') {
        baseStyle = document.GetStyle(value);
        if (!baseStyle || baseStyle.GetType() !== style.GetType() || baseStyle.GetName() === style.GetName()) return { error: 'Estilo base inválido.' };
        const definitions = document.GetAllStyles().map(item => JSON.parse(item.ToJSON()));
        const visited = new Set([JSON.parse(definition).styleId]);
        let current = JSON.parse(baseStyle.ToJSON());
        while (current) {
          if (visited.has(current.styleId)) return { error: 'A herança formaria um ciclo.' };
          visited.add(current.styleId);
          current = definitions.find(item => item.styleId === current.basedOn);
        }
        continue;
      }
      if (key === 'lineRule' || key === 'lineValue') continue;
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
      if (!rule || rule[2] === 'number' && (!Number.isFinite(value) || value < rule[3] || value > rule[4]) || rule[2] === 'boolean' && typeof value !== 'boolean' || rule[2] === 'string' && (typeof value !== 'string' || !value.trim() || value.length > 128) || rule[2] === 'alignment' && !['left', 'right', 'center', 'both'].includes(value)) return { error: 'Propriedade de estilo inválida: ' + key };
      if (rule[2] === 'vertical' && !['baseline', 'superscript', 'subscript'].includes(value) || rule[2] === 'language' && !['pt-BR', 'pt-PT', 'en-US', 'en-GB', 'es-ES', 'fr-FR', 'de-DE', 'ja-JP', 'zh-CN', 'ar-SA', 'he-IL'].includes(value) || rule[2] === 'highlight' && !['none', 'yellow', 'green', 'cyan', 'magenta', 'red', 'blue', 'darkBlue', 'darkCyan', 'darkGreen', 'darkMagenta', 'darkRed', 'darkYellow', 'darkGray', 'lightGray', 'white', 'black'].includes(value)) return { error: 'Propriedade de estilo inválida: ' + key };
      if (['run', 'character'].includes(style.GetType()) && rule[0] === 'paragraph') return { error: 'Este é um estilo de caractere.' };
    }
    if ('lineValue' in changes || 'lineRule' in changes) {
      if (!['auto', 'exact', 'atLeast'].includes(changes.lineRule) || !Number.isFinite(changes.lineValue) || changes.lineValue <= 0 || changes.lineValue > 31680) return { error: 'Entrelinha inválida.' };
    }
    if (['run', 'character'].includes(style.GetType()) && Object.keys(changes).some(key => ['lineValue', 'lineRule', 'fill', 'tabs', 'borders'].includes(key))) return { error: 'Este é um estilo de caractere.' };
    if (api) return { validated: true }; // UI preflight: validation only, no native action.
    if (Object.keys(changes).length === 1 && 'noIndentAfter' in changes) {
      if (style.SetNoIndentAfter(changes.noIndentAfter) !== true) return { error: 'O editor recusou a regra de recuo.' };
      return { saved: true, name: commandScope.styleName };
    }
    const text = style.GetTextPr();
    const paragraph = style.GetParaPr();
    if (renamed && style.SetName(renamed) !== true) return { error: 'O editor recusou a renomeação do estilo.' };
    if ('noIndentAfter' in changes && style.SetNoIndentAfter(changes.noIndentAfter) !== true) return { error: 'O editor recusou a regra de recuo.' };
    const color = value => Api.Color(...value.slice(1).match(/.{2}/g).map(part => parseInt(part, 16)));
    for (const key of Object.keys(changes)) {
      const rule = setters[key];
      if (rule) (rule[0] === 'text' ? text : paragraph)[rule[1]](changes[key]);
    }
    if ('lineValue' in changes) paragraph.SetSpacingLine(changes.lineValue, changes.lineRule);
    if ('color' in changes) text.SetColor(color(changes.color));
    if ('fill' in changes) paragraph.SetShd('clear', color(changes.fill));
    if ('tabs' in changes) paragraph.SetTabs(changes.tabs.map(tab => tab.pos), changes.tabs.map(tab => tab.val));
    if ('borders' in changes) for (const border of changes.borders) paragraph['Set' + border.side[0].toUpperCase() + border.side.slice(1) + 'Border'](border.type, border.size, border.space, color(border.color));
    if (Object.keys(changes).some(key => key === 'color' || setters[key]?.[0] === 'text')) style.SetTextPr(text);
    if (Object.keys(changes).some(key => ['lineValue', 'fill', 'tabs', 'borders'].includes(key) || setters[key]?.[0] === 'paragraph')) style.SetParaPr(paragraph);
    if (baseStyle) style.SetBasedOn(baseStyle);
    if (numberingEdit) {
      if (numberingEdit.remove) {
        if (!paragraph.SetNumPr(null)) throw Error('O editor recusou a retirada do vínculo.');
      } else {
      const { value, levels } = numberingEdit;
      const numbering = numberingEdit.numbering || document.CreateNumbering(value.create);
      if (!numbering) throw Error('O editor não criou a lista.');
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
      if (numbering.GetLevel(value.level).LinkWithStyle(style) !== true) throw Error('O editor recusou o vínculo.');
      if (numberingEdit.restoreBinding && numberingEdit.restoreBinding.level.LinkWithStyle(numberingEdit.restoreBinding.owner) !== true) throw Error('O editor recusou a preservação do vínculo anterior.');
      }

    }
    return { saved: true, name: renamed || commandScope.styleName };
  } catch (error) { return { error: 'Não foi possível atualizar o estilo: ' + error.message }; }
}

function readNumbering(api, scope) {
  try {
    const document = (api || Api).GetDocument();
    const style = document.GetStyle((scope || Asc.scope).styleName);
    const current = style.GetParaPr().GetNumPr();
    const styles = document.GetAllStyles().filter(item => item.GetType() === 'paragraph');
    const bindings = styles.map(item => { const level = item.GetParaPr().GetNumPr(); return level ? { id: Object.keys(JSON.parse(level.GetNumbering().ToJSON()).num)[0], level: level.GetLevelIndex(), name: item.GetName() } : null; }).filter(Boolean);
    const candidates = styles.map(item => item.GetParaPr().GetNumPr());
    for (const paragraph of document.GetAllParagraphs()) candidates.push(paragraph.GetNumbering());
    const lists = [];
    for (const candidate of candidates) {
      if (!candidate) continue;
      const numbering = candidate.GetNumbering();
      const definition = numbering.ToJSON();
      const data = JSON.parse(definition);
      const id = Object.keys(data.num)[0];
      if (lists.some(list => list.id === id)) continue;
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
    return JSON.stringify({ lists, current: current ? { id: Object.keys(JSON.parse(current.GetNumbering().ToJSON()).num)[0], level: current.GetLevelIndex() } : null });
  } catch (error) { return { error: 'Não foi possível ler as listas: ' + error.message }; }
}

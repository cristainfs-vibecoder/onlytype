// Same-origin adapter for the installed 10.0.0-169 dialog and native level codec.
// The dialog sees independent properties; only the style command commits a draft.
export function nativeNumberingLevels(host, kind = 'numbered') {
  const types = host.Asc.c_oAscMultiLevelNumbering;
  const type = kind === 'bullet' ? types.Bullet : kind === 'hierarchy' ? types.MultiLevel_1_11_111 : types.Numbered;
  return Array.from({ length: 9 }, (_, index) => host.AscWord.CNumberingLvl.CreateDefault(index, type).ToJson());
}

export function editNativeNumbering(host, { id, level = 0, nativeLevels }) {
  const api = host.Asc?.editor;
  const Level = host.AscWord?.CNumberingLvl;
  const Dialog = host.DE?.Views?.ListSettingsDialog;
  if (!api?.asc_GetNumberingPr || !Level?.FromJson || !Dialog) throw Error('Configuração nativa de numeração indisponível nesta versão.');
  const source = id === '__new__' ? null : api.asc_GetNumberingPr(id);
  if (!nativeLevels && !source) throw Error('A lista não está mais disponível. Reabra o estilo.');
  const nativeNum = source && api.WordControl?.m_oLogicDocument?.GetNumbering().GetNum(id);
  const starts = [], overrides = [];
  const serialize = properties => Array.from({ length: 9 }, (_, index) => {
    const value = new Level();
    value.FillFromAscNumberingLvl(properties.get_Lvl(index));
    const json = value.ToJson();
    if (overrides[index] >= 0) {
      json.start = starts[index];
      json.startOverride = properties.get_Lvl(index).get_Start();
    }
    return json;
  });
  const props = new host.Asc.CAscNumbering();
  for (let index = 0; index < 9; index += 1) {
    const value = nativeLevels ? Level.FromJson(nativeLevels[index]) : new Level();
    if (!nativeLevels) value.FillFromAscNumberingLvl(source.get_Lvl(index));
    starts[index] = value.ToJson().start;
    overrides[index] = nativeLevels?.[index]?.startOverride ?? nativeNum?.GetStartOverride(index) ?? -1;
    value.FillToAscNumberingLvl(props.get_Lvl(index));
    if (overrides[index] >= 0) props.get_Lvl(index).put_Start(overrides[index]);
    // The preset JSON codec omits PStyle; the preview still needs the live link.
    if (source) props.get_Lvl(index).put_PStyle(source.get_Lvl(index).get_PStyle());
  }
  const toolbar = host.DE.getController('Toolbar');
  let fontStore = toolbar.fontstore;
  if (!fontStore) {
    fontStore = new host.Common.Collections.Fonts();
    fontStore.add(toolbar.toolbar.cmbFontName.store.toJSON().filter(font => !font.cloneid).map(font => ({ ...font })));
  }
  return new Promise(resolve => {
    const dialog = new Dialog({ api, props, level, type: 2, fontStore, interfaceLang: toolbar.mode?.lang || 'pt',
      handler: result => resolve(result === 'ok' ? serialize(props) : null) });
    dialog.on('close', () => resolve(null));
    dialog.show();
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';

// The UI is external; its callback edits its supplied clone just as the native dialog does.
async function bridge() {
  try { return await import('../extensions/style-editor/ui/src/native-numbering.js'); }
  catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; return {}; }
}
test('native dialog cancellation never changes the source or returns a draft', async () => {
  const { editNativeNumbering } = await bridge();
  assert.equal(typeof editNativeNumbering, 'function', 'native dialog adapter is missing');
  const f = fixture();
  const pending = editNativeNumbering(f.host, { id: 'list', level: 2 });
  f.dialog.options.props.levels[2].data.lvlText = 'Changed %3';
  f.dialog.options.handler('cancel');
  assert.equal(await pending, null);
  assert.equal(f.source.levels[2].data.lvlText, '%3.');
  assert.equal(f.documentWrites, 0);
});
test('native dialog returns all levels with typography and tab stops without applying to selection', async () => {
  const { editNativeNumbering } = await bridge();
  assert.equal(typeof editNativeNumbering, 'function');
  const f = fixture();
  const pending = editNativeNumbering(f.host, { id: 'list', level: 2 });
  const edited = f.dialog.options.props.levels[2].data;
  edited.lvlText = '%1.%2.%3)';
  edited.pPr.tabs[0].pos = 1080;
  f.dialog.options.handler('ok');
  const result = await pending;
  assert.equal(result.length, 9);
  assert.equal(result[2].lvlText, '%1.%2.%3)');
  assert.equal(result[2].pPr.tabs[0].pos, 1080);
  assert.deepEqual(result[2].rPr, { fontFeatures: 'ss02=1', b: false, szCs: 34 });
  assert.equal(f.source.levels[2].data.pPr.tabs[0].pos, 720);
  assert.equal(f.documentWrites, 0);
});
test('the native preview retains the style link when reopening a prepared draft', async () => {
  const { editNativeNumbering } = await bridge();
  const f = fixture();
  const pending = editNativeNumbering(f.host, { id: 'list', nativeLevels: f.source.levels.map(level => level.data) });
  assert.equal(f.dialog.options.props.get_Lvl(0).get_PStyle(), 'linked-style');
  f.dialog.options.handler('cancel');
  await pending;
});
test('an imported start override is shown and edited without changing the shared level start', async () => {
  const { editNativeNumbering } = await bridge();
  const f = fixture();
  f.host.Asc.editor.WordControl = { m_oLogicDocument: { GetNumbering: () => ({ GetNum: () => ({ GetStartOverride: i => i === 2 ? 7 : -1 }) }) } };
  const pending = editNativeNumbering(f.host, { id: 'list' });
  assert.equal(f.dialog.options.props.get_Lvl(2).get_Start(), 7);
  f.dialog.options.props.get_Lvl(2).put_Start(9);
  f.dialog.options.handler('ok');
  const draft = await pending;
  assert.equal(draft[2].startOverride, 9);
  assert.equal(draft[2].start, undefined);
});
function fixture() {
  let dialog, documentWrites = 0;
  class NativeLevel {
    constructor() { this.data = {}; }
    static FromJson(data) { const value = new NativeLevel(); value.data = structuredClone(data); return value; }
    ToJson() { return structuredClone(this.data); }
    FillToAscNumberingLvl(level) { level.data = structuredClone(this.data); level.PStyle = this.PStyle; }
    FillFromAscNumberingLvl(level) { this.data = structuredClone(level.data); this.PStyle = level.PStyle; }
  }
  class Props {
    constructor() { this.levels = Array.from({ length: 9 }, (_, i) => ({ PStyle: 'linked-style', get_Start() { return this.data.start ?? 1; }, put_Start(value) { this.data.start = value; }, get_PStyle() { return this.PStyle; }, put_PStyle(value) { this.PStyle = value; }, data: { lvlText: `%${i+1}.`, rPr: { fontFeatures: 'ss02=1', b: false, szCs: 34 }, pPr: { tabs: [{ val: 'num', pos: 720 }] } } })); }
    get_Lvl(i) { return this.levels[i]; }
  }
  const source = new Props();
  const host = { Asc: { CAscNumbering: Props, editor: { asc_GetNumberingPr: () => source, asc_ChangeNumberingLvl: () => { documentWrites++; } } }, AscWord: { CNumberingLvl: NativeLevel }, DE: { Views: { ListSettingsDialog: class { constructor(options) { this.options = options; dialog = this; } show() {} on() {} } }, getController: () => ({ fontstore: {}, mode: { lang: 'pt' } }) }, Common: {} };
  return { host, source, get dialog() { return dialog; }, get documentWrites() { return documentWrites; } };
}

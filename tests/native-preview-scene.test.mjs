import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativePreviewScene } from '../extensions/style-editor/ui/src/native-preview-scene.js';

function fixture(full = false) {
  const properties = value => ({ ...value, Copy() { return properties(structuredClone(Object.fromEntries(Object.entries(this).filter(([, value]) => typeof value !== 'function')))); } });
  class Level {
    constructor(index) { this.PStyle = index === 0 ? 'root' : undefined; this.TextPr = properties({ FontSizeCS: 17 }); this.ParaPr = properties({ Bidi: true }); this.Legacy = { preserved: true }; }
    Copy() { return Object.assign(Object.create(this), { TextPr: this.TextPr.Copy(), ParaPr: this.ParaPr.Copy() }); }
    GetPStyle() { return this.PStyle; } SetPStyle(id) { this.PStyle = id; }
    static CreateDefault(index) { return new Level(index); }
    static FromJson(value) { return new Level(value.index || 0); }
  }
  class Override { constructor(level, index, start = -1) { this.NumberingLvl = level; this.Lvl = index; this.StartOverride = start; } GetLvl() { return this.NumberingLvl; } GetStartOverride() { return this.StartOverride; } }
  class Abstract { GetId() { return this.Id; } GetNsid() { return this.nsid; } GetLvl(index) { return this.Lvl[index]; } }
  class Num { GetId() { return this.Id; } GetAbstractNum() { return this.Numbering.GetAbstractNum(this.AbstractNumId); } GetLvl(index) { return this.LvlOverride[index]?.GetLvl() || this.GetAbstractNum().GetLvl(index); } GetStartOverride(index) { return this.LvlOverride[index]?.GetStartOverride() ?? -1; } }
  const abstract = Object.assign(new Abstract(), { Id: 'abstract', nsid: 'shared', Lvl: Array.from({ length: 9 }, (_, index) => new Level(index)) });
  const numbers = { Num: {}, AbstractNum: { abstract }, AbstractNumByNsid: { shared: abstract }, GetNum(id) { return this.Num[id]; }, GetAbstractNum(id) { const value = this.AbstractNum[id]; return this.AbstractNumByNsid[value.GetNsid()] || value; } };
  const num = Object.assign(new Num(), { Id: 'list', Numbering: numbers, AbstractNumId: 'abstract', LvlOverride: [] }); numbers.Num.list = num;
  num.LvlOverride[2] = new Override(full ? abstract.Lvl[2].Copy() : undefined, 2, 7);
  const style = (id, type, para = {}) => ({ Id: id, Type: type, TextPr: properties({ FontSize: 12 }), ParaPr: properties(para), Get_Id() { return this.Id; } });
  const root = style('root', 1, { NumPr: { NumId: 'list', Lvl: 0 }, KeepNext: true }), normal = style('normal', 1);
  const styles = { Style: { root, normal }, Get_Default_Paragraph: () => 'normal', Get(id) { return this.Style[id]; }, Get_Pr(id) { return { ParaPr: this.Style[id].ParaPr.Copy() }; } };
  const document = { Styles: styles, Numbering: numbers, GetStyles() { return this.Styles; }, GetNumbering() { return this.Numbering; } };
  const host = { Asc: { editor: { getLogicDocument: () => document }, c_oAbstractNumMultiLvlTypes: { MultiLevel: 1 } }, AscWord: { CNum: Num, CAbstractNum: Abstract, CNumberingLvl: Level, CLvlOverride: Override, NumPr: class { constructor(id, level) { this.NumId = id; this.Lvl = level; } }, CParaPr: class { Copy() { return properties(this); } }, CTextPr: class { constructor() { this.RFonts = { SetAll(name) { this.Ascii = { Name: name }; } }; } }, styletype_Paragraph: 1, styletype_Character: 2, styletype_Table: 3, styletype_Numbering: 4 } };
  const level = num.GetLvl(2).Copy(); level.TextPr.FontSizeCS = 14;
  const prepared = { prepared: true, id: 'root', type: 'paragraph', nativeStyle: root, text: root.TextPr.Copy(), paragraph: root.ParaPr.Copy(), noIndentAfter: false,
    numbering: { value: { id: 'list', level: 0, levels: [], attachToStyle: false }, numbering: { Num: num }, preparedLevels: [{ index: 2, copy: level, changed: true }] } };
  return { host, prepared, num, root, styles, abstract };
}

test('marker font preview uses the linked style itself and the edited level without changing its text formatting', () => {
  const f = fixture();
  f.abstract.Lvl[2].SetPStyle('normal');
  f.styles.Style.normal.Name = 'Título real';
  f.styles.Style.normal.TextPr.FontSize = 23;
  const scene = createNativePreviewScene(f.host, f.prepared, { active: 'numbering', markerFont: true, numberingId: 'list', selectedLevel: 2 });
  assert.equal(scene.rows.length, 3);
  assert.ok(scene.rows.every(row => row.text === 'Título real' && row.styleId === 'normal' && row.numPr.level === 2));
  assert.equal(scene.styles.Style.normal.TextPr.FontSize, 23);
  assert.equal(scene.styles.Style.normal.TextPr, f.styles.Style.normal.TextPr);
  assert.equal(scene.numbering.GetNum('list').GetLvl(2).TextPr.FontSizeCS, 14);
  assert.equal(f.num.GetLvl(2).TextPr.FontSizeCS, 17);
});

test('a numbering scene uses three native samples of the edited level and preserves all nine levels', () => {
  const f = fixture(); const scene = createNativePreviewScene(f.host, f.prepared, { active: 'numbering', numberingId: 'list', contextStyleId: 'root', selectedLevel: 2 });
  const copy = scene.numbering.GetNum('list');
  assert.equal(scene.rowGroups.length, 1);
  const samples = scene.rows.filter(row => row.numPr);
  assert.equal(samples.length, 3);
  assert.ok(samples.every(row => row.numPr.level === 2));
  assert.ok(samples.every(row => row.styleId === 'root'));
  assert.equal(copy.GetAbstractNum().Lvl.length, 9); assert.equal(copy.GetLvl(2).TextPr.FontSizeCS, 14); assert.equal(copy.GetStartOverride(2), 7); assert.equal(copy.LvlOverride[2].GetLvl(), undefined);
  assert.equal(f.num.GetLvl(2).TextPr.FontSizeCS, 17); assert.equal(f.num.GetStartOverride(2), 7); assert.equal(f.styles.Style.root, f.root); assert.equal(scene.owner.GetStyles(), scene.styles);
});

test('resetting an instance start in the scene retains a full override and never changes the source', () => {
  const f = fixture(true); f.prepared.numbering.preparedLevels[0].startOverride = -1;
  const scene = createNativePreviewScene(f.host, f.prepared, { active: 'numbering', numberingId: 'list', contextStyleId: 'root' }); const copy = scene.numbering.GetNum('list');
  assert.equal(copy.GetStartOverride(2), -1); assert.ok(copy.LvlOverride[2].GetLvl()); assert.equal(copy.GetLvl(2).TextPr.FontSizeCS, 14);
  assert.equal(f.num.GetStartOverride(2), 7); assert.equal(f.num.GetLvl(2).TextPr.FontSizeCS, 17);
});

test('a binding scene combines the root paragraph draft with the two reciprocal fields on copies', () => {
  const f = fixture(); f.prepared.paragraph.KeepNext = false;
  f.prepared.numbering.bindingPlan = { desired: new Map([[2, 'root']]), entries: [{ index: 2, styleId: 'root' }], removals: [{ number: f.num, index: 0, owner: 'root' }], styleChanges: new Map([['root', { style: { Style: f.root }, index: 2, paragraph: { ParaPr: f.root.ParaPr.Copy() } }]]) };
  const scene = createNativePreviewScene(f.host, f.prepared, { active: 'numbering', numberingId: 'list', contextStyleId: 'root' }); const copy = scene.numbering.GetNum('list');
  assert.equal(copy.GetLvl(0).GetPStyle(), undefined); assert.equal(copy.GetLvl(2).GetPStyle(), 'root'); assert.equal(scene.styles.Style.root.ParaPr.KeepNext, false); assert.equal(scene.styles.Style.root.ParaPr.NumPr.Lvl, 2);
  assert.equal(f.num.GetLvl(0).GetPStyle(), 'root'); assert.equal(f.num.GetLvl(2).GetPStyle(), undefined); assert.equal(f.root.ParaPr.KeepNext, true); assert.equal(f.root.ParaPr.NumPr.Lvl, 0);
});

test('font paragraph borders and language share two native paragraphs and the same cumulative style', () => {
  for (const active of ['font','paragraph','borders','language']) {
    const f=fixture(); f.prepared.numbering=undefined;
    const scene=createNativePreviewScene(f.host,f.prepared,{active,contextStyleId:'normal'});
    assert.equal(scene.rows.length,2);
    assert.match(scene.rows[0].text,/^Lorem ipsum dolor sit amet/);
    assert.ok(scene.rows.every(row=>row.styleId==='root'));
    assert.equal(scene.styles.Style.root.TextPr.FontSize,12);
  }
});

test('character previews apply the character style to the shared paragraphs without resizing the context style', () => {
  const f = fixture(); f.prepared.id = 'emphasis'; f.prepared.type = 'character'; f.prepared.nativeStyle = undefined; f.prepared.creation = true; f.prepared.numbering = undefined;
  const scene = createNativePreviewScene(f.host, f.prepared, { active: 'font', contextStyleId: 'root' });
  assert.equal(scene.rows.length,2);
  assert.ok(scene.rows.every(row => row.styleId==='root' && row.characterStyleId==='emphasis'));
  assert.equal(f.styles.Style.emphasis, undefined); assert.equal(f.styles.Style.root.TextPr.FontSize, 12);
});

test('Nenhuma preview stores native NumId zero so a base style cannot reintroduce numbering',()=>{
 const f=fixture();f.prepared.numbering={remove:true};
 const scene=createNativePreviewScene(f.host,f.prepared);
 assert.equal(scene.styles.Style.root.ParaPr.NumPr?.NumId,0);
 assert.equal(f.root.ParaPr.NumPr.NumId,'list','preview must not mutate the live style');
});

test('linked text resets update both transient styles without touching either live owner', () => {
  for (const [type, nativeType] of [['paragraph', 1], ['character', 2]]) {
    const f = fixture(); f.prepared.numbering = undefined;
    f.root.Type = nativeType; f.root.Link = 'normal'; f.root.TextPr.Bold = true;
    f.styles.Style.normal.Link = 'root'; f.styles.Style.normal.TextPr.Bold = true;
    f.prepared.type = type; f.prepared.writesText = true;
    f.prepared.text.Bold = undefined;
    const scene = createNativePreviewScene(f.host, f.prepared, { active: 'font', contextStyleId: 'normal' });
    assert.equal(scene.styles.Style.root.TextPr.Bold, undefined);
    assert.equal(scene.styles.Style.normal.TextPr.Bold, undefined, 'the linked paragraph must stop contributing the removed effect');
    assert.equal(scene.styles.Style.root.Link, 'normal');
    assert.equal(scene.styles.Style.normal.Link, 'root');
    assert.equal(f.root.TextPr.Bold, true);
    assert.equal(f.styles.Style.normal.TextPr.Bold, true);
  }
});

test('editing only linked style metadata does not synchronize its pair text in the preview', () => {
  const f = fixture(); f.prepared.numbering = undefined;
  f.root.Link = 'normal'; f.root.TextPr.Bold = true;
  f.styles.Style.normal.TextPr.Bold = false;
  f.prepared.writesText = false; f.prepared.basedOn = 'normal';
  const scene = createNativePreviewScene(f.host, f.prepared, { active: 'general' });
  assert.equal(scene.styles.Style.normal, f.styles.Style.normal);
  assert.equal(scene.styles.Style.normal.TextPr.Bold, false);
});

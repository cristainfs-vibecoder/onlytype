import { translateError } from './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from './style-i18n-fixture.mjs';
const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');

function fixture({ targetOwner, staleOwner = false, fullOverride = false } = {}) {
  class Level {
    constructor(owner) { this.PStyle = owner; this.Legacy = { unchanged: true }; }
    Copy() { const copy = new Level(this.PStyle); copy.Legacy = this.Legacy; return copy; }
    GetPStyle() { return this.PStyle; } SetPStyle(id) { this.PStyle = id; }
  }
  const writes = [], styleWrites = [], kept = { test: true, other: true }, lists = {}, own = { test: { NumId: 'a', Lvl: 0 }, other: { NumId: staleOwner ? 'c' : 'b', Lvl: staleOwner ? 1 : 3 } };
  for (const id of ['a', 'b', 'c']) {
    const levels = Array.from({ length: 9 }, (_, i) => new Level(id === 'a' && i === 0 ? 'test' : id === 'b' && i === 3 ? targetOwner : undefined));
    const start = id === 'a' ? 7 : 9;
    const Num = { GetId: () => id, GetLvl: i => levels[i], LvlOverride: { [id === 'a' ? 0 : 3]: { GetLvl: () => fullOverride ? levels[id === 'a' ? 0 : 3] : undefined, GetStartOverride: () => start } }, SetLvl: (copy, i) => { levels[i] = copy; writes.push([id, i, 'shared']); }, SetLvlOverride: (copy, i, start) => { assert.equal(start, id === 'a' ? 7 : 9); levels[i] = copy; writes.push([id, i, 'override']); } };
    lists[id] = { Num, levels, ToJSON: () => JSON.stringify({ num: { [id]: { abstractNumId: id, lvlOverride: [] } }, abstractNum: { [id]: { lvl: levels.map(level => ({ numFmt: { val: 'decimal' }, lvlText: '%1.', pStyle: level.PStyle })) } } }), GetLevel: () => ({ LinkWithStyle: () => { throw Error('The compensating public linker must not run'); } }) };
  }
  const para = reference => ({ NumPr: reference && { ...reference }, KeepNext: true, Copy() { return Object.assign(para(this.NumPr), { KeepNext: this.KeepNext }); } });
  const wrapper = reference => ({ ParaPr: para(reference), GetNumPr: () => reference && { GetLevelIndex: () => reference.Lvl, GetNumbering: () => lists[reference.NumId] }, SetNumPr(value) { this.ParaPr.NumPr = value ? { NumId: value.Num.GetId() } : undefined; return true; } });
  const styles = Object.keys(own).map(id => {
    const style = { GetName: () => id, GetType: () => 'paragraph', ToJSON: () => JSON.stringify({ styleId: id }), Style: { Get_Id: () => id }, GetTextPr: () => ({}), GetParaPr: () => wrapper(own[id]), SetParaPr: value => { own[id] = value.ParaPr.NumPr; styleWrites.push(id); kept[id] = value.ParaPr.KeepNext; } };
    return style;
  });
  const original = Object.fromEntries(Object.entries(lists).map(([id, list]) => [id, list.levels.slice()]));
  const document = { GetStyle: name => styles.find(style => style.GetName() === name), GetAllStyles: () => styles, GetAllParagraphs: () => [{ GetNumbering: () => ({ GetNumbering: () => lists.b, GetLevelIndex: () => 3 }) }], Document: { GetNumbering: () => ({ GetNum: id => lists[id]?.Num }) } };
  const scope = { styleName: 'test', styleChanges: { numbering: { id: 'b', level: 3, levels: [], baseline: lists.b.ToJSON() } } };
  return { scope, lists, own, writes, styleWrites, kept, original, run: preflight => vm.runInNewContext(source + (preflight ? '\nwriteStyle(Api,Asc.scope)' : '\nwriteStyle()'), { Api: { GetDocument: () => document, CreateParaPr: () => wrapper() }, AscBuilder:{ApiNumbering:function(number){return Object.values(lists).find(list=>list.Num===number);}}, AscWord:{NumPr:class {constructor(id,lvl){this.NumId=id;this.Lvl=lvl;}}}, Asc: { scope } }) };
}
test('Nenhuma removes only the reciprocal level owner and suppresses inherited numbering, retaining other formatting', () => {
  const f = fixture(); f.scope.styleChanges.numbering = { remove: true };
  const result = f.run(); assert.equal(result.saved, true, result.error);
  assert.deepEqual({ ...f.own.test }, {NumId:0,Lvl:0}); assert.equal(f.lists.a.levels[0].PStyle, undefined);
  assert.deepEqual(f.writes, [['a', 0, 'shared']]);
});
test('moving a binding clears its old reciprocal owner and preserves start-only overrides and other levels', () => {
  const f = fixture(); const result = f.run(); assert.equal(result.saved, true, result.error);
  assert.deepEqual({ ...f.own.test }, { NumId: 'b', Lvl: 3 });
  assert.equal(f.lists.a.levels[0].PStyle, undefined); assert.equal(f.lists.b.levels[3].PStyle, 'test');
  assert.equal(f.lists.b.levels[2], f.original.b[2]);
  assert.deepEqual(f.writes, [['a', 0, 'shared'], ['b', 3, 'shared']]);
});
test('changing a full override binding retains its start rather than rebuilding it with -1', () => {
  const f = fixture({ fullOverride: true }); assert.equal(f.run().saved, true);
  assert.deepEqual(f.writes, [['a', 0, 'override'], ['b', 3, 'override']]);
});
test('an obsolete level owner never clears the other style current valid binding', () => {
  const f = fixture({ targetOwner: 'other', staleOwner: true }); assert.equal(f.run().saved, true);
  assert.deepEqual(f.own.other, { NumId: 'c', Lvl: 1 }); assert.equal(f.lists.b.levels[3].PStyle, 'test');
});
test('an active competing owner rejects before either reciprocal binding is changed', () => {
  const f = fixture({ targetOwner: 'other' }); assert.match(translateError(f.run()), /outro estilo/);
  assert.equal(f.own.test.NumId, 'a'); assert.equal(f.lists.a.levels[0].PStyle, 'test'); assert.equal(f.lists.b.levels[3].PStyle, 'other'); assert.deepEqual(f.writes, []);
});

test('a full override owner is authoritative even when the abstract level has no owner', () => {
  const f = fixture({ targetOwner: 'other', fullOverride: true });
  const definition = JSON.parse(f.lists.b.ToJSON()); delete definition.abstractNum.b.lvl[3].pStyle;
  f.lists.b.ToJSON = () => JSON.stringify(definition); f.scope.styleChanges.numbering.baseline = f.lists.b.ToJSON();
  assert.match(translateError(f.run()), /outro estilo/); assert.deepEqual(f.writes, []);
  assert.equal(f.lists.b.levels[3].PStyle, 'other'); assert.equal(f.own.other.NumId, 'b');
});

test('explicit per-level reassociation moves both reciprocal fields, preserves override scope and commits each owner once', () => {
  const f = fixture({ targetOwner: 'other', fullOverride: true });
  Object.assign(f.scope.styleChanges.numbering, { attachToStyle: false, levelChanges: [{ index: 3, styleId: 'test', reassign: true }] });
  assert.equal(f.run(true).validated, true); assert.deepEqual(f.writes, []); assert.deepEqual(f.styleWrites, []);
  const result = f.run(); assert.equal(result.saved, true, result.error);
  assert.equal(f.lists.a.levels[0].PStyle, undefined); assert.equal(f.lists.b.levels[3].PStyle, 'test'); assert.deepEqual({ ...f.own.test }, { NumId: 'b', Lvl: 3 }); assert.equal(f.own.other, undefined);
  assert.deepEqual(f.writes, [['a', 0, 'override'], ['b', 3, 'override']]); assert.deepEqual(f.styleWrites.sort(), ['other', 'test']); assert.equal(f.lists.b.levels[2], f.original.b[2]);
});

test('per-level unlink clears only a matching reciprocal owner and preserves a stale owner elsewhere', () => {
  for (const staleOwner of [false, true]) {
    const f = fixture({ targetOwner: 'other', staleOwner });
    Object.assign(f.scope.styleChanges.numbering, { attachToStyle: false, levelChanges: [{ index: 3, styleId: null }] });
    const result = f.run(); assert.equal(result.saved, true, result.error); assert.equal(f.lists.b.levels[3].PStyle, undefined);
    assert.deepEqual(f.own.test, { NumId: 'a', Lvl: 0 });
    if (staleOwner) { assert.deepEqual(f.own.other, { NumId: 'c', Lvl: 1 }); assert.deepEqual(f.styleWrites, []); }
    else { assert.equal(f.own.other, undefined); assert.deepEqual(f.styleWrites, ['other']); }
  }
});

test('reassociation requires an explicit choice and an invalid later owner blocks the whole batch', () => {
  for (const entries of [[{ index: 3, styleId: 'test' }], [{ index: 3, styleId: 'test', reassign: true }, { index: 4, styleId: 'missing' }], [{ index: 3, styleId: 'test', reassign: true }, { index: 4, styleId: 'test', reassign: true }]]) {
    const f = fixture({ targetOwner: 'other' }); Object.assign(f.scope.styleChanges.numbering, { attachToStyle: false, levelChanges: entries });
    assert.ok(f.run().error); assert.deepEqual(f.writes, []); assert.deepEqual(f.styleWrites, []); assert.deepEqual(f.own.test, { NumId: 'a', Lvl: 0 }); assert.deepEqual(f.own.other, { NumId: 'b', Lvl: 3 });
  }
});

test('two explicit level assignments can move owners as a batch without clearing their new destinations', () => {
  const f = fixture({ targetOwner: 'other' }); Object.assign(f.scope.styleChanges.numbering, { attachToStyle: false, levelChanges: [{ index: 3, styleId: 'test', reassign: true }, { index: 4, styleId: 'other', reassign: true }] });
  const result = f.run(); assert.equal(result.saved, true, result.error);
  assert.equal(f.lists.b.levels[3].PStyle, 'test'); assert.equal(f.lists.b.levels[4].PStyle, 'other'); assert.equal(f.lists.a.levels[0].PStyle, undefined);
  assert.deepEqual({ ...f.own.test }, { NumId: 'b', Lvl: 3 }); assert.deepEqual({ ...f.own.other }, { NumId: 'b', Lvl: 4 }); assert.deepEqual(f.styleWrites.sort(), ['other', 'test']);
});

test('a root paragraph edit and its per-level reassociation commit one combined native paragraph copy', () => {
  const f = fixture({ targetOwner: 'other' });
  f.scope.styleChanges.paragraphNative = { KeepNext: false };
  Object.assign(f.scope.styleChanges.numbering, { attachToStyle: false, levelChanges: [{ index: 3, styleId: 'test', reassign: true }] });
  const result = f.run(); assert.equal(result.saved, true, result.error);
  assert.equal(f.kept.test, false); assert.equal(f.kept.other, true); assert.deepEqual(f.styleWrites.sort(), ['other', 'test']); assert.deepEqual({ ...f.own.test }, { NumId: 'b', Lvl: 3 });
});

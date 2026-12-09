import { translateError } from './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from './style-i18n-fixture.mjs';
const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');

test('style commit changes the native format while preserving imported marker properties, tabs, bindings and other levels', () => {
  const f = fixture();
  const result = f.run();
  assert.equal(result.saved, true, result.error);
  assert.equal(f.stored[2].data.numFmt.val, 'ordinal');
  assert.equal(f.stored[2].data.pPr.tabs[0].pos, 720);
  assert.deepEqual(f.stored[2].data.rPr, { fontFeatures: 'ss02=1', szCs: 34, b: false });
  assert.equal(f.stored[2].PStyle, 'owner2');
  assert.deepEqual(f.stored[2].Legacy, { legacy: true });
  assert.equal(f.stored[3], f.original[3], 'unchanged level is not rewritten');
  assert.deepEqual(f.writes, [2]);
  assert.equal(f.bound, true);
});
test('native preflight and stale definitions reject before any document mutation', () => {
  const f = fixture();
  assert.equal(f.run(true).validated, true);
  assert.deepEqual(f.writes, []);
  f.scope.styleChanges.numbering.baseline = '{}';
  assert.match(translateError(f.run()), /mudou/);
  assert.deepEqual(f.writes, []);
});
test('editing an overridden level preserves its explicit numbering start', () => {
  const f = fixture(true);
  assert.equal(f.run().saved, true);
  assert.equal(f.startOverride, 7);
});
test('an explicit start override can be edited and invalid values never commit', () => {
  const f = fixture(true);
  f.scope.styleChanges.numbering.levelChanges[0].startOverride = 9;
  assert.equal(f.run().saved, true);
  assert.equal(f.startOverride, 9);
  assert.equal(f.stored[2].data.start, undefined);
  const invalid = fixture(true);
  invalid.scope.styleChanges.numbering.levelChanges[0].startOverride = -2;
  assert.match(translateError(invalid.run()), /inválido/);
  assert.deepEqual(invalid.writes, []);
});
test('resetting the instance start accepts -1 and retains its full level override', () => {
  const f = fixture(true);
  f.scope.styleChanges.numbering.levelChanges[0].startOverride = -1;
  assert.equal(f.run().saved, true);
  assert.equal(f.startOverride, -1);
  assert.equal(f.stored[2].data.numFmt.val, 'ordinal');
  assert.deepEqual(f.writeScopes, ['level-override']);
});
test('editing a shared level with a start-only override never materializes a full override', () => {
  const f = fixture(true, true);
  assert.equal(f.run().saved, true);
  assert.equal(f.startOverride, 7);
  assert.deepEqual(f.writeScopes, ['shared']);
  assert.equal(f.stored[2].data.numFmt.val, 'ordinal');
});
test('a combined shared-level edit and instance-start reset commits both scopes independently', () => {
  const f = fixture(true, true);
  f.scope.styleChanges.numbering.levelChanges[0].startOverride = -1;
  assert.equal(f.run().saved, true);
  assert.equal(f.startOverride, -1);
  assert.deepEqual(f.writeScopes, ['shared', 'start-only']);
  assert.equal(f.stored[2].data.numFmt.val, 'ordinal');
});
function fixture(overridden = false, startOnly = false) {
  class Level {
    constructor(data) { this.data = structuredClone(data); this.PStyle = 'owner2'; this.Legacy = { legacy: true }; }
    static FromJson(data) { return new Level(data); }
    ToJson() { return structuredClone(this.data); }
    Copy() { const copy = new Level(this.data); copy.PStyle = this.PStyle; copy.Legacy = this.Legacy; return copy; }
    GetPStyle() { return this.PStyle; } SetPStyle(id) { this.PStyle = id; }
    get Format() { return this.data.numFmt; } set Format(v) { this.data.numFmt = v; }
    get ParaPr() { return this.data.pPr; } set ParaPr(v) { this.data.pPr = v; }
    get TextPr() { return this.data.rPr; } set TextPr(v) { this.data.rPr = v; }
  }
  const stored = Array.from({ length: 9 }, (_, i) => new Level({ numFmt: { val: 'decimal' }, lvlText: `%${i+1}.`, rPr: { fontFeatures: 'ss02=1', szCs: 34, b: false }, pPr: { tabs: [{ val: 'num', pos: 720 }] } }));
  stored[0].PStyle = 'test';
  const original = stored.slice(), writes = [], writeScopes = []; let bound = true, startOverride = 7;
  const baseline = JSON.stringify({ num: { list: { abstractNumId: 'abstract', lvlOverride: [] } }, abstractNum: { abstract: { lvl: stored.map(x => x.data) } } });
  const numbering = { ToJSON: () => baseline, Num: { GetId: () => 'list', LvlOverride: overridden ? { 2: { GetLvl: () => startOnly ? undefined : stored[2], GetStartOverride: () => startOverride } } : {}, GetLvl: i => stored[i], SetLvl: (value, i) => { stored[i] = value; writes.push(i); writeScopes.push('shared'); if (overridden && !startOnly && i === 2) startOverride = -1; }, SetLvlOverride: (value, i, start) => { if (value !== undefined) stored[i] = value; writes.push(i); writeScopes.push(value === undefined ? 'start-only' : 'level-override'); startOverride = start; } }, GetLevel: () => ({ LinkWithStyle: () => { bound = true; return true; } }) };
  const ref = { GetNumbering: () => numbering, GetLevelIndex: () => 0 };
  const style = { GetType: () => 'paragraph', GetName: () => 'Test', ToJSON: () => '{"styleId":"test"}', GetParaPr: () => ({ ParaPr: { NumPr: { NumId: 'list', Lvl: 0 } }, GetNumPr: () => ref, SetNumPr() { this.ParaPr.NumPr = { NumId: 'list' }; return true; } }), GetTextPr: () => ({}), SetParaPr: value => assert.equal(value.ParaPr.NumPr.Lvl, 0) };
  const doc = { Document: { GetNumbering: () => ({ GetNum: id => id === 'list' ? numbering.Num : null }) }, GetStyle: () => style, GetAllStyles: () => [style], GetAllParagraphs: () => [] };
  const scope = { styleName: 'Test', styleChanges: { numbering: { id: 'list', level: 0, baseline, levels: [], levelChanges: [{ index: 2, format: 'ordinal' }] } } };
  return { doc, numbering, stored, original, writes, writeScopes, scope, get startOverride() { return startOverride; }, get bound() { return bound; }, run: preflight => vm.runInNewContext(source + (preflight ? '\nwriteStyle(Api,Asc.scope)' : '\nwriteStyle()'), { Api: { GetDocument: () => doc }, Asc: { scope }, AscBuilder: { ApiNumbering: function () { return numbering; } }, AscWord: { CNumberingLvl: Level } }) };
}

test('an existing imported list rejects full preset JSON before any native write', () => {
  const f = fixture(); const numbering = f.scope.styleChanges.numbering;
  delete numbering.levelChanges; numbering.nativeLevels = f.stored.map(level => level.ToJson());
  numbering.nativeLevels[2].rPr = { b: true };
  assert.match(translateError(f.run()), /explícitas/); assert.deepEqual(f.writes, []); assert.deepEqual(f.stored[2].data.rPr, { fontFeatures: 'ss02=1', szCs: 34, b: false });
});

 test('known numbering validation and apply use one direct ID lookup with no paragraph scan, retaining stale and missing checks', () => {
   for (const preflight of [true, false]) {
     const f = fixture(); let reads=0;
     f.doc.Document = { GetNumbering: () => ({ GetNum(id) { reads++; return id === 'list' ? f.numbering.Num : null; } }) };
     f.doc.GetAllParagraphs = () => { throw Error('Unexpected document scan'); };
     assert.equal(f.run(preflight)[preflight ? 'validated' : 'saved'],true);
     assert.equal(reads,2); // Target validation plus the existing reciprocal-binding check.
   }
 });

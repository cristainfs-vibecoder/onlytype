import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
describe('style-tabs-native-delta', { skip }, async () => {
const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
const sdk = new URL('../validation/sources/sdkjs/', import.meta.url);
const styles = await readFile(new URL('word/Editor/Styles.js', sdk), 'utf8');
const spacing = await readFile(new URL('word/Editor/Styles/para-spacing.js', sdk), 'utf8');
const asc = { c_oAscTabType: { Bar: 0, Center: 1, Clear: 2, Decimal: 3, Num: 5, Right: 7, Left: 8 }, c_oAscTabLeader: { Dot: 0, Heavy: 1, Hyphen: 2, MiddleDot: 3, None: 4, Underscore: 5 } };
function fixture() {
  const c = { Asc: asc, AscWord: {}, tab_Clear: 2 };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(spacing, c);
  vm.runInContext(styles.slice(styles.indexOf('function CParaTab('), styles.indexOf('CParaPr.prototype.InitDefault =')), c);
  const { CParaPr, CParaTab, CParaTabs } = c;
  const base = new CParaPr(); base.Tabs = new CParaTabs();
  base.Tabs.Add(new CParaTab(8, 25.4, 0)); base.Tabs.Add(new CParaTab(7, 50.8, 5));
  let stored = new CParaPr(), writes = 0;
  stored.KeepNext = false; stored.Spacing.BeforeLines = 123; stored.Tabs = new CParaTabs();
  stored.Tabs.Add(new CParaTab(8, 25.4, 0)); stored.Tabs.Add(new CParaTab(3, 76.2, 1));
  const effective = () => { const p = base.Copy(); p.Merge(stored); return p; };
  const style = { Style: { Get_Id: () => 'child', Get_Type: () => 1 }, GetType: () => 'paragraph', ToJSON: () => '{"styleId":"child"}', GetTextPr: () => ({}), GetParaPr: () => ({ Parent: style, ParaPr: stored.Copy() }), SetParaPr: p => { stored = p.ParaPr.Copy(); writes++; } };
  const doc = { GetStyle: () => style, Document: { GetStyles: () => ({ Get_Pr: () => ({ ParaPr: effective() }) }) } };
  // BuilderScript exposes Asc.scope, not the SDK's public Asc enums. Native
  // constructors still close over the real SDK namespace, as they do here.
  const run = (tabChanges, preflight = false) => vm.runInNewContext(source + (preflight ? '\nwriteStyle(Api,Asc.scope)' : '\nwriteStyle()'), { Api: { GetDocument: () => doc }, Asc: { scope: { styleName: 'Child', styleChanges: { tabChanges } } }, AscCommonWord: { CParaTab, CParaTabs } });
  return { run, effective, get stored() { return stored; }, get writes() { return writes; } };
}

test('leader-only update changes one native stop without duplicate positions or normalizing imported stops', () => {
  const f = fixture();
  assert.equal(f.run([{ action: 'set', position: 25.4, leader: 'Hyphen' }], true).validated, true);
  assert.equal(f.writes, 0);
  const result = f.run([{ action: 'set', position: 25.4, leader: 'Hyphen' }]);
  assert.equal(result.saved, true, result.error);
  assert.equal(f.writes, 1);
  assert.equal(f.stored.Tabs.Tabs.length, 2);
  assert.equal(f.stored.Tabs.Tabs[0].Value, 8);
  assert.equal(f.stored.Tabs.Tabs[0].Leader, 2);
  assert.equal(f.stored.Tabs.Tabs[1].Value, 3);
  assert.equal(f.stored.Tabs.Tabs[1].Leader, 1);
  assert.equal(f.stored.Spacing.BeforeLines, 123);
  assert.equal(f.stored.KeepNext, false);
});

test('removing an inherited stop writes Clear and restoring removes just that own exclusion', () => {
  const f = fixture();
  assert.equal(f.run([{ action: 'clear', position: 50.8 }]).saved, true);
  assert.equal(f.effective().Tabs.Tabs.some(tab => tab.Pos === 50.8), false);
  assert.equal(f.stored.Tabs.Tabs.find(tab => tab.Pos === 50.8).Value, 2);
  assert.equal(f.run([{ action: 'inherit', position: 50.8 }]).saved, true);
  const restored = f.effective().Tabs.Tabs.find(tab => tab.Pos === 50.8);
  assert.equal(restored.Value, 7);
  assert.equal(restored.Leader, 5);
  assert.equal(f.stored.Tabs.Tabs.some(tab => tab.Pos === 50.8), false);
});

test('restoring all removes own Tabs instead of confusing an empty list with no inherited stops', () => {
  const f = fixture();
  assert.equal(f.run([{ action: 'inheritAll' }]).saved, true);
  assert.equal(f.stored.Tabs, undefined);
  assert.equal(f.effective().Tabs.Tabs.length, 2);
  assert.equal(f.stored.Spacing.BeforeLines, 123);
});

test('an imported Heavy leader survives an explicit alignment edit without normalization', () => {
  const f = fixture(); f.stored.Tabs.Tabs[0].Leader = 1;
  assert.equal(f.run([{ action: 'set', position: 25.4, alignment: 'Center', leader: 'Heavy' }]).saved, true);
  assert.equal(f.stored.Tabs.Tabs[0].Value, 1);
  assert.equal(f.stored.Tabs.Tabs[0].Leader, 1);
});

test('invalid tab operations fail before any commit', () => {
  for (const tabChanges of [[{ action: 'set', position: -1, alignment: 'Left' }], [{ action: 'set', position: 25.4, alignment: 'Decimal' }], [{ action: 'set', position: 25.4, alignment: 'Num' }], [{ action: 'set', position: 25.4, leader: 'invented' }], [{ action: 'set', position: 25.4, typo: true }]]) {
    const f = fixture(); assert.ok(f.run(tabChanges).error); assert.equal(f.writes, 0);
  }
});

});

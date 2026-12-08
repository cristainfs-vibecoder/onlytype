import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Numbering/Num.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
describe('style-native-prerequisites', { skip }, async () => {
const sdk = new URL('../validation/sources/sdkjs/', import.meta.url);
const styles = await readFile(new URL('word/Editor/Styles.js', sdk), 'utf8');
const numbering = await readFile(new URL('word/Editor/Numbering/Num.js', sdk), 'utf8');
const spacing = await readFile(new URL('word/Editor/Styles/para-spacing.js', sdk), 'utf8');
const section = (start, end) => {
  const from = styles.indexOf(start), to = styles.indexOf(end);
  assert.ok(from >= 0 && to > from, `Native source section: ${start} → ${end}`);
  return styles.slice(from, to);
};

function model() {
  const context = { Asc: { c_oAscShd: { Clear: 0, Nil: 1 }, c_oAscTabLeader: { None: 0 } }, AscWord: {}, AscCommon: {} };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(spacing, context);
  vm.runInContext(section('function CDocumentColor(', 'function CDocumentBorder('), context);
  vm.runInContext(section('function CRFonts()', 'function CLang()'), context);
  vm.runInContext(section('function CParaTab(', 'function CParaTabs()'), context);
  vm.runInContext(section('function CParaInd()', 'function CParaPr()'), context);
  vm.runInContext(section('function CParaPr()', 'CParaPr.prototype.InitDefault ='), context);
  return context;
}

test('explicit automatic font hint replaces an inherited East Asian hint, while absence preserves it', () => {
  const { CRFonts } = model();
  const base = new CRFonts(), own = new CRFonts();
  base.Hint = 2;
  base.AsciiTheme = 'majorAscii';
  base.Merge(own);
  assert.equal(base.Hint, 2);
  own.Hint = 0;
  base.Merge(own);
  assert.equal(base.Hint, 0);
  assert.equal(base.AsciiTheme, 'majorAscii');
});

test('tab equality detects a leader-only edit without changing alignment or position', () => {
  const { CParaTab } = model();
  const original = new CParaTab(0, 25.4, 0), changed = original.Copy();
  assert.equal(original.IsEqual(changed), true);
  changed.Leader = 1;
  assert.equal(original.IsEqual(changed), false);
  assert.equal(original.Leader, 0);
});

test('explicit no paragraph shading replaces inherited color; absent shading inherits it', () => {
  const { CParaPr, CDocumentShd } = model();
  const base = new CParaPr(), own = new CParaPr();
  base.Shd = new CDocumentShd();
  base.Shd.Value = 0;
  base.Merge(own);
  assert.equal(base.Shd.Value, 0);
  own.Shd = new CDocumentShd();
  own.Shd.Value = 1;
  base.Merge(own);
  assert.equal(base.Shd.Value, 1);
  assert.notEqual(base.Shd, own.Shd);
});

test('native numbering copy retains start-only overrides without materializing a full level', () => {
  const body = numbering.slice(numbering.indexOf('CNum.prototype.Copy ='), numbering.indexOf('CNum.prototype.GetLvl ='));
  const copy = vm.runInNewContext('function CNum() {}\n' + body + '\nCNum.prototype.Copy');
  const writes = [];
  const number = { AbstractNumId: 'new', SetLvlOverride: (level, index, start) => writes.push({ level, index, start }) };
  const original = { AbstractNumId: 'old', Numbering: { CreateNum: () => number, GetAbstractNum: () => null }, LvlOverride: [] };
  original.LvlOverride[2] = { NumberingLvl: undefined, GetLvl: () => undefined, GetStartOverride: () => 7 };
  original.LvlOverride[5] = { NumberingLvl: { Copy: () => ({ marker: true }) }, GetLvl() { return this.NumberingLvl; }, GetStartOverride: () => 3 };
  assert.equal(copy.call(original), number);
  assert.deepEqual(writes, [{ level: undefined, index: 2, start: 7 }, { level: { marker: true }, index: 5, start: 3 }]);
});

});

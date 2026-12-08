import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/common/Drawings/Format/Format.js',
  'validation/sources/sdkjs/word/Editor/Serialize2.js');
describe('native-theme-serialization', { skip }, async () => {
const root = new URL('../validation/sources/sdkjs/', import.meta.url);
const format = await readFile(new URL('common/Drawings/Format/Format.js', root), 'utf8');
const serialize = await readFile(new URL('word/Editor/Serialize2.js', root), 'utf8');
function model() {
  const c = { AscFormat: { isRealNumber: Number.isFinite }, AscCommon: { AscBrowser: {} }, AscCommonWord: {} };
  vm.createContext(c);
  vm.runInContext(format.slice(format.indexOf('function CColorMod('), format.indexOf('function getPercentageValue(')), c);
  vm.runInContext('function CUniColor() { this.Mods = null; this.color = null; }', c);
  vm.runInContext(format.slice(format.indexOf('CUniColor.prototype.checkWordMods ='), format.indexOf('CUniColor.prototype.setColor =')), c);
  vm.runInContext('CUniColor.prototype.createDuplicate = function() { var copy = new CUniColor(); copy.color = this.color; copy.Mods = this.Mods && this.Mods.createDuplicate(); return copy; }; function CSchemeColor() { this.id = 0; } AscFormat.CSchemeColor = CSchemeColor;', c);
  vm.runInContext(serialize.slice(serialize.indexOf('var EThemeColor ='), serialize.indexOf('var EWrap =')), c);
  vm.runInContext(serialize.slice(serialize.indexOf('function CreateFromThemeUnifill('), serialize.indexOf('function WriteTrackRevision(')), c);
  c.AscCommonWord.EThemeColor = c.EThemeColor;
  const fill = mods => {
    const uniColor = new c.CUniColor(); uniColor.color = new c.AscFormat.CSchemeColor();
    uniColor.Mods = new c.CColorModifiers();
    uniColor.Mods.Mods = mods.map(([name, val]) => new c.CColorMod(name, val));
    return { fill: { color: uniColor } };
  };
  return { c, fill };
}
test('Word theme serialization converts representable native luminosity on a copy, preserving the document modifiers', () => {
  const { c, fill } = model();
  for (const [mods, tint, shade] of [
    [[['lumMod', 75000], ['lumOff', 25000]], 191, null],
    [[['lumMod', 60000]], null, 153],
    [[['lumMod', 0], ['lumOff', 100000]], 0, null],
    [[['lumMod', 0]], null, 0],
    [[['wordTint', 191]], 191, null],
  ]) {
    const value = fill(mods), before = JSON.stringify(value);
    const result = c.CreateFromThemeUnifill(value);
    assert.equal(result.Color, c.EThemeColor.themecolorAccent1);
    assert.equal(result.Tint, tint, JSON.stringify(mods)); assert.equal(result.Shade, shade, JSON.stringify(mods));
    assert.equal(JSON.stringify(value), before, 'serialization must not mutate native document properties');
  }
});
test('nonrepresentable imported modifiers are never converted as if they were a Word tint', () => {
  const { c, fill } = model();
  for (const mods of [[['lumMod', 75000], ['lumOff', 10000]], [['lumMod', 75000], ['satMod', 80000]]]) {
    const value = fill(mods), color = value.fill.color;
    assert.equal(color.canConvertPPTXModsToWord(), false);
    assert.equal(c.CreateFromThemeUnifill(value).Tint, null);
    assert.equal(color.Mods.Mods.length, 2);
  }
});

});

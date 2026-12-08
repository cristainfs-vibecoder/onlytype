import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/Numbering/Numbering.js');
describe('native-preview-owner-context', { skip }, async () => {
const styles = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles.js', import.meta.url), 'utf8');
const numbering = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Numbering/Numbering.js', import.meta.url), 'utf8');
const styleMethod = styles.slice(styles.indexOf('    Internal_Get_Pr : function('), styles.indexOf('    Document_Get_AllFontNames : function')).trim().replace(/^Internal_Get_Pr\s*:\s*/, '').replace(/,\s*$/, '');
const numberingMethod = numbering.slice(numbering.indexOf('CNumbering.prototype.GetAbstractNum = function('), numbering.indexOf('\n\t/**\n\t * Создаем новую нумерацию', numbering.indexOf('CNumbering.prototype.GetAbstractNum = function('))).replace(/^CNumbering.prototype.GetAbstractNum = /, '').trim().replace(/;$/, '');

test('the native style compiler uses its owner numbering and retains the live fallback when no owner is supplied', () => {
  const calls = [];
  const document = value => ({ GetNumbering: () => ({ GetNum: () => ({}), GetParaPr: () => { calls.push(value); return { right: value }; } }) });
  const compile = vm.runInNewContext('(' + styleMethod + ')', { private_GetWordLogicDocument: () => document(0), styletype_Paragraph: 1, styletype_Character: 2, styletype_Table: 3, styletype_Numbering: 4 });
  const native = { Type: 1, BasedOn: null, ParaPr: { NumPr: { NumId: 'list', Lvl: 2 }, own: true }, TextPr: {} };
  const owner = { Style: { sample: native }, Internal_Get_Pr: compile, LogicDocument: document(17.3) };
  const properties = () => ({ ParaPr: { Merge(value) { Object.assign(this, value); } }, TextPr: { Merge() {} } });
  const own = properties(); compile.call(owner, own, 'sample', 1, false, [], 'sample');
  assert.equal(own.ParaPr.right, 17.3); assert.equal(own.ParaPr.own, true);
  delete owner.LogicDocument;
  const live = properties(); compile.call(owner, live, 'sample', 1, false, [], 'sample');
  assert.equal(live.ParaPr.right, 0); assert.deepEqual(calls, [17.3, 0]);
});

test('native numbering style links resolve in the owner catalog without changing ordinary document resolution', () => {
  const calls = [];
  const document = value => ({ GetStyles: () => ({ Get: () => ({ ParaPr: { NumPr: { NumId: value } } }) }) });
  const resolve = vm.runInNewContext('(' + numberingMethod + ')', { editor: { WordControl: { m_oLogicDocument: document('live') } } });
  const abstract = { GetNsid: () => null, GetNumStyleLink: () => 'numbering-style' };
  const owner = { AbstractNum: { sample: abstract }, AbstractNumByNsid: {}, LogicDocument: document('draft'), GetNum: id => ({ GetAbstractNum: () => { calls.push(id); return id; } }) };
  assert.equal(resolve.call(owner, 'sample'), 'draft');
  delete owner.LogicDocument;
  assert.equal(resolve.call(owner, 'sample'), 'live'); assert.deepEqual(calls, ['draft', 'live']);
});

});

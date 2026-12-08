import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/common/SerializeCommonWordExcel.js',
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/Editor/StylesChanges.js',
  'validation/sources/sdkjs/common/HistoryCommon.js');
describe('contextual-native-binary', { skip }, async () => {
const sdk = new URL('../validation/sources/sdkjs/', import.meta.url);
const source = file => readFile(new URL(file, sdk), 'utf8');
function between(text, start, end) {
  const first = text.indexOf(start), last = text.indexOf(end, first);
  assert.ok(first >= 0 && last > first);
  return text.slice(first, last);
}
class Memory {
  bytes = [];
  WriteByte(value) { this.bytes.push(value & 255); }
  WriteBool(value) { this.WriteByte(value ? 1 : 0); }
  WriteLong(value) { for (let i = 0; i < 4; i++) this.WriteByte(value >>> (i * 8)); }
  WriteString2(value) { const bytes = Buffer.from(value, 'utf16le'); this.WriteLong(bytes.length); this.bytes.push(...bytes); }
}
async function nativeReader() {
  const text = await source('common/SerializeCommonWordExcel.js');
  const context = {AscCommon:{}, c_oSerConstants:{ReadOk:0,ErrorStream:1}};
  vm.runInNewContext(between(text, 'function FT_Stream2(', 'var gc_nMaxRow ='), context);
  return bytes => new context.FT_Stream2(Uint8Array.from(bytes), bytes.length);
}

test('native style transport preserves inherited, explicit false and true without shifting following fields', async () => {
  const text = await source('word/Editor/Styles.js');
  const methods = vm.runInNewContext('({' + between(text, 'Write_ToBinary2 : function(Writer)', 'Process_EndLoad : function(') + '})', {AscDFH:{historyitem_type_Style:7}});
  const reader = await nativeReader();
  const style = (value, spacing) => Object.assign(Object.create(methods), {Id:'sample',Name:'Filho',BasedOn:'base',Next:null,Type:1,NoIndentAfter:value,NoSpacingAfter:spacing}, Object.fromEntries(['TextPr','ParaPr','TablePr','TableRowPr','TableCellPr'].map((key,index) => [key,{Write_ToBinary(w){w.WriteLong(index + 100)},Read_FromBinary(r){assert.equal(r.GetLong(),index + 100)}}])));
  for (const value of [undefined,false,true]) for (const spacing of [undefined,false,true]) {
    const memory = new Memory(); style(value,spacing).Write_ToBinary2(memory);
    const stream = reader(memory.bytes); assert.equal(stream.GetLong(),7);
    const restored = style(!value,!spacing); restored.Read_FromBinary2(stream);
    assert.equal(restored.NoIndentAfter,value); assert.equal(restored.NoSpacingAfter,spacing); assert.equal(restored.Name,'Filho');
    assert.equal(stream.GetCurPos(),memory.bytes.length);
  }
});

test('native history serializes and undoes each transition between inherited, false and true', async () => {
  const text = await source('word/Editor/StylesChanges.js');
  const common = await source('common/HistoryCommon.js');
  const context = {AscDFH:{historyitem_Style_NoIndentAfter:26},AscCommon:{}}; context.window=context;
  // These are the actual native property/history methods; unrelated editor services are unnecessary here.
  vm.runInNewContext('function CChangesBase(Class){this.Class=Class;}' + between(common, 'function CChangesBaseProperty(', '/**\n\t * Base class for boolean property changes.'), context);
  vm.runInNewContext(between(text, 'function CChangesStyleBaseBoolProperty(', '/**\n * Базовый класс для строковых параметров у стиля.'),context);
  vm.runInNewContext(text.slice(text.indexOf('function CChangesStyleNoIndentAfter(')),context);
  const reader = await nativeReader();
  for (const old of [undefined,false,true]) for (const next of [undefined,false,true]) {
    const target={NoIndentAfter:old}; const change=new context.CChangesStyleNoIndentAfter(target,old,next);
    const memory=new Memory(); change.WriteToBinary(memory);
    const restored=new context.CChangesStyleNoIndentAfter(target); restored.ReadFromBinary(reader(memory.bytes));
    restored.Redo(); assert.equal(target.NoIndentAfter,next);
    restored.Undo(); assert.equal(target.NoIndentAfter,old);
  }
});


test('spacing history serializes inheritance, explicit false and true with reversible values', async () => {
  const text = await source('word/Editor/StylesChanges.js');
  const common = await source('common/HistoryCommon.js');
  const context = {AscDFH:{historyitem_Style_NoSpacingAfter:27},AscCommon:{}}; context.window=context;
  vm.runInNewContext('function CChangesBase(Class){this.Class=Class;}' + between(common, 'function CChangesBaseProperty(', '/**\n\t * Base class for boolean property changes.'), context);
  vm.runInNewContext(between(text, 'function CChangesStyleBaseBoolProperty(', '/**\n * Базовый класс для строковых параметров у стиля.'),context);
  vm.runInNewContext(text.slice(text.indexOf('function CChangesStyleNoSpacingAfter(')),context);
  const reader = await nativeReader();
  for (const old of [undefined,false,true]) for (const next of [undefined,false,true]) {
    const target={NoSpacingAfter:old}; const change=new context.CChangesStyleNoSpacingAfter(target,old,next);
    const memory=new Memory(); change.WriteToBinary(memory);
    const restored=new context.CChangesStyleNoSpacingAfter(target); restored.ReadFromBinary(reader(memory.bytes));
    restored.Redo(); assert.equal(target.NoSpacingAfter,next);
    restored.Undo(); assert.equal(target.NoSpacingAfter,old);
  }
});

});

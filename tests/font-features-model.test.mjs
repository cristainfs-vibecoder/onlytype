import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/common/FontFeatures.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

async function textModel() {
  const source = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles.js', import.meta.url), 'utf8');
  const namespace = () => new Proxy(function () {}, { get(target, key) { return key in target ? target[key] : namespace(); } });
  const context = { Asc: { LigaturesType: { None: 0 } }, AscCommon: namespace(), AscWord: {}, AscFormat: namespace(), AscFonts: {},
    CheckUndefinedToNull: (convert, value) => convert && value === undefined ? null : value, highlight_None: -1 };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(await readFile(new URL('../validation/sources/sdkjs/common/FontFeatures.js', import.meta.url), 'utf8'), context);
  vm.runInContext(source.slice(source.indexOf('function IsEqualStyleObjects('), source.indexOf('function IsEqualNullableFloatNumbers(')), context);
  vm.runInContext(source.slice(source.indexOf('function CRFonts()'), source.indexOf('function CParaTab(')), context);
  return context;
}

test('native text properties preserve feature choices through copy, inheritance and clearing', { skip }, async () => {
  const { CTextPr } = await textModel();
  const original = new CTextPr();
  original.FontFeatures = 'frac=1;ss02=1';
  assert.equal(original.Copy().FontFeatures, original.FontFeatures);
  const inherited = new CTextPr();
  inherited.Merge(original);
  assert.equal(inherited.FontFeatures, original.FontFeatures);
  inherited.Apply({ FontFeatures: '' });
  assert.equal(inherited.FontFeatures, '');
  inherited.Apply({ FontFeatures: null });
  assert.equal(inherited.FontFeatures, undefined);
});

test('native text equality keeps differently shaped runs separate', { skip }, async () => {
  const { CTextPr } = await textModel();
  const first = new CTextPr();
  const second = new CTextPr();
  first.FontFeatures = 'onum=1';
  second.FontFeatures = 'lnum=1';
  assert.equal(first.Is_Equal(second), false);
  second.FontFeatures = first.FontFeatures;
  assert.equal(first.Is_Equal(second), true);
});

test('native inheritance and direct patches retain unrelated feature choices', { skip }, async () => {
  const { CTextPr } = await textModel();
  const parent = new CTextPr();
  parent.FontFeatures = 'frac=1;ss02=1';
  const child = new CTextPr();
  child.FontFeatures = 'onum=1';
  child.Merge(parent);
  assert.equal(child.FontFeatures, 'frac=1;onum=1;ss02=1');
  child.Apply({ FontFeatures: 'frac=0' });
  assert.equal(child.FontFeatures, 'frac=0;onum=1;ss02=1');
});

class BinaryMemory {
  constructor() { this.data = Buffer.alloc(65536); this.position = 0; }
  GetCurPosition() { return this.position; }
  Skip(bytes) { this.position += bytes; }
  Seek(position) { this.position = position; }
  WriteLong(value) { this.data.writeInt32LE(value, this.position); this.position += 4; }
  GetLong() { const value = this.data.readInt32LE(this.position); this.position += 4; return value; }
  WriteByte(value) { this.data[this.position++] = value; }
  GetByte() { return this.data[this.position++]; }
  WriteBool(value) { this.WriteByte(value ? 1 : 0); }
  GetBool() { return this.GetByte() !== 0; }
  WriteString2(value) { const bytes = Buffer.from(value, 'utf16le'); this.WriteLong(bytes.length); bytes.copy(this.data, this.position); this.position += bytes.length; }
  GetString2() { const bytes = this.GetLong(); const value = this.data.toString('utf16le', this.position, this.position + bytes); this.position += bytes; return value; }
}

test('native history binary preserves features, explicit defaults and inherited ligatures without shifting the next record', { skip }, async () => {
  const { CTextPr } = await textModel();
  for (const features of [undefined, '', 'frac=1;ss02=1']) {
    for (const ligatures of [undefined, 0, 15]) {
      const original = new CTextPr();
      original.FontFeatures = features;
      original.Ligatures = ligatures;
      const memory = new BinaryMemory();
      original.Write_ToBinary(memory);
      memory.WriteLong(123456);
      memory.Seek(0);
      const restored = new CTextPr();
      restored.Read_FromBinary(memory);
      assert.equal(restored.FontFeatures, features);
      assert.equal(restored.Ligatures, ligatures);
      assert.equal(memory.GetLong(), 123456);
    }
  }
});

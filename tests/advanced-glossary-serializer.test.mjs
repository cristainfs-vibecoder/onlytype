import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createRequire} from 'node:module';

const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const {transform} = requireUI('esbuild');

const root = new URL('../', import.meta.url);
const built = (await transform(await readFile(new URL('validation/engine-built/sdk-all.js', root), 'utf8'), {minify:false})).code;
function match(text, pattern) {
  const found = text.match(pattern);
  assert.ok(found, `Version-pinned SDK contract missing: ${pattern}`);
  return found;
}
function declaration(name) {
  const start = match(built, new RegExp(`^([ \\t]*)function ${name.replaceAll('$', '\\$')}\\(`, 'm'));
  const end = built.indexOf(`\n${start[1]}}`, start.index);
  assert.ok(end > start.index);
  return built.slice(start.index, end + start[1].length + 2).trim();
}
const writerSource = declaration(match(built, /AscCommonWord\.BinaryFileWriter = ([\w$]+)/)[1]);
const readerSource = declaration(match(built, /AscCommonWord\.BinaryFileReader = ([\w$]+)/)[1]);
const tables = {Signature:0, Numbering:3, HdrFtr:4, Style:5, Document:6, Other:7, Comments:8, Settings:9, Footnotes:10, Endnotes:11, DocumentComments:17, CustomProperties:18, Glossary:19};
const expected = {
  ParagraphComposer:'{"version":2,"styles":[{"id":"main-style","enabled":true}]}',
  OpticalMarginAlignment:'{"version":2,"styles":[{"id":"main-style","enabled":false}]}',
  ScopelNoIndentAfterStyles:'{"version":3,"styles":[{"id":"main-style","value":true}]}',
  ScopelNoSpacingAfterStyles:'{"version":1,"styles":[{"id":"main-style","value":false}]}',
  'Scopel.StylePanel.Organization':'{"version":1,"groups":[{"id":"ficticio"}]}',
  'Cliente.ReferenciaFicticia':'FICTICIO-20261119',
};

class Memory {
  data = Buffer.alloc(8192);
  pos = 0;
  GetCurPosition() { return this.pos; }
  Seek(position) { this.pos = position; }
  WriteByte(value) { this.data.writeUInt8(value, this.pos++); }
  WriteLong(value) { this.data.writeUInt32LE(value, this.pos); this.pos += 4; }
}
function directory(memory, offset = 0) {
  return Array.from({length:memory.data[offset]}, (_, index) => ({
    type:memory.data[offset + 1 + index * 5],
    offset:memory.data.readUInt32LE(offset + 2 + index * 5),
  }));
}
async function fixture() {
  const emitted = [], calls = [], documents = [];
  function document(main = true) {
    const id = main ? 'main-style' : 'glossary-style';
    const style = {ParaPr:main ? {ParagraphComposer:true, OpticalMarginAlignment:false} : {},
      NoIndentAfter:main ? true : undefined, NoSpacingAfter:main ? false : undefined,
      Get_Id:() => id, Get_Type:() => 1,
      Set_NoIndentAfter(value) { this.NoIndentAfter = value; },
      Set_NoSpacingAfter(value) { this.NoSpacingAfter = value; }};
    const styles = {Style:{[id]:style}, Get:key => styles.Style[key]};
    const properties = new Map(main ? Object.entries(expected) : []);
    const doc = {MainDocument:main, Styles:styles, DrawingDocument:{m_oWordControl:{m_oApi:{}}},
      GetStyles:() => doc.Styles, GetGlossaryDocument:() => doc.GlossaryDocument,
      getCustomXmlManager:() => ({getCount:() => 0}), GetOFormDocument:() => null,
      On_EndLoad() {}, CustomProperties:{
        getAllProperties:() => [...properties].map(([name, value]) => ({asc_getName:() => name, asc_getValue:() => value})),
        AddProperty:(name, type, value) => properties.set(name, value),
        RemoveProperty:index => properties.delete([...properties.keys()][index]),
        hasProperties:() => properties.size > 0,
        toStream() { emitted.push({doc, properties:Object.fromEntries(properties)}); },
      }};
    documents.push(doc);
    return doc;
  }
  const main = document(), glossary = document(false), docPart = {Name:'PlaceholderFicticio'};
  main.GlossaryDocument = {GetDocPartByName:name => name === docPart.Name ? docPart : null,
    GetStyles:() => glossary.Styles, GetNumbering:() => ({}), GetFootnotes:() => ({}), GetEndnotes:() => ({})};
  const context = {AscWord:{}, AscCommon:{CMemory:Memory, History:{TurnOff() {}, TurnOn() {}}, c_oVariantTypes:{vtLpwstr:31}},
    AscCommonWord:{CDocument:function(drawing, isMain) { return document(isMain); }},
    AscFormat:{ExecuteNoHistory:(callback, owner, args) => callback.apply(owner, args)},
    editor:{WordControl:{m_oDrawingDocument:{m_oLogicDocument:main}, m_oLogicDocument:main}}};
  context.window = context;
  for (const path of ['extensions/contextual-indent/engine.js', 'extensions/contextual-indent/spacing.js', 'extensions/paragraph-composer/engine.js'])
    vm.runInNewContext(await readFile(new URL(path, root), 'utf8'), context);
  for (const name of ['ContextualFirstLine', 'ContextualParagraphSpacing', 'ParagraphComposer']) {
    for (const operation of ['prepare', 'restore']) {
      const original = context.AscWord[name][operation];
      context.AscWord[name][operation] = (doc, ...args) => {
        calls.push({name, operation, doc});
        return original(doc, ...args);
      };
    }
  }
  for (const [, name] of writerSource.matchAll(/new ([\w$]+)\(/g))
    context[name] = function(memory) { this.Write = () => memory.WriteByte(0); };
  const saveParams = match(writerSource, /this\.saveParams = new ([\w$]+)\(/)[1];
  vm.runInNewContext(declaration(saveParams), context);
  context[match(writerSource, /this\.WriteTable\(([\w$]+)\.Signature/)[1]] = tables;
  context[match(writerSource, /([\w$]+)\._Start\(\)/)[1]] = {_Start() {}, _End() {}, BinaryFileWriter:{ExportToMemory() {}, ImportFromMemory() {}}};
  context.AscCommonWord.BinaryFileWriter = vm.runInNewContext(`(${writerSource})`, context);

  context[match(readerSource, /this\.oReadResult = new ([\w$]+)\(/)[1]] = function(doc) {
    this.styles = Object.fromEntries(Object.entries(doc.Styles.Style).map(([id, style]) => [id, {style}]));
  };
  context[match(readerSource, /this\.PostLoadPrepare\(([\w$]+), true\)/)[1]] = undefined;
  const Reader = vm.runInNewContext(`(${readerSource})`, context);
  const composerRestore = match(readerSource, /^.*AscWord\.ParagraphComposer\.restore\(this\.Document.*$/m)[0];
  const postLoad = vm.runInNewContext(`(function(){${composerRestore}})`, context);
  context.AscCommonWord.BinaryFileReader = function(doc, options) {
    const reader = new Reader(doc, options);
    reader.PreLoadPrepare = () => {};
    reader.ReadMainTable = () => {};
    reader.PostLoadPrepare = postLoad;
    return reader;
  };
  const glossaryBranch = match(readerSource, /case ([\w$]+)\.Glossary:\n([\s\S]*?)\n(\s*)break;/);
  context[glossaryBranch[1]] = tables;
  const readGlossary = vm.runInNewContext(`(function(){switch(19){${glossaryBranch[0]}}})`, context);
  return {context, main, emitted, calls, documents, readGlossary};
}
async function serialize() {
  const f = await fixture();
  const writer = new f.context.AscCommonWord.BinaryFileWriter(f.main);
  writer.saveParams.placeholders.PlaceholderFicticio = true;
  writer.WriteToMemory(false);
  return {...f, writer};
}

test('built writer hands off all main CustomProperties and emits no competing glossary table', async () => {
  const f = await serialize();
  assert.deepEqual(f.emitted.find(entry => entry.doc === f.main).properties, expected);
  const main = directory(f.writer.memory);
  assert.equal(main.filter(entry => entry.type === 18).length, 1);
  const glossary = main.find(entry => entry.type === 19);
  assert.ok(glossary, 'A referenced placeholder must enter the native nested writer');
  assert.equal(directory(f.writer.memory, glossary.offset).filter(entry => entry.type === 18).length, 0,
    'Glossary must not emit a CustomProperties table that can overwrite the main properties');
  assert.equal(f.emitted.length, 1);
});

test('built nested writer never calls any Advanced prepare hook', async () => {
  const f = await serialize();
  assert.deepEqual(f.calls.map(({name, operation, doc}) => [name, operation, doc === f.main]), [
    ['ParagraphComposer', 'prepare', true], ['ContextualFirstLine', 'prepare', true], ['ContextualParagraphSpacing', 'prepare', true],
  ]);
});

test('built reader restores for MainDocument true, absent, or false (Compare/Merge), and skips copy/paste', async () => {
  for (const mainDocument of [true, undefined, false]) for (const bCopyPaste of [false, true]) {
    const f = await fixture();
    f.main.MainDocument = mainDocument;
    new f.context.AscCommonWord.BinaryFileReader(f.main, {bCopyPaste}).ReadFromStream({});
    assert.deepEqual(f.calls.map(({name, operation, doc}) => [name, operation, doc === f.main]), bCopyPaste ? [] : [
      ['ParagraphComposer', 'restore', true], ['ContextualFirstLine', 'restore', true], ['ContextualParagraphSpacing', 'restore', true],
    ], `MainDocument=${mainDocument}, bCopyPaste=${bCopyPaste}`);
  }
});

test('built main writer still emits version 3 metadata for an empty set of indent rules', async () => {
  const f = await fixture();
  f.main.GetStyles().Style['main-style'].NoIndentAfter = undefined;
  new f.context.AscCommonWord.BinaryFileWriter(f.main).WriteToMemory(false);
  assert.equal(f.emitted[0].properties.ScopelNoIndentAfterStyles, '{"version":3,"styles":[]}');
});

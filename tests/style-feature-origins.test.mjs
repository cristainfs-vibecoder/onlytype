import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/common/FontFeatures.js');
describe('style-feature-origins', { skip }, async () => {
const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
const styles = await readFile(new URL('../validation/sources/sdkjs/word/Editor/Styles.js', import.meta.url), 'utf8');
const features = await readFile(new URL('../validation/sources/sdkjs/common/FontFeatures.js', import.meta.url), 'utf8');
const namespace = () => new Proxy(function () {}, { get(target, key) { return key in target ? target[key] : namespace(); } });

function fixture(character = false) {
  const context = { Asc: { LigaturesType: { None: 0 } }, AscCommon: namespace(), AscWord: {}, AscFormat: namespace(), AscFonts: {} };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(features, context);
  vm.runInContext(styles.slice(styles.indexOf('function CRFonts()'), styles.indexOf('function CParaTab(')), context);
  const { CTextPr } = context;
  const defaults = new CTextPr(); defaults.RFonts.SetAll('Default'); defaults.FontSize = 11;
  const grand = new CTextPr(), middle = new CTextPr(), child = new CTextPr(), paragraph = new CTextPr();
  grand.FontFeatures = 'liga=0'; middle.FontFeatures = 'ss02=1'; child.FontFeatures = 'zero=1'; paragraph.FontFeatures = 'liga=1';
  const properties = native => new Proxy({ TextPr: native, ToJSON: () => '{}', GetFontFeatures: () => native.FontFeatures }, { get: (target, key) => key in target ? target[key] : () => undefined });
  const entries = [];
  const make = (name, id, native, parent, type = character ? 'run' : 'paragraph') => {
    const compiled = () => { const result = defaults.Copy(), chain = []; let current = entry; while (current) { chain.unshift(current); current = entries.find(e => e.id === current.parent); } for (const item of chain) result.Merge(item.native); return result; };
    const entry = { name, id, native, parent, wrapper: { GetName: () => name, GetType: () => type, ToJSON: () => JSON.stringify({ styleId: id, basedOn: parent, rPr: { fontFeatures: native.FontFeatures } }), GetTextPr: () => properties(native.Copy()), GetParaPr: () => properties({}), GetEffectiveTextPr: () => properties(compiled()) } };
    entries.push(entry); return entry;
  };
  make('Grand', 'grand', grand); make('Middle', 'middle', middle, 'grand'); make('Child', 'child', child, 'middle');
  const paragraphStyle = make('Context', 'context', paragraph, undefined, 'paragraph');
  const document = { GetStyle: name => entries.find(e => e.name === name)?.wrapper, GetAllStyles: () => entries.map(e => e.wrapper), GetDefaultTextPr: () => properties(defaults.Copy()), GetDefaultParaPr: () => properties({}), ...(character ? { GetCurrentParagraph: () => ({ GetStyle: () => paragraphStyle.wrapper }) } : {}) };
  return { grand, middle, child, read: () => JSON.parse(vm.runInNewContext(source + '\nreadStyle(api, {styleName:"Child"})', { api: { GetDocument: () => document } })).nativeText };
}

test('feature provenance keeps the actual ancestor of each inherited tag while native Merge owns values', () => {
  const f = fixture(), data = f.read();
  assert.equal(data.values.FontFeatures, 'liga=0;ss02=1;zero=1');
  assert.equal(data.inheritedFeatureSources.liga.name, 'Grand');
  assert.equal(data.inheritedFeatureSources.ss02.name, 'Middle');
  assert.equal(data.inheritedFeatureSources.zero, undefined);
  assert.equal(data.inheritedFeatureDefaultSource.kind, 'document');
});

test('an explicit empty feature set resets ancestor tags and remains the source of font defaults', () => {
  const f = fixture(); f.middle.FontFeatures = '';
  const data = f.read();
  assert.equal(data.values.FontFeatures, 'zero=1');
  assert.deepEqual(data.inheritedFeatureSources, {});
  assert.equal(data.inheritedFeatureDefaultSource.name, 'Middle');
});

test('character feature provenance starts from its native paragraph context before named character ancestors', () => {
  const f = fixture(true); f.grand.FontFeatures = 'ss02=0'; f.middle.FontFeatures = undefined;
  const data = f.read();
  assert.equal(data.values.FontFeatures, 'liga=1;ss02=0;zero=1');
  assert.equal(data.inheritedFeatureSources.liga.kind, 'paragraph');
  assert.equal(data.inheritedFeatureSources.liga.name, 'Context');
  assert.equal(data.inheritedFeatureSources.ss02.name, 'Grand');
});

});

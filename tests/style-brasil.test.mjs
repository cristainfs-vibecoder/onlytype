import './style-i18n-fixture.mjs';
import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles(
  'validation/sources/sdkjs/common/FontFeatures.js',
  'validation/sources/sdkjs/word/apiBuilder.js',
  'validation/sources/sdkjs/common/apiBase.js');
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { languageOptions, numberingOptions, editableFeature, inheritEditableFeatures } from '../extensions/style-editor/ui/src/brazil-authoring.js';
import { markerPatch, mergePropertyDraft } from '../extensions/style-editor/ui/src/numbering-draft-state.js';
import { mixedFontFamilies } from '../extensions/style-editor/ui/src/font-features.js';
import { runInNewContext } from './style-i18n-fixture.mjs';

test('language choices match the 228 audited LCIDs without migrating imported or ambiguous values', async () => {
  const csv = await readFile(new URL('./fixtures/brazil-authoring/idiomas-brasil-391-variantes.csv', import.meta.url), 'utf8');
  const rows = csv.trim().split(/\r?\n/).slice(1).map(row => row.split(','));
  const catalog = Object.fromEntries(rows.map(([id, tag]) => [parseInt(id), tag]));
  const options = languageOptions(catalog);
  assert.equal(options.length, 228);
  assert.equal(options[0].value, 0x0416);
  assert.match(options[0].label, /Brasil/);
  assert.deepEqual(options.map(o => o.value).sort((a,b) => a-b), rows.filter(r => r[2] === 'manter').map(r => parseInt(r[0])).sort((a,b) => a-b));
  assert.equal(options.some(o => [0x0411, 0x0401, 0x7c1a, 65535].includes(o.value)), false);
});

test('numbering offers precisely 22 compatible formats, and never inserts the hidden current format', async () => {
  const csv = await readFile(new URL('./fixtures/brazil-authoring/numeracao-brasil-69-formatos.csv', import.meta.url), 'utf8');
  const rows = csv.trim().split(/\r?\n/).slice(1).map(row => row.split(','));
  const catalog = rows.map(row => ({ value: row[1], name: row[1] }));
  const options = numberingOptions(catalog);
  assert.equal(options.length, 22);
  assert.ok(options.some(o => o.value === 'decimalHalfWidth'));
  assert.ok(options.some(o => o.value === 'chicago' && /Símbolos/.test(o.label)));
  assert.ok(options.some(o => o.value === 'hex' && /Hexadecimal/.test(o.label)));
  assert.equal(options.find(o => o.value === 'customDecimalFourZero').label, '00001, 00002 · Cinco dígitos');
  assert.equal(options.find(o => o.value === 'customDecimalThreeZero').label, '0001, 0002 · Quatro dígitos');
  assert.equal(options.find(o => o.value === 'customDecimalTwoZero').label, '001, 002 · Três dígitos');
  assert.equal(options.some(o => ['custom','arabicAbjad','russianLower','customUpperTurkish'].includes(o.value)), false);
});

test('the authoring feature filter retains optional sets while hiding shaping and specialised tags', () => {
  for (const tag of ['liga','kern','smcp','frac','afrc','ital','rtbd','sinf','zero','ss02']) assert.equal(editableFeature({ tag }), true, tag);
  for (const tag of ['locl','mark','rlig','init','vert','fwid','rphf','rtlm','cv01','HOPE','ssty']) assert.equal(editableFeature({ tag, name: 'Latin alternate' }), false, tag);
  assert.deepEqual(inheritEditableFeatures('frac=1;ss02=1;vert=1;HOPE=2'), { fontFeatures: 'HOPE=2;ss02=1;vert=1', textNative: { Ligatures: null } });
  assert.deepEqual(inheritEditableFeatures(''), { textNative: { Ligatures: null } }, 'an explicit global empty override must survive a partial reset');
  assert.deepEqual(inheritEditableFeatures('frac=1;kern=0;ss02=1;vert=1', ['kern']), { fontFeatures: 'frac=1;ss02=1;vert=1', textNative: { Ligatures: null } }, 'features not offered by the queried face also survive the reset');
});

test('family edits and reset affect Latin slots only, including accumulated draft deltas', () => {
  assert.deepEqual(markerPatch({ fontFamily: 'Arial' }), { textNative: { 'RFonts.Ascii': { name: 'Arial' }, 'RFonts.HAnsi': { name: 'Arial' } } });
  assert.deepEqual(markerPatch({ fontFamily: null }), { textNative: { 'RFonts.Ascii': null, 'RFonts.HAnsi': null } });
  const hidden = { 'RFonts.CS': { theme: 'minorBidi' }, 'RFonts.EastAsia': { name: 'Imported' }, 'RFonts.Hint': 2, BoldCS: false };
  const result = mergePropertyDraft({ textNative: { ...hidden, 'RFonts.Ascii': { name: 'Old' } } }, { fontFamily: 'Arial' });
  assert.deepEqual(result.textNative, hidden);
  assert.equal(mixedFontFamilies({ 'RFonts.Ascii': { name: 'Arial' }, 'RFonts.HAnsi': { name: 'Arial' }, 'RFonts.CS': { name: 'Other' } }), false);
});

test('the style command changes and inherits Latin font slots without calling the four-slot public setter', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  for (const fontFamily of ['Arial', null]) {
    const hidden = { EastAsia: { Name: 'Imported' }, EastAsiaTheme: 'majorEastAsia', CS: { Name: 'Other' }, CSTheme: 'minorBidi', Hint: 2 };
    const text = { TextPr: { RFonts: { ...hidden, Ascii: { Name: 'Old' }, HAnsi: { Name: 'Old' }, AsciiTheme: 'majorAscii', HAnsiTheme: 'majorHAnsi' }, RTL: true, FontSizeCS: 17 }, SetFontFamily() { throw Error('Would overwrite hidden slots'); } };
    const style = { GetType: () => 'paragraph', ToJSON: () => '{}', GetTextPr: () => text, GetParaPr: () => ({}), SetTextPr: value => assert.equal(value, text) };
    const registered = [];
    const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }), CreateTextPr: () => ({ SetFontFamily: name => registered.push(name) }) }, Asc: { scope: { styleName: 'Teste', styleChanges: { fontFamily } } } });
    assert.equal(result.saved, true, result.error);
    assert.deepEqual(registered, fontFamily ? [fontFamily] : [], 'a new family is registered through a scratch TextPr so the builder loads it before recalculating');
    for (const [key, value] of Object.entries(hidden)) assert.deepEqual(text.TextPr.RFonts[key], value);
    for (const slot of ['Ascii', 'HAnsi']) { assert.equal(text.TextPr.RFonts[slot]?.Name, fontFamily ?? undefined); assert.equal(text.TextPr.RFonts[slot + 'Theme'], undefined); }
    assert.equal(text.TextPr.RTL, true);
    assert.equal(text.TextPr.FontSizeCS, 17);
  }
});

test('selective feature reset passes the native codec and style command with an imported uppercase tag', { skip }, async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const codec = await readFile(new URL('../validation/sources/sdkjs/common/FontFeatures.js', import.meta.url), 'utf8');
  const host = { AscFonts: {} }; host.window = host;
  runInNewContext(codec, host);
  let stored = 'HOPE=2;frac=1;ss02=1;vert=1';
  const text = { TextPr: { Ligatures: 15, Copy() {} }, SetFontFeatures: value => { stored = value === null ? undefined : host.AscFonts.FontFeatures.normalize(value); } };
  const style = { GetType: () => 'paragraph', ToJSON: () => '{}', GetTextPr: () => text, GetParaPr: () => ({}), SetTextPr() {} };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Teste', styleChanges: inheritEditableFeatures(stored) } } });
  assert.equal(result.saved, true, result.error);
  assert.equal(stored, 'HOPE=2;ss02=1;vert=1');
  assert.equal(text.TextPr.Ligatures, undefined);
});

test('style font apply keeps the native font-load callback ahead of recalculation from PR 62', { skip }, async () => {
  const source=await readFile(new URL('../extensions/style-editor/plugin/commands.js',import.meta.url),'utf8');
  const builder=await readFile(new URL('../validation/sources/sdkjs/word/apiBuilder.js',import.meta.url),'utf8');
  const base=await readFile(new URL('../validation/sources/sdkjs/common/apiBase.js',import.meta.url),'utf8');
  const method=(text,marker,end='\n\t};')=>{const start=text.indexOf(marker);assert.ok(start>=0,marker);const body=text.indexOf('function',start);return text.slice(body,text.indexOf(end,body)+end.length).replace(/;$/,'');};
  const events=[];let finishLoad,registrations=0;
  const editor={builderFonts:{},incrementCounterLongAction(){},decrementCounterLongAction(){},_executeBuilderEndActions(){},_onEndBuilderScript(){events.push('recalculate');}};
  const cx={Asc:{editor},editor,AscCommon:{g_font_loader:{LoadFonts(fonts,callback){
    assert.deepEqual(Object.keys(fonts),['First Apply Font']);events.push('load-start');finishLoad=()=>{events.push('load-end');callback();};
  }}}};
  cx.LoadFont=runInNewContext('('+method(builder,'function LoadFont(','\n\t}')+')',cx);
  for(const name of ['addBuilderFont','loadBuilderFonts','onEndBuilderScript'])editor[name]=runInNewContext('('+method(base,'baseEditorsApi.prototype.'+name+' =')+')',cx);
  const add=editor.addBuilderFont;editor.addBuilderFont=function(name){registrations++;return add.call(this,name);};
  const fontSetter=runInNewContext('('+method(builder,'ApiTextPr.prototype.SetFontFamily =')+')',cx);
  const text={TextPr:{RFonts:{CS:{Name:'Imported'}}}};
  const style={GetType:()=> 'paragraph',ToJSON:()=> '{}',GetTextPr:()=>text,GetParaPr:()=>({}),SetTextPr(){events.push('commit');}};
  const api={GetDocument:()=>({GetStyle:()=>style}),CreateTextPr:()=>({TextPr:{RFonts:{SetAll(){}}},private_OnChange(){},SetFontFamily:fontSetter})};
  const scope={styleName:'Test',styleChanges:{fontFamily:'First Apply Font'}};
  for(const mode of ['preflight','preview']) {
    scope.stylePreview=mode==='preview';
    const result=runInNewContext(source+'\nwriteStyle(Api,Asc.scope)',{Api:api,Asc:{scope}});
    assert.equal(Boolean(result.validated||result.prepared),true,result.error);
    assert.equal(registrations,0);assert.deepEqual(events,[]);
  }
  delete scope.stylePreview;
  const result=runInNewContext(source+'\nwriteStyle()',{Api:api,Asc:{scope}});assert.equal(result.saved,true,result.error);
  assert.equal(registrations,1);assert.deepEqual(events,['commit']);
  editor.onEndBuilderScript();assert.deepEqual(events,['commit','load-start'],'recalculation waits for actual native load callback');
  finishLoad();assert.deepEqual(events,['commit','load-start','load-end','recalculate']);
  assert.equal(text.TextPr.RFonts.CS.Name,'Imported');
});

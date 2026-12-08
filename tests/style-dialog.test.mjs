import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { previewCounter } from '../extensions/style-editor/ui/src/preview-counter.js';
import { mergeTab, removeTabDraft, visibleListLevels } from '../extensions/style-editor/ui/src/drafts.js';

test('style controls read effective base and document values without losing explicit false or zero', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const getters = { GetFontFamily: 'font', GetFontSize: 'sz', GetBold: 'b', GetItalic: 'i', GetJc: 'jc', GetIndLeft: 'left', GetIndRight: 'right', GetIndFirstLine: 'firstLine', GetSpacingBefore: 'before', GetSpacingAfter: 'after', GetSpacingLineRule: 'lineRule', GetSpacingLineValue: 'lineValue', GetKeepNext: 'keepNext', GetKeepLines: 'keepLines', GetWidowControl: 'widows', GetContextualSpacing: 'contextual', GetPageBreakBefore: 'breakBefore', GetOutlineLvl: 'outline', GetLanguage: 'language', GetHighlight: 'highlight' };
  const properties = raw => new Proxy({}, { get: (target, method) => method === 'ToJSON' ? () => JSON.stringify(raw) : () => raw[getters[method]] });
  const definitions = [{ styleId: 'base', name: 'Base', rPr: { b: true, i: true, u: true, sz: 24 }, pPr: { after: 120, keepNext: true } }, { styleId: 'child', name: 'Filho', basedOn: 'base', rPr: { b: false }, pPr: { after: 0 } }];
  const before = JSON.stringify(definitions);
  const styles = definitions.map(data => ({ GetName: () => data.name, GetType: () => 'paragraph', ToJSON: () => JSON.stringify(data), GetTextPr: () => properties(data.rPr), GetParaPr: () => properties(data.pPr) }));
  const document = { GetStyle: name => styles.find(style => style.GetName() === name), GetAllStyles: () => styles, GetDefaultTextPr: () => properties({ font: 'Arial', sz: 22 }), GetDefaultParaPr: () => properties({ right: 0, widows: true }) };
  const result = JSON.parse(runInNewContext(`${source}\nreadStyle()`, { Api: { GetDocument: () => document }, Asc: { scope: { styleName: 'Filho' } } }));
  assert.equal(result.values.underline, true);
  assert.equal(result.values.italic, true);
  assert.equal(result.values.bold, false);
  assert.equal(result.values.fontFamily, 'Arial');
  assert.equal(result.values.fontSize, 24);
  assert.equal(result.values.after, 0);
  assert.equal(result.values.widows, true);
  assert.equal(JSON.stringify(definitions), before);
});

test('the published dialog references complete assets readable by the engine web server', async () => {
  const directory = new URL('../extensions/style-editor/plugin/', import.meta.url);
  const release = JSON.parse(await readFile(new URL('panel/current.json', directory)));
  const panel = await readFile(new URL(release.url, directory), 'utf8');
  const entry = /window\.styleDialogUrl="(dialog-[a-f0-9]{16}\.html)"/.exec(panel)[1];
  assert.match(entry, /^dialog-[a-f0-9]{16}\.html$/);
  const html = await readFile(new URL(entry, directory), 'utf8');
  for (const name of [entry, 'config.json', ...Array.from(html.matchAll(/(?:src|href)="((?:ui|commands)-[a-f0-9]{16}\.(?:js|css))"/g), match => match[1])]) {
    const info = await stat(new URL(name, directory));
    assert.ok(info.size > 0, name);
    assert.equal(info.mode & 0o004, 0o004, name);
  }
  assert.equal(Array.from(html.matchAll(/(?:src|href)="(?:ui|commands)-/g)).length, 3);
});

test('removing an edited tab discards the pending entry before applying', () => {
  const removed = removeTabDraft([{ pos: 1440, val: 'left' }], 0);
  const applied = removed.tabPending ? mergeTab(removed.tabs, removed.tabDraft, removed.tabIndex) : removed.tabs;
  assert.deepEqual(applied, []);
  assert.equal(removed.tabIndex, -1);
});

test('prepared numbering remains visible after switching the bound level', () => {
  assert.equal(visibleListLevels(undefined, null, undefined), undefined);
  const selected = { id: 'list', levels: [{ listStart: 1 }] };
  const prepared = { id: 'list', level: 1, levels: [{ listStart: 3 }] };
  assert.equal(visibleListLevels(selected, null, prepared), prepared.levels);
  const edited = [{ ...visibleListLevels(selected, null, prepared)[0], markerBold: true }];
  assert.equal(visibleListLevels(selected, edited, prepared)[0].listStart, 3);
  assert.equal(visibleListLevels({ ...selected, id: 'another' }, null, prepared), selected.levels);
});

test('native style edits accept proven font properties without replacing the definition', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const applied = [];
  const text = { SetCaps: value => applied.push(['caps', value]), SetSpacing: value => applied.push(['tracking', value]) };
  const style = { GetType: () => 'paragraph', ToJSON: () => '{"styleId":"stable"}', GetTextPr: () => text, GetParaPr: () => ({}), SetTextPr: value => assert.equal(value, text) };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Amostra', styleChanges: { caps: true, tracking: 20 } } } });
  assert.equal(result.saved, true);
  assert.deepEqual(applied, [['caps', true], ['tracking', 20]]);
});

test('linked paragraph and native run styles accept text edits without replacing their identity or link', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  for (const type of ['paragraph', 'run']) {
    const definition = { styleId: 'same', link: 'paired', basedOn: 'base', next: 'next' };
    const text = { SetBold: value => { definition.bold = value; } };
    const style = { GetType: () => type, ToJSON: () => JSON.stringify(definition), GetTextPr: () => text, GetParaPr: () => ({}), SetTextPr: value => assert.equal(value, text) };
    const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Vinculado', styleChanges: { bold: true } } } });
    assert.equal(result.saved, true, result.error);
    assert.deepEqual(definition, { styleId: 'same', link: 'paired', basedOn: 'base', next: 'next', bold: true });
  }
});

test('native run styles still reject paragraph changes before mutation', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const style = { GetType: () => 'run', ToJSON: () => '{}', GetTextPr: () => { throw Error('Must not mutate'); } };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Caractere', styleChanges: { firstLine: 400 } } } });
  assert.match(result.error, /caractere/i);
});

test('the lightweight list preview formats roman and alphabetic markers', () => {
  assert.equal(previewCounter(3, 'lowerRoman'), 'iii');
  assert.equal(previewCounter(49, 'upperRoman'), 'XLIX');
  assert.equal(previewCounter(27, 'lowerLetter'), 'aa');
});

test('an outdated style snapshot is refused before editing', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const style = { GetType: () => 'paragraph', ToJSON: () => '{"styleId":"same","changed":true}', GetTextPr: () => { throw Error('Mutated stale definition'); } };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Teste', styleDefinition: '{"styleId":"same"}', styleChanges: { bold: true } } } });
  assert.match(result.error, /mudou/);
});

test('special tab leaders cannot be replaced by the simpler native tab setter', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const style = { GetType: () => 'paragraph', ToJSON: () => '{"pPr":{"tabs":[{"pos":1440,"val":"right","leader":"dot"}]}}', GetTextPr: () => { throw Error('Mutated special tabs'); } };
  const result = runInNewContext(`${source}\nwriteStyle()`, { Api: { GetDocument: () => ({ GetStyle: () => style }) }, Asc: { scope: { styleName: 'Teste', styleChanges: { tabs: [{ pos: 720, val: 'left' }] } } } });
  assert.match(result.error, /especiais/);
});

async function numberingCase({ decorated = false, changeFormat = false, stopRestart = false, alreadyNever = false } = {}) {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const originalLevels = Array.from({ length: 9 }, (unused, index) => ({ ilvl: index, numFmt: { val: 'decimal' }, lvlText: `%${index + 1}.`, lvlJc: 'left', suff: 'tab', pPr: { ind: { left: 720, firstLine: -360 } }, ...(decorated && index === 0 ? { rPr: { color: { r: 18, g: 52, b: 86 } } } : {}) }));
  const definition = JSON.stringify({ num: { num: { abstractNumId: 'abstract', lvlOverride: [] } }, abstractNum: { abstract: { lvl: originalLevels } } });
  if (alreadyNever) {
    originalLevels[1].restart = 0;
  }
  const currentDefinition = alreadyNever ? JSON.stringify({ num: { num: { abstractNumId: 'abstract', lvlOverride: [] } }, abstractNum: { abstract: { lvl: originalLevels } } }) : definition;
  const mutations = [];
  const numbering = { ToJSON: () => currentDefinition, GetLevel: index => ({ SetRestart: value => mutations.push([index, value]), SetCustomType: () => mutations.push('format'), LinkWithStyle: () => true }) };
  const nativeLevels = originalLevels.map((level, index) => ({ Restart: level.restart ?? -1, PStyle: index === 0 ? 'target' : undefined, GetPStyle() { return this.PStyle; }, SetPStyle(id) { this.PStyle = id; }, Copy() { return { ...this }; }, IsEqual(other) { return this.Restart === other.Restart && this.PStyle === other.PStyle; } }));
  numbering.Num = { GetId: () => 'num', GetLvl: index => nativeLevels[index], SetLvl: (copy, index) => { nativeLevels[index] = copy; mutations.push([index, copy.Restart]); } };
  const candidate = { GetNumbering: () => numbering, GetLevelIndex: () => 0 };
  const style = { GetName: () => 'Teste', GetType: () => 'paragraph', ToJSON: () => '{"styleId":"target"}', GetParaPr: () => ({ ParaPr: { NumPr: { NumId: 'num', Lvl: 0 } }, GetNumPr: () => candidate, SetNumPr() { this.ParaPr.NumPr = { NumId: 'num' }; return true; } }), SetParaPr() {}, GetTextPr: () => ({}) };
  const levels = originalLevels.map((level, index) => ({ listFormat: changeFormat && index === 0 ? 'lowerRoman' : 'decimal', listText: level.lvlText, listStart: 1, listLeft: 36, listHanging: 18, restart: index === 0 || stopRestart && index === 1 ? 'never' : 'parent', separator: 'tab', alignment: 'left', markerFont: 'inherit' }));
  const context = { AscBuilder: { ApiNumbering: function () { return numbering; } }, Api: { GetDocument: () => ({ Document: { GetNumbering: () => ({ GetNum: () => numbering.Num }) }, GetStyle: () => style, GetAllStyles: () => [style], GetAllParagraphs: () => [] }) }, Asc: { scope: { styleName: 'Teste', styleChanges: { numbering: { id: 'num', level: 0, baseline: currentDefinition, attachToStyle: false, ...(changeFormat ? { levels } : { levels: [], levelChanges: stopRestart ? [{ index: 1, restart: 0 }] : [] }) } } } } };
  const result = runInNewContext(`${source}\nwriteStyle()`, context);
  const read = JSON.parse(runInNewContext(`${source}\nreadNumbering()`, context));
  return { result, mutations, read };
}

test('number format changes cannot discard unexposed marker typography', async () => {
  const { result, mutations } = await numberingCase({ decorated: true, changeFormat: true });
  assert.match(result.error, /alterações explícitas/);
  assert.deepEqual(mutations, []);
});

test('an explicit restart delta stores native zero only in the selected level', async () => {
  const { result, mutations } = await numberingCase({ stopRestart: true });
  assert.equal(result.saved, true);
  assert.deepEqual(mutations, [[1, 0]]);
});

test('native JSON restart zero is read back as never without rewriting it', async () => {
  const { result, mutations, read } = await numberingCase({ alreadyNever: true, stopRestart: true });
  assert.equal(result.saved, true);
  assert.deepEqual(mutations, []);
  assert.equal(read.lists[0].levels[1].restart, 'never');
});

test('numbering dialog serializes one native list once across styles and paragraphs', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const definition = JSON.stringify({
    num: { list: { abstractNumId: 'abstract' } },
    abstractNum: { abstract: { lvl: Array.from({ length: 9 }, () => ({ numFmt: { val: 'decimal' }, lvlText: '%1.' })) } },
  });
  const Num = {}, serialization = [];
  const level = { GetLevelIndex: () => 0, GetNumbering: () => ({
    Num, ToJSON: () => { serialization.push(Num);return definition; },
  }) };
  const style = { GetName: () => 'Título fictício', GetType: () => 'paragraph', GetParaPr: () => ({ GetNumPr: () => level }) };
  const document = { GetStyle: () => style, GetAllStyles: () => [style],
    GetAllParagraphs: () => Array.from({ length: 1000 }, () => ({ GetNumbering: () => level })) };
  const data = JSON.parse(runInNewContext(`${source}\nreadNumbering(api, { styleName: 'Título fictício' })`, { api: { GetDocument: () => document } }));
  assert.equal(data.lists.length, 1);
  assert.equal(data.lists[0].definition, definition);
  assert.deepEqual(data.lists[0].bindings, [{ id: 'list', level: 0, name: 'Título fictício' }]);
  assert.deepEqual(data.current, { id: 'list', level: 0 });
  assert.equal(serialization.length, 1);
});

test('numbering reads the compiled inherited list and owner without assigning a binding to the child', async () => {
  const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
  const reference = (NumId, Lvl) => ({ NumId, Lvl, IsValid: () => NumId != null && NumId !== 0 && NumId !== '0' });
  const native = new Map();
  let owner = 'base', serializations = 0;
  const number = { GetLvl: () => ({ GetPStyle: () => owner }) };
  class ApiNumbering {
    constructor(Num) { this.Num = Num; }
    GetLevel(index) { return { GetLevelIndex: () => index, GetNumbering: () => this }; }
    ToJSON() {
      serializations++;
      return JSON.stringify({ num: { list: { abstractNumId: 'abstract' } }, abstractNum: { abstract: {
        lvl: Array.from({ length: 9 }, (_, index) => ({ numFmt: { val: 'decimal' }, lvlText: index ? '%1.%2.' : '%1.' })),
      } } });
    }
  }
  const wrappers = new Map();
  function style(id, name, ancestor, NumPr) {
    const properties = { NumPr };
    const Style = { ParaPr: properties, Get_Id: () => id, Get_Type: () => 1, GetBasedOn: () => ancestor, GetName: () => name };
    native.set(id, Style);
    wrappers.set(name, { Style, GetName: () => name, GetType: () => 'paragraph', GetParaPr: () => ({
      ParaPr: properties, GetNumPr: () => NumPr?.NumId === 'list' ? new ApiNumbering(number).GetLevel(NumPr.Lvl) : undefined,
    }) });
  }
  style('base', 'Base numerada', null, reference('list', 2));
  style('parent', 'Base intermediária', 'base');
  style('child', 'Filho', 'parent');
  style('local-level', 'Nível próprio', 'parent', reference(undefined, 4));
  style('suppressed', 'Suprimido', 'base', reference('0', 0));
  style('unrelated', 'Sem lista', null);
  const effective = new Map(['child', 'parent', 'base'].map(id => [id, reference('list', 2)]));
  effective.set('local-level', reference('list', 4));
  effective.set('suppressed', reference('0', 0));
  const doc = {
    Document: { GetNumbering: () => ({ GetNum: id => id === 'list' ? number : undefined }), GetStyles: () => ({
      Get_Pr: id => ({ ParaPr: { NumPr: effective.get(id) } }), Get: id => native.get(id),
    }) },
    GetStyle: name => wrappers.get(name), GetAllStyles: () => [...wrappers.values()], GetAllParagraphs: () => [],
  };
  const read = (styleName, options = {}) => {
    serializations = 0;
    const scope = { styleName, ...options };
    return JSON.parse(runInNewContext(source + '\nreadNumbering(api, scope)', { api: { GetDocument: () => doc }, scope, AscBuilder: { ApiNumbering } }));
  };
  const child = read('Filho');
  assert.deepEqual(child.current, { id: 'list', level: 2, inheritedFrom: 'Base numerada' });
  assert.deepEqual(child.lists[0].bindings, [{ id: 'list', level: 2, name: 'Base numerada' }]);
  assert.equal(serializations, 1);
  assert.deepEqual(read('Nível próprio').current, { id: 'list', level: 4, inheritedFrom: 'Base numerada' });
  assert.deepEqual(read('Base numerada').current, { id: 'list', level: 2 });
  assert.equal(read('Suprimido').current, null);
  assert.equal(read('Sem lista').current, null);
  assert.deepEqual(read('Sem lista', { base: 'Base intermediária' }).current, child.current);
  assert.equal(read('Filho', { base: 'Sem lista' }).current, null);
  assert.equal(read('Filho', { base: null }).current, null);
  assert.deepEqual(read('Estilo novo', { base: 'Base numerada', newStyle: true }).current, child.current);
  assert.deepEqual(read('Nível próprio', { base: 'Base numerada' }).current, { ...child.current, level: 4 });
  assert.equal(read('Suprimido', { base: 'Base numerada' }).current, null);
  owner = 'unrelated';
  assert.equal(read('Filho').current, null);
});

test('marker font heading follows the draft binding while explicit unlink still wins', async () => {
  const source = await readFile(new URL('../extensions/style-editor/ui/src/App.jsx', import.meta.url), 'utf8');
  const expression = source.match(/sd-marker-font-context">Nível \{editingLevel \+ 1\} · \{(.+?)\}<\/span>/)?.[1];
  assert.ok(expression, 'marker context heading must exist');
  const context = { snapshot: { id: 'normal', name: 'Normal' }, levelRead: { snapshot: { styles: [{ id: 'normal', name: 'Normal' }, { id: 'other', name: 'Outro' }] } }, draft: { numbering: { create: 'numbered', level: 0 } }, selectedLevel: 0, editingLevel: 0 };
  for (const [change, expected] of [[{}, 'Normal'], [{ levelDelta: { styleId: null } }, 'Sem estilo vinculado'], [{ levelDelta: { styleId: 'other' } }, 'Outro'], [{ editingLevel: 2 }, 'Sem estilo vinculado'], [{ draft: { numbering: {} }, levelRead: { snapshot: { ...context.levelRead.snapshot, boundStyleId: 'normal' } } }, 'Normal']]) {
    assert.equal(runInNewContext(expression, { ...context, levelDelta: undefined, ...change }), expected);
  }
});

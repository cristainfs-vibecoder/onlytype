import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../extensions/style-editor/plugin/commands.js', import.meta.url), 'utf8');
function fixture({ forced = false, type = 'paragraph' } = {}) {
  const calls = [], native = { Id: 'root', Next: 'next', qFormat: true, uiPriority: 99, hidden: true, semiHidden: false, unhideWhenUsed: true,
    Get_Id() { return this.Id; }, Get_Type: () => type === 'paragraph' ? 1 : 2,
    Set_Next(value) { calls.push(['next', value]); this.Next = value; }, SetQFormat(value) { calls.push(['gallery', value]); this.qFormat = value; }, SetUiPriority(value) { calls.push(['priority', value]); this.uiPriority = value; },
    Set_BasedOn(value) { calls.push(['base', value]); }, GetQFormat() { return this.qFormat; }, GetUiPriority() { return this.uiPriority; },
    IsExpressStyle() { return forced || this.qFormat === true; } };
  const next = { Id: 'next', Get_Id: () => 'next', Get_Type: () => 1, IsParagraphStyle: () => true };
  const character = { Id: 'character', Get_Id: () => 'character', Get_Type: () => 2, IsParagraphStyle: () => false };
  const wrapper = (value, name, kind) => ({ Style: value, GetName: () => name, GetType: () => kind, ToJSON: () => JSON.stringify({ styleId: value.Id }), GetTextPr: () => ({ TextPr: { Copy() { return this; } }, SetBold: value => calls.push(['bold', value]) }), GetParaPr: () => ({ ParaPr: {} }), SetTextPr: () => calls.push(['text']), SetName: () => true });
  const styles = [wrapper(native, 'Original', type), wrapper(next, 'Próximo', 'paragraph'), wrapper(character, 'Destaque', 'run')];
  const registry = { Default: forced ? { Header: 'root' } : {}, Get: id => ({ root: native, next, character })[id] };
  const doc = { Document: { GetStyles: () => registry }, GetAllStyles: () => styles, GetStyle: name => styles.find(style => style.GetName() === name) };
  const api = { GetDocument: () => doc };
  const run = (changes, preview = false) => runInNewContext(`${source}\nwriteStyle(${preview ? 'api, { styleName: "Original", styleChanges: changes, stylePreview: true }' : ''})`, { Api: api, api, changes, Asc: { scope: { styleName: 'Original', styleChanges: changes } } });
  return { native, calls, run };
}

test('gallery false, priority zero and next paragraph IDs commit only their native metadata', () => {
  const f = fixture(); const result = f.run({ styleMeta: { qFormat: false, uiPriority: 0, next: { self: true } } });
  assert.equal(result.saved, true, result.error);
  assert.deepEqual(f.calls, [['gallery', false], ['priority', 0], ['next', 'root']]);
  assert.equal(f.native.hidden, true); assert.equal(f.native.semiHidden, false); assert.equal(f.native.unhideWhenUsed, true);
});

test('metadata reset removes only the explicitly edited own fields', () => {
  const f = fixture(); const result = f.run({ styleMeta: { qFormat: null, uiPriority: null } });
  assert.equal(result.saved, true, result.error); assert.equal(f.native.qFormat, undefined); assert.equal(f.native.uiPriority, undefined);
  assert.equal(f.native.Next, 'next'); assert.equal(f.calls.length, 2);
});

test('all metadata and paragraph targets are validated before any native write', () => {
  for (const meta of [{ next: { id: 'missing' } }, { next: { id: 'character' } }, { next: { self: false } }, { qFormat: 1 }, { uiPriority: 1.5 }, { uiPriority: 2147483648 }, { uiPriority: -2147483649 }, { hidden: false }]) {
    const f = fixture(); assert.ok(f.run({ bold: true, styleMeta: meta }).error); assert.deepEqual(f.calls, []);
  }
  const character = fixture({ type: 'run' }); assert.ok(character.run({ styleMeta: { next: { id: 'next' } } }).error); assert.deepEqual(character.calls, []);
});

test('priority accepts the signed native codec boundaries and forced native gallery entries stay protected', () => {
  for (const priority of [-2147483648, 2147483647]) { const f = fixture(); assert.equal(f.run({ styleMeta: { uiPriority: priority } }).saved, true); assert.equal(f.native.uiPriority, priority); }
  const f = fixture({ forced: true }); assert.ok(f.run({ styleMeta: { qFormat: false, uiPriority: 10 } }).error); assert.deepEqual(f.calls, []);
});

test('preview prepares metadata without writing and a paragraph base can be removed natively', () => {
  const f = fixture(); const prepared = f.run({ styleMeta: { qFormat: false, uiPriority: 0, next: { id: 'next' } } }, true);
  assert.equal(prepared.prepared, true, prepared.error); assert.equal(prepared.styleMeta.qFormat, false); assert.equal(prepared.styleMeta.uiPriority, 0); assert.deepEqual(f.calls, []);
  const cleared = f.run({ base: null }); assert.equal(cleared.saved, true, cleared.error); assert.deepEqual(f.calls, [['base', undefined]]);
});

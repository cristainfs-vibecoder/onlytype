import test from 'node:test';
import assert from 'node:assert/strict';
import { excludeStyle } from '../extensions/style-editor/exclude-style.mjs';

function fixture({ builtin = false, name = 'Target', locked = false, type = 1 } = {}) {
  const events = [];
  const make = (id, type = 1) => ({ Id: id, Type: type, GetId() { return id; }, GetType() { return type; }, GetHidden() { return this.hidden; }, GetBasedOn() { return this.base; }, SetBasedOn(v) { this.base = v; }, GetNext() { return this.next; }, SetNext(v) { this.next = v; }, GetLink() { return this.link; }, SetLink(v) { this.link = v; }, SetHidden(v) { this.hidden = v; }, SetQFormat(v) { this.qFormat = v; }, SetSemiHidden(v) { this.semiHidden = v; }, SetUnhideWhenUsed(v) { this.unhide = v; } });
  const target = make(name, type), child = make('Child'); child.base = name; child.next = name; child.link = name;
  const styles = { Style: { Normal: make('Normal'), Char: make('Char', 4), [name]: target, Child: child }, GetStyleIdByName: n => n in styles.Style ? n : null, Get: id => styles.Style[id], GetDefaultParagraph: () => 'Normal', GetDefaultCharacter: () => 'Char', GetRelatedStyles: () => [child], Remove: id => { delete styles.Style[id]; events.push('remove'); }, Update_Interface: () => events.push('styles') };
  const run = { Pr: { RStyle: name, Italic: true }, SetRStyle(v) { this.Pr.RStyle = v; } };
  const p = { TextPr: { Value: {} }, Pr: { PStyle: name, Ind: 10 }, Style_Remove() { this.Pr.PStyle = undefined; }, CheckRunContent(cb) { cb(run); } };
  const abstract = { GetLvl: () => ({ GetPStyle: () => name }), SetLvlPStyle: (i, id) => events.push(['numbering', i, id]) };
  const doc = { GetStyles: () => styles, CanEdit: () => true, Document_Is_SelectionLocked: () => locked, StartAction: () => events.push('start'), CheckActionLock: () => events.push('checkLock'), CancelAction: () => events.push('cancel'), GetGlossaryDocument: () => ({ DocParts: {} }), FinalizeAction: () => events.push('end'), Recalculate: () => events.push('recalc'), UpdateInterface: () => events.push('interface'), GetAllParagraphs: () => [p], GetNumbering: () => ({ AbstractNum: { a: abstract } }) };
  const host = { Asc: { editor: { WordControl: { m_oLogicDocument: doc } } }, AscWord: { styletype_Paragraph: 1, styletype_Character: 4, getDefaultStyleObject: n => builtin && n === name ? {} : null }, AscCommon: { changestype_Document_Styles: 1 }, AscDFH: { historydescription_Document_RemoveStyle: 2 } };
  return { host, styles, target, child, p, run, events };
}

test('delete removes custom style, replaces occurrences and references, preserving direct formatting', () => {
  const f = fixture();
  assert.equal(excludeStyle(f.host, 'Target', true), true);
  assert.deepEqual(f.events, []);
  assert.equal(excludeStyle(f.host, 'Target'), true);
  assert.equal(f.styles.Style.Target, undefined);
  assert.equal(f.p.Pr.PStyle, undefined);
  assert.equal(f.run.Pr.RStyle, undefined);
  assert.equal(f.p.Pr.Ind, 10); assert.equal(f.run.Pr.Italic, true);
  assert.equal(f.child.base, 'Normal'); assert.equal(f.child.next, 'Normal'); assert.equal(f.child.link, undefined);
  assert.equal(f.events.filter(Array.isArray).length, 9);
  assert.equal(f.events[0], 'start'); assert.equal(f.events.at(-1), 'end');
  assert.equal(f.events.filter(x => x === 'start').length, 1);
});

test('builtins use persistent native visibility without deleting required definitions', () => {
  const f = fixture({ builtin: true });
  excludeStyle(f.host, 'Target');
  assert.equal(f.styles.Style.Target, f.target);
  assert.equal(f.target.hidden, true); assert.equal(f.target.qFormat, false);
  assert.equal(f.target.semiHidden, true); assert.equal(f.target.unhide, false);
  assert.equal(f.p.Pr.PStyle, undefined);
});

test('fallbacks, absent styles, permissions and locks never create a history action', () => {
  for (const [options, name] of [[{}, 'Normal'], [{}, 'Char'], [{}, 'missing'], [{ locked: true }, 'Target']]) {
    const f = fixture(options); assert.equal(excludeStyle(f.host, name), false); assert.deepEqual(f.events, []);
  }
});

test('native character type is 4 and its occurrences can be deleted', () => {
  const f = fixture({ type: 4 });
  assert.equal(excludeStyle(f.host, 'Target', true), true);
  assert.equal(excludeStyle(f.host, 'Target'), true);
  assert.equal(f.run.Pr.RStyle, undefined);
});

test('hiding a builtin retains reciprocal links to its character partner', () => {
  const f = fixture({ builtin: true }); f.target.link = 'Child';
  excludeStyle(f.host, 'Target');
  assert.equal(f.target.link, 'Child'); assert.equal(f.child.link, 'Target');
});


test('children of custom styles retain the valid ancestor instead of losing the whole chain', () => {
  const f = fixture(); f.target.base = 'Ancestor';
  f.styles.Style.Ancestor = { GetId: () => 'Ancestor', GetType: () => 1 };
  excludeStyle(f.host, 'Target'); assert.equal(f.child.base, 'Ancestor');
});

test('a failure cancels the native action before finalizing', () => {
  const f = fixture(); const doc = f.host.Asc.editor.WordControl.m_oLogicDocument;
  doc.GetNumbering = () => { throw Error('injected'); };
  assert.throws(() => excludeStyle(f.host, 'Target'), /injected/);
  assert.ok(f.events.includes('checkLock'));
  assert.deepEqual(f.events.slice(-2), ['cancel', 'end']);
});

test('numbering and table styles cannot enter the paragraph and character delete command', () => {
  for (const type of [2, 3]) { const f = fixture({ type }); assert.equal(excludeStyle(f.host, 'Target'), false); assert.deepEqual(f.events, []); }
});


test('paragraph marks and previous tracked properties are cleared through native setters', () => {
  const f = fixture();
  f.p.TextPr.Value.RStyle = 'Target'; f.p.TextPr.SetRStyle = v => { f.p.TextPr.Value.RStyle = v; };
  f.p.Pr.PrChange = { PStyle: 'Target' }; f.p.SetPStyleToPrChange = v => { f.p.Pr.PrChange.PStyle = v; };
  f.run.Pr.PrChange = { RStyle: 'Target', Bold: true, Copy() { return { RStyle: this.RStyle, Bold: true }; } };
  f.run.SetPrChange = v => { f.run.Pr.PrChange = v; };
  excludeStyle(f.host, 'Target');
  assert.equal(f.p.TextPr.Value.RStyle, undefined);
  assert.equal(f.p.Pr.PrChange.PStyle, undefined);
  assert.equal(f.run.Pr.PrChange.RStyle, undefined);
  assert.equal(f.run.Pr.PrChange.Bold, true);
});

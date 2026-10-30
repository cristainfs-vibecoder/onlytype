import test from 'node:test';
import assert from 'node:assert/strict';
import { readNativeSceneStyle } from '../extensions/style-editor/ui/src/native-scene-style.js';

test('draft reads use the scene compiler, context and defaults without invoking the live effective getter', () => {
  const calls = [];
  const native = (id, name, size) => ({ Get_Id: () => id, Get_Name: () => name, Get_Type: () => 1, size });
  const original = native('root', 'Original', 10), edited = native('root', 'Draft', 18), context = native('context', 'Context', 12);
  const wrapper = style => ({ Style: style, GetName() { return this.Style.Get_Name(); }, GetEffectiveTextPr() { throw Error('Live document getter was called'); } });
  const live = { GetAllStyles: () => [wrapper(original), wrapper(context)], GetDefaultTextPr() { return this.Document.defaults; } };
  const scene = { styleId: 'root', owner: { defaults: 'scene defaults' }, styles: { Get: id => id === 'root' ? edited : context, Get_Pr(id) { calls.push(id); return { TextPr: { Copy: () => ({ size: id === 'root' ? edited.size : context.size }) } }; } } };
  const host = { AscBuilder: { Word: { Api: { GetDocument: () => live, CreateTextPr: () => ({}) } } }, AscWord: { ContextualParagraphSpacing: { enabled(owner, id) { assert.equal(owner, scene.owner); return id === 'root'; } }, ContextualFirstLine: { enabled(owner, id) { assert.equal(owner, scene.owner); return id === 'root'; } } } };
  const read = (api, scope) => {
    const document = api.GetDocument(), style = document.GetStyle(scope.styleName);
    assert.equal(document.Document, scene.owner);
    assert.equal(document.GetDefaultTextPr(), 'scene defaults');
    assert.equal(document.GetStyle('Draft').Style, edited);
    assert.equal(document.GetAllStyles().length, 2);
    return JSON.stringify({ size: style.GetEffectiveTextPr().TextPr.size, contextSize: document.GetCurrentParagraph().GetStyle().GetEffectiveTextPr().TextPr.size, rule: style.GetNoIndentAfter(), spacing: style.GetNoSpacingAfter() });
  };
  assert.deepEqual(readNativeSceneStyle(host, scene, read, 'context'), { size: 18, contextSize: 12, rule: true, spacing: true });
  assert.deepEqual(calls, ['root', 'context']);
  assert.equal(original.size, 10);
});

test('an unreadable native draft surfaces an error instead of returning a partial snapshot', () => {
  const wrapper = { Style: { Get_Id: () => 'root' } };
  const host = { AscBuilder: { Word: { Api: { GetDocument: () => ({ GetAllStyles: () => [wrapper] }) } } } };
  const scene = { styleId: 'root', styles: { Get: () => wrapper.Style } };
  assert.throws(() => readNativeSceneStyle(host, scene, () => ({ error: 'Native cycle' }), 'root'), /Native cycle/);
});

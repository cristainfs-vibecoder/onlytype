import test from 'node:test';
import assert from 'node:assert/strict';
import { readNativeSceneStyle } from '../extensions/style-editor/ui/src/native-scene-style.js';

test('draft reads use the scene compiler, context and defaults without invoking the live effective getter', () => {
  const calls = [];
  const native = (id, name, size) => ({ Get_Id: () => id, Get_Name: () => name, Get_Type: () => 1, size });
  const original = native('root', 'Original', 10), edited = native('root', 'Draft', 18), context = native('context', 'Context', 12);
  const wrapper = style => ({ Style: style, GetName() { return this.Style.Get_Name(); }, GetEffectiveTextPr() { throw Error('Live document getter was called'); } });
  const live = { GetAllStyles: () => [wrapper(original), wrapper(context)], GetDefaultTextPr() { return this.Document.defaults; } };
  const scene = { styleId: 'root', owner: { defaults: 'scene defaults' }, styles: { Get: id => id === 'root' ? edited : id === 'context' ? context : undefined, Get_Pr(id) { calls.push(id); return { TextPr: { Copy: () => ({ size: id === 'root' ? edited.size : context.size }) } }; } } };
  const host = { AscBuilder: { ApiStyle: function(native) { return wrapper(native); }, Word: { Api: { GetDocument: () => live, CreateTextPr: () => ({}) } } }, AscWord: { ContextualParagraphSpacing: { enabled(owner, id) { assert.equal(owner, scene.owner); return id === 'root'; } }, ContextualFirstLine: { enabled(owner, id) { assert.equal(owner, scene.owner); return id === 'root'; } } } };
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
  const host = { AscBuilder: { ApiStyle: function(native) { return {Style:native}; }, Word: { Api: { GetDocument: () => ({}) } } } };
  const scene = { styleId: 'root', styles: { Get: () => wrapper.Style } };
  assert.throws(() => readNativeSceneStyle(host, scene, () => ({ error: 'Native cycle' }), 'root'), /Native cycle/);
});

test('draft DTO reads only the edited style, its BasedOn and Link graph and paragraph context regardless of catalog size', () => {
  const reads=[], wrapped=[];
  const all = new Map(Array.from({length:500},(_,i)=>['unused'+i,{Id:'unused'+i}]));
  for (const [Id,BasedOn,Link] of [['root','base','linked'],['base',undefined,undefined],['linked','base','root'],['context','base',undefined]]) {
    all.set(Id,{Id,BasedOn,Link,Get_Id(){return this.Id;},Get_Name(){return this.Id;},Get_Type:()=>1});
  }
  const live={GetAllStyles(){throw Error('Unexpected catalog enumeration');}};
  const host={AscBuilder:{ApiStyle:function(native){wrapped.push(native.Id);return {Style:native,GetName:()=>native.Id};},Word:{Api:{GetDocument:()=>live,CreateTextPr:()=>({})}}},AscWord:{}};
  const scene={styleId:'root',owner:{},styles:{Get(id){reads.push(id);return all.get(id);},Get_Pr:()=>({TextPr:{Copy:()=>({})}})}};
  const result=readNativeSceneStyle(host,scene,(api)=>({ids:api.GetDocument().GetAllStyles().map(style=>style.Style.Id)}),'context');
  assert.deepEqual(new Set(result.ids),new Set(['root','base','linked','context']));
  assert.equal(wrapped.length,4); assert.ok(reads.length<=8);
});

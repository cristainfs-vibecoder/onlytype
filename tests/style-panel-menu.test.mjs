import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const moduleURL = new URL('../extensions/style-editor/ui/src/native-style-menu.js', import.meta.url);
function nativeHost({ defaults = ['Heading 1'], changed = ['Heading 1'], custom = ['Custom'], canEdit = true, locked = false, paragraph = true, paragraphs = [] } = {}) {
  const calls = [];
  const view = { mode: { canEditStyles: canEdit }, listStyles: { isDisabled: () => locked },
    onStyleMenuUpdate: item => calls.push(['update', item.styleTitle]),
    onStyleMenuDelete: item => calls.push(['remove', item.styleTitle]),
    onStyleMenuRestoreAll: () => calls.push(['restoreAll']),
    onStyleMenuDeleteAll: () => calls.push(['deleteAll']) };
  const nativeStyles = { GetStyleIdByName: name => name, Get: name => ({ GetHidden: () => null, GetType: () => /Emphasis|Char/.test(name) ? 4 : 1 }), GetDefaultParagraph: () => 'Normal', Get_Default_ParaList: () => 'List', GetDefaultCharacter: () => 'Default Paragraph Font', GetDefaultFootnoteReference: () => 'Footnote reference', GetDefaultEndnoteReference: () => 'Endnote reference' };
  const host = { AscCommon: { changestype_None:0, changestype_2_ElementsArray_and_Type:1, changestype_Paragraph_Properties:2 }, AscWord: { styletype_Paragraph: 1, styletype_Character: 4 }, Asc: { editor: {
    WordControl: { m_oLogicDocument: { CanEdit: () => true, GetStyles: () => nativeStyles, GetAllParagraphs: options => {
      assert.deepEqual(options, { All: true }); return paragraphs;
    } } },
    asc_IsStyleDefault: name => defaults.includes(name), asc_IsDefaultStyleChanged: name => changed.includes(name),
    getSelectedElements: () => paragraph ? [{ get_ObjectType: () => 7 }] : []
  }, c_oAscTypeSelectElement: { Paragraph: 7 } },
  DE: { getController: () => ({ getView: () => view }) },
  styles: { get_MergedStyles: () => [...defaults, ...custom].map(name => ({ get_Name: () => name })) } };
  return { host, calls };
}

test('sidebar actions use the native handlers and the clicked style name', async () => {
  const { styleMenuActions } = await import(moduleURL);
  const { host, calls } = nativeHost();
  const actions = styleMenuActions(host, { name: 'Heading 1', type: 'paragraph' });
  assert.deepEqual(actions.map(action => action.id), ['update', 'clearDirect', 'resetToStyle', 'delete', 'restore', 'restoreAll']);
  assert.equal(actions.find(action => action.id === 'delete').disabled, false);
  actions.filter(action => ['update', 'restore', 'restoreAll'].includes(action.id)).forEach(action => action.run());
  assert.deepEqual(calls, [['update', 'Heading 1'], ['remove', 'Heading 1'], ['restoreAll']]);
});

test('custom styles offer native deletion and default restore is disabled when unchanged', async () => {
  const { styleMenuActions } = await import(moduleURL);
  const { host, calls } = nativeHost({ changed: [] });
  const actions = styleMenuActions(host, { name: 'Custom', type: 'paragraph' });
  assert.equal(actions.find(action => action.id === 'delete').label, 'Excluir estilo');
  actions.find(action => action.id === 'deleteAll').run();
  assert.deepEqual(calls, [['deleteAll']]);
  const defaults = styleMenuActions(host, { name: 'Heading 1', type: 'paragraph' });
  assert.equal(defaults.find(action => action.id === 'restore').disabled, true);
  assert.equal(defaults.find(action => action.id === 'restoreAll').disabled, true);
});

test('native permission and selection restrictions remain and runs never use paragraph update', async () => {
  const { styleMenuActions } = await import(moduleURL);
  assert.deepEqual(styleMenuActions(nativeHost({ canEdit: false }).host, { name: 'Heading 1', type: 'paragraph' }), []);
  assert.deepEqual(styleMenuActions(nativeHost({ locked: true }).host, { name: 'Heading 1', type: 'paragraph' }), []);
  const actions = styleMenuActions(nativeHost({ paragraph: false }).host, { name: 'Heading 1', type: 'paragraph' });
  assert.equal(actions.find(action => action.id === 'update').disabled, true);
  const runs = styleMenuActions(nativeHost().host, { name: 'Emphasis', type: 'character' });
  assert.deepEqual(runs.map(action => action.id), ['clearDirect', 'resetToStyle', 'delete']);
  assert.equal(runs.some(action => action.id === 'update'), false);
  assert.equal(runs.find(action => action.id === 'delete').disabled, false);
  assert.equal(styleMenuActions(nativeHost().host, { name: 'Normal', type: 'paragraph' }).find(action => action.id === 'delete').disabled, true);
  assert.equal(runs.some(action => ['restoreAll', 'deleteAll'].includes(action.id)), false);
  const hidden = styleMenuActions(nativeHost().host, { name: 'Outside gallery', type: 'paragraph' });
  assert.deepEqual(hidden.map(action => action.id), ['update', 'clearDirect', 'resetToStyle', 'delete']);
});

test('both reset actions show the occurrence count and are disabled when it is zero', async () => {
  const { styleMenuActions } = await import(moduleURL);
  for (const type of ['paragraph', 'character']) {
    for (const count of [0, 1, 3]) {
      const name = type === 'paragraph' ? 'Heading 1' : 'Emphasis';
      const paragraphs = Array.from({ length: count }, () => ({ GetReviewType: () => 0, Pr: { PStyle: name }, TextPr: { Value: {} },
        CheckRunContent(cb) { cb({ GetReviewType: () => 0, Pr: { RStyle: name } }); } }));
      const { host } = nativeHost({ paragraphs });
      const actions = styleMenuActions(host, { name, type });
      for (const [id, label] of [['clearDirect', 'Remover formatação direta'], ['resetToStyle', 'Redefinir para o estilo']]) {
        const action = actions.find(action => action.id === id);
        assert.equal(action.label, count ? `${label} (${count})` : label);
        assert.equal(action.disabled, count === 0);
      }
    }
  }
});

test('closing the menu to execute an action leaves occurrence traversal to the reset itself', async () => {
  const { styleMenuActions } = await import(moduleURL);
  const { host, calls } = nativeHost();
  const style = { name: 'Heading 1', type: 'paragraph' };
  const document = host.Asc.editor.WordControl.m_oLogicDocument;
  let traversals = 0;
  document.GetAllParagraphs = () => { traversals++; return []; };
  document.Document_Is_SelectionLocked = (kind,data) => { void data.Elements; return false; };
  styleMenuActions(host, style);
  assert.equal(traversals, 1);
  const actions = styleMenuActions(host, style, { forExecution: true });
  actions.find(action => action.id === 'update').run();
  assert.deepEqual(calls, [['update', style.name]]);
  assert.equal(traversals, 1);
  const reset = actions.find(action => action.id === 'resetToStyle');
  assert.equal(reset.disabled, false);
  assert.equal(reset.run(), null, 'if occurrences disappeared after opening, the action is a no-op');
  assert.equal(traversals, 2);
});

test('clearDirect runs the default mode and resetToStyle runs the all mode', async () => {
  const { styleMenuActions } = await import(moduleURL);
  for (const [id, all] of [['clearDirect', false], ['resetToStyle', true]]) {
    const events = [];
    const run = { GetReviewType: () => 0, Content: [], Pr: { RStyle: 'Emphasis' },
      Clear_TextFormatting(...args) { events.push(['clear', ...args]); this.Pr = {}; },
      Set_RStyle(style) { events.push(['style', style]); this.Pr.RStyle = style; } };
    const p = { GetReviewType: () => 0, Pr: { PStyle: 'Normal' }, TextPr: { Value: {} }, CheckRunContent(cb) { cb(run); } };
    const { host } = nativeHost({ paragraphs: [p] });
    host.AscCommon = { changestype_None: 0, changestype_2_ElementsArray_and_Type: 1, changestype_Paragraph_Properties: 2 };
    host.AscDFH = { historydescription_Document_ClearFormatting: 3 };
    Object.assign(host.Asc.editor.WordControl.m_oLogicDocument, {
      Document_Is_SelectionLocked: (kind,data) => { void data.Elements; return false; }, StartAction() {}, CancelAction() {},
      FinalizeAction: () => true, Recalculate() {}, UpdateInterface() {}
    });
    const action = styleMenuActions(host, { name: 'Emphasis', type: 'character' }).find(action => action.id === id);
    assert.equal(action.disabled, false);
    action.run();
    assert.deepEqual(events, [['clear', null, all], ['style', 'Emphasis']]);
    assert.deepEqual(run.Pr, { RStyle: 'Emphasis' });
  }
});

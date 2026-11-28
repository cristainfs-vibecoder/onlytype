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
  const nativeStyles = { GetStyleIdByName: name => name, Get: name => ({ GetHidden: () => null, GetType: () => /Emphasis|Char/.test(name) ? 4 : 1 }), GetDefaultParagraph: () => 'Normal', Get_Default_ParaList: () => 'List', GetDefaultCharacter: () => 'Default Paragraph Font' };
  const host = { AscWord: { styletype_Paragraph: 1, styletype_Character: 4 }, Asc: { editor: {
    WordControl: { m_oLogicDocument: { CanEdit: () => true, GetStyles: () => nativeStyles, GetAllParagraphs: options => {
      assert.deepEqual(options, { All: true, DoNotAddRemoved: true }); return paragraphs;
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
  assert.deepEqual(actions.map(action => action.id), ['update', 'clearDirect', 'delete', 'restore', 'restoreAll']);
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
  assert.deepEqual(runs.map(action => action.id), ['clearDirect', 'delete']);
  assert.equal(runs.some(action => action.id === 'update'), false);
  assert.equal(runs.find(action => action.id === 'delete').disabled, false);
  assert.equal(styleMenuActions(nativeHost().host, { name: 'Normal', type: 'paragraph' }).find(action => action.id === 'delete').disabled, true);
  assert.equal(runs.some(action => ['restoreAll', 'deleteAll'].includes(action.id)), false);
  const hidden = styleMenuActions(nativeHost().host, { name: 'Outside gallery', type: 'paragraph' });
  assert.deepEqual(hidden.map(action => action.id), ['update', 'clearDirect', 'delete']);
});

test('clear direct formatting labels and availability reflect the occurrence count', async () => {
  const { styleMenuActions } = await import(moduleURL);
  for (const type of ['paragraph', 'character']) {
    for (const [count, label] of [[0, 'Remover formatação direta'], [1, 'Remover formatação direta da ocorrência'], [3, 'Remover formatação direta das 3 ocorrências']]) {
      const name = type === 'paragraph' ? 'Heading 1' : 'Emphasis';
      const paragraphs = Array.from({ length: count }, () => ({ Pr: { PStyle: name }, TextPr: { Value: {} },
        CheckRunContent(cb) { cb({ Pr: { RStyle: name } }); } }));
      const { host } = nativeHost({ paragraphs });
      const action = styleMenuActions(host, { name, type }).find(action => action.id === 'clearDirect');
      assert.equal(action.label, label);
      assert.equal(action.disabled, count === 0);
    }
  }
});

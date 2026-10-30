import test from 'node:test';
import assert from 'node:assert/strict';
import { installPanelHeader } from '../extensions/style-editor/ui/src/panel-header.js';

test('Novo estilo uses the installed native window header and removes its action on cleanup', () => {
  const calls = [], events = new Map();
  let created = 0;
  const plugin = { guid: 'panel-guid', executeMethod: (method, args) => calls.push([method, args]), attachEditorEvent: (id, action) => events.set(id, action), detachEditorEvent: id => events.delete(id) };
  const header = installPanelHeader(plugin, 'panel-frame', () => created++);
  const [method, [request]] = calls[0];
  assert.equal(method, 'AddWindowHeaderItem');
  assert.equal(request.guid, 'panel-guid');
  assert.equal(request.frames[0].id, 'panel-frame');
  assert.deepEqual(request.frames[0].items[0], { id: 'style-panel-new', type: 'button', text: 'Novo estilo', hint: 'Novo estilo', align: 'right', disabled: false });
  events.get('onWindowHeaderMenuClick')('style-panel-new');
  assert.equal(created, 1);
  header.setDisabled(true);
  assert.equal(calls.at(-1)[0], 'UpdateWindowHeaderItem');
  assert.equal(calls.at(-1)[1][0].frames[0].items[0].disabled, true);
  events.get('onWindowHeaderMenuClick')('style-panel-new');
  assert.equal(created, 1, 'A disabled header must not open the dialog');
  header.destroy();
  assert.equal(calls.at(-1)[1][0].frames[0].items[0].removed, true);
  assert.equal(events.has('onWindowHeaderMenuClick'), false, 'Cleanup must release the native subscription');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';

test('the optional gallery entry launches the official plugin with the clicked style, not the selection', async () => {
  const { patchView, patchController } = await import('../extensions/style-editor/menu-patch.mjs');
  const view = `var me = this; this.styleMenu = { items: [
                                editStyleMenuUpdate,
                                editStyleMenuRestore,
                                editStyleMenuDelete,
                                editStyleMenuRestoreAll,
                                editStyleMenuDeleteAll
                            ] };`;
  const items = Array.from({ length: 5 }, () => ({}));
  let launched;
  let options;
  const toolbar = { api: { setPluginsOptions: value => { options = value; }, asc_pluginRun: (...args) => { launched = args; } } };
  runInNewContext(`(function(){${patchView(view)}}).call(toolbar)`, {
    toolbar, editStyleMenuUpdate: items[0], editStyleMenuRestore: items[1], editStyleMenuDelete: items[2], editStyleMenuRestoreAll: items[3], editStyleMenuDeleteAll: items[4],
    Common: { UI: { MenuItem: class { constructor(options) { Object.assign(this, options); } on(event, callback) { this.click = callback; return this; } } } }
  });
  assert.equal(toolbar.styleMenu.items.length, 7);
  toolbar.styleMenu.items[6].setVisible = () => {};
  toolbar.styleMenu.items[6].setDisabled = () => {};
  const item = toolbar.styleMenu.items[5];
  let visible;
  item.setVisible = value => { visible = value; };
  const controller = { toolbar,
    getApplication: () => ({ getController: () => ({ configPlugins: { config: { options: { all: { preserved: true } }, pluginsData: ['http://local/sdkjs-plugins/local-style-editor/config.json'] } } }) }) };
  const handler = patchController(`var menu = this.toolbar.styleMenu;
if(record) { var isDefault = false; menu.items[1].setVisible(!isDefault); for(var index in menu.items) menu.items[index].styleTitle = record.get('title'); }
function init() {
            var arr = [];
            var mainController;
                arr.push({
                    imageUrl: style.asc_getImage(),
                });
}`);
  toolbar.styleMenu.items[1].setVisible = () => {};
  const record = { get: () => 'Título escolhido' };
  runInNewContext(`(function(record){${handler}}).call(controller,record)`, { controller, record, window: {} });
  assert.equal(visible, true);
  item.click(item);
  assert.equal(launched[1], 0);
  assert.equal(launched[2], '');
  assert.equal(options[launched[0]].styleName, 'Título escolhido');
  assert.equal(options.all.preserved, true);
  runInNewContext(`(function(record){${handler}}).call(controller,undefined)`, { controller, window: {} });
  assert.equal(visible, false);
  controller.getApplication = () => ({ getController: () => ({ configPlugins: {} }) });
  runInNewContext(`(function(record){${handler}}).call(controller,record)`, { controller, record, window: {} });
  assert.equal(visible, false);
});

test('an incompatible native source is rejected rather than patched approximately', async () => {
  const { patchView, patchController } = await import('../extensions/style-editor/menu-patch.mjs');
  assert.throws(() => patchView('different native source'), /incompatível/);
  assert.throws(() => patchController('different native source'), /incompatível/);
});

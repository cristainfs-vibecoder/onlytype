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
  const launches = [], requests = [];
  let running = false;
  const pluginManager = {
    isRunned: () => running,
    onPluginEvent2: (...args) => { requests.push(args); },
  };
  const toolbar = { api: { asc_pluginRun: (...args) => { launches.push(args); running = true; } } };
  runInNewContext(`(function(){${patchView(view)}}).call(toolbar)`, {
    toolbar, window: { g_asc_plugins: pluginManager }, editStyleMenuUpdate: items[0], editStyleMenuRestore: items[1], editStyleMenuDelete: items[2], editStyleMenuRestoreAll: items[3], editStyleMenuDeleteAll: items[4],
    Common: { UI: { MenuItem: class { constructor(options) { Object.assign(this, options); } on(event, callback) { this.click = callback; return this; } } } }
  });
  assert.equal(toolbar.styleMenu.items.length, 7);
  toolbar.styleMenu.items[6].setVisible = () => {};
  toolbar.styleMenu.items[6].setDisabled = () => {};
  const item = toolbar.styleMenu.items[5];
  let visible;
  item.setVisible = value => { visible = value; };
  const guid = 'asc.{719DD606-10FA-46D6-B135-547E263415B9}';
  const config = { options: { [guid]: { gallery: true } }, pluginsData: ['http://local/sdkjs-plugins/local-style-editor/config.json'] };
  const controller = { toolbar,
    getApplication: () => ({ getController: () => ({ configPlugins: { config } }) }) };
  const handler = patchController(`var menu = this.toolbar.styleMenu;
if(record) { var isDefault = false; menu.items[1].setVisible(!isDefault); for(var index in menu.items) menu.items[index].styleTitle = record.get('title'); }
function init() {
            var arr = [];
            var mainController;
                arr.push({
                    imageUrl: style.asc_getImage(),
                });
                listStyles.fillComboView((styleRec) ? styleRec : listStyles.menuPicker.store.at(0), true);
                Common.NotificationCenter.trigger('edit:complete', this);
}`);
  toolbar.styleMenu.items[1].setVisible = () => {};
  const record = { get: () => 'Título escolhido' };
  runInNewContext(`(function(record){${handler}}).call(controller,record)`, { controller, record, window: {} });
  assert.equal(visible, true);
  item.click(item);
  item.styleTitle = 'Outro estilo';
  item.click(item);
  assert.deepEqual(launches, [[guid, 0, '']], 'A galeria não pode fechar o painel ao pedir outra edição');
  assert.deepEqual(requests.map(([event, name, targets]) => [event, name, Object.keys(targets)]), [
    ['onAdvancedEditStyle', 'Título escolhido', [guid]],
    ['onAdvancedEditStyle', 'Outro estilo', [guid]],
  ]);
  config.options[guid].gallery = false;
  runInNewContext(`(function(record){${handler}}).call(controller,record)`, { controller, record, window: {} });
  assert.equal(visible, false);
  runInNewContext(`(function(record){${handler}}).call(controller,undefined)`, { controller, window: {} });
  assert.equal(visible, false);
  controller.getApplication = () => ({ getController: () => ({ configPlugins: {} }) });
  runInNewContext(`(function(record){${handler}}).call(controller,record)`, { controller, record, window: {} });
  assert.equal(visible, false);
});

test('an incompatible native source is rejected rather than patched approximately', async () => {
  const { patchView, patchController } = await import('../extensions/style-editor/menu-patch.mjs');
  assert.throws(() => patchView('different native source'), /Incompatible/);
  assert.throws(() => patchController('different native source'), /Incompatible/);
});

test('native preview refresh keeps modal keyboard ownership and preserves normal gallery focus', async () => {
  const { readFile } = await import('node:fs/promises');
  const { patchController } = await import('../extensions/style-editor/menu-patch.mjs');
  const source = await readFile(new URL('./fixtures/native-style-gallery.js', import.meta.url), 'utf8');
  for (const visible of [true, false]) {
    const events = [], fills = [];
    const store = { length: 0, rows: [], reset(rows) { this.rows = rows; this.length = rows.length; }, at(index) { return this.rows[index]; } };
    const window = {};
    const controller = runInNewContext(patchController(source), { window,
      _: { each: (items, callback) => items.forEach(callback) },
      Common: { enumLock: { noStyles: 'styles' }, Utils: { ModalWindow: { isVisible: () => visible } }, UI: { getId: () => 'preview' }, NotificationCenter: { trigger: (...args) => events.push(args) } },
    });
    controller.toolbar = { lockToolbar() {}, listStyles: { rendered: true, menuPicker: { store }, fillComboView: (...args) => fills.push(args) } };
    controller._state = {};
    controller.api = { WordControl: { m_oLogicDocument: { GetStyles: () => ({ GetStyleIdByName: name => name, Get: () => ({ GetHidden: () => false }) }) } } };
    controller.getApplication = () => ({ getController: () => ({ translationTable: {} }) });
    controller._onInitEditorStyles({ get_MergedStyles: () => [{ get_Name: () => 'Destaque', asc_getImage: () => 'image' }] });
    assert.equal(fills.length, 1, 'As prévias continuam atualizando com o modal aberto');
    assert.equal(window.styles_loaded, true);
    assert.equal(store.rows[0].title, 'Destaque');
    assert.equal(events.length, visible ? 0 : 1, 'Atualizar prévias não pode devolver o teclado ao documento com modal aberto');
    if (!visible) assert.equal(events[0][0], 'edit:complete');
  }
});

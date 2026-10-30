// Window header extension API, verified in the installed SDK 10.0.0-169.
export function installPanelHeader(plugin, frameId, onCreate) {
  const id = 'style-panel-new';
  let disabled = false;
  let disposed = false;
  const update = (method, item) => plugin.executeMethod(method, [{ guid: plugin.guid, frames: [{ id: frameId, items: [{ id, ...item }] }] }]);
  plugin.attachEditorEvent('onWindowHeaderMenuClick', item => { if (item === id && !disabled && !disposed) onCreate(); });
  update('AddWindowHeaderItem', { type: 'button', text: 'Novo estilo', hint: 'Novo estilo', align: 'right', disabled });
  return {
    setDisabled(value) { disabled = value; update('UpdateWindowHeaderItem', { disabled }); },
    destroy() {
      disposed = true;
      update('UpdateWindowHeaderItem', { removed: true });
      plugin.detachEditorEvent('onWindowHeaderMenuClick');
    },
  };
}

export const guid = 'asc.{719DD606-10FA-46D6-B135-547E263415B9}';
export const version = '10.0.0-169';
export const hashes = {
  view: 'b404ca12a23d924f3f32ed515f181815470188930bcc2c403affe0a2cb8d9c84',
  controller: '079f0c1bbb746767a43d9cd30c9f33af05da575034d2b084487e4ae0e358a120'
};
function replaceOnce(source, anchor, replacement) {
  if (source.split(anchor).length !== 2) throw new Error('Interface nativa incompatível; nenhuma adaptação aproximada foi aplicada.');
  return source.replace(anchor, replacement);
}
export function patchView(source) {
  return replaceOnce(source, '                                editStyleMenuDeleteAll\n', `                                editStyleMenuDeleteAll,
                                new Common.UI.MenuItem({ caption: 'Editar estilo…' }).on('click', function(item) {
                                    var options = Object.assign({}, item.styleOptions);
                                    options['${guid}'] = Object.assign({}, options['${guid}'], { styleName: item.styleTitle });
                                    me.api.setPluginsOptions(options);
                                    me.api.asc_pluginRun('${guid}', 0, '');
                                })
`);
}
export function patchController(source) {
  return replaceOnce(source, 'var menu = this.toolbar.styleMenu;', `var menu = this.toolbar.styleMenu;
            var localPluginConfig = this.getApplication().getController('Common.Controllers.Plugins').configPlugins.config;
            menu.items[5].styleOptions = localPluginConfig && localPluginConfig.options;
            menu.items[5].setVisible(!!record && !!localPluginConfig && (localPluginConfig.pluginsData || []).some(function(url) {
                return url.indexOf('/local-style-editor/config.json') !== -1;
            }));`);
}

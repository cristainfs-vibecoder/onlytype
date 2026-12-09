import { loadTranslations, translationSource } from '../../locales/bundle.mjs';
import { readFile } from 'node:fs/promises';
import { excludeStyle } from './exclude-style.mjs';
const i18n = translationSource(await loadTranslations(['engine.'], await readFile(new URL(import.meta.url), 'utf8')), 'Common.Locale?.getCurrentLanguage()');
export const guid = 'asc.{719DD606-10FA-46D6-B135-547E263415B9}';
export const version = '10.0.0-169';
export const hashes = {
  view: 'b404ca12a23d924f3f32ed515f181815470188930bcc2c403affe0a2cb8d9c84',
  controller: '079f0c1bbb746767a43d9cd30c9f33af05da575034d2b084487e4ae0e358a120',
  picker: 'b4e66c7879a580dc55620edf9e8d2a2551fa49cec955bf3310f086aee79cdc71'
};
function replaceOnce(source, anchor, replacement) {
  if (source.split(anchor).length !== 2) throw new Error('Incompatible native interface; no approximate adaptation was applied.');
  return source.replace(anchor, replacement);
}
export function patchDimensionPicker(source) {
  return replaceOnce(source, `                var onHighLightedMouseClick = function(e){
                    me.trigger('select', me, me.curColumns, me.curRows, e);`, `                var onHighLightedMouseClick = function(e){
                    onMouseMove(e);
                    if (me.curColumns <= 0 || me.curRows <= 0) return;
                    me.trigger('select', me, me.curColumns, me.curRows, e);`);
}
export function patchView(source) {
  return replaceOnce(source, '                                editStyleMenuDeleteAll\n', `                                editStyleMenuDeleteAll,
                                ...(function() {
                                    var i18n = ${i18n};
                                    return [new Common.UI.MenuItem({ caption: i18n.t('panel.editStyle') }).on('click', function(item) {
                                    var plugins = window.g_asc_plugins;
                                    if (!plugins.isRunned('${guid}')) me.api.asc_pluginRun('${guid}', 0, '');
                                    plugins.onPluginEvent2('onAdvancedEditStyle', item.styleTitle, { '${guid}': true });
                                }),
                                new Common.UI.MenuItem({ caption: me.textStyleMenuDelete }).on('click', function(item) {
                                    try {
                                        if (!(${excludeStyle.toString()})(window, item.styleTitle)) throw Error('errors.deleteStyle');
                                    } catch (error) { Common.UI.warning({ msg: i18n.t(error.message) }); }
                                })];
                                })()
`);
}
export function patchController(source) {
  source = replaceOnce(source, `                listStyles.fillComboView((styleRec) ? styleRec : listStyles.menuPicker.store.at(0), true);
                Common.NotificationCenter.trigger('edit:complete', this);`, `                listStyles.fillComboView((styleRec) ? styleRec : listStyles.menuPicker.store.at(0), true);
                if (!Common.Utils.ModalWindow.isVisible()) Common.NotificationCenter.trigger('edit:complete', this);`);
  source = replaceOnce(source, 'menu.items[1].setVisible(!isDefault);', `menu.items[1].setVisible(!isDefault && !localStyleDeleteEnabled);`);
  source = replaceOnce(source, '            var arr = [];\n            var mainController', `            var arr = [];
            var nativeStyles = this.api.WordControl.m_oLogicDocument.GetStyles();
            var mainController`);
  source = replaceOnce(source, '                arr.push({\n                    imageUrl: style.asc_getImage(),', `                var nativeStyle = nativeStyles.Get(nativeStyles.GetStyleIdByName(style.get_Name()));
                if (nativeStyle && nativeStyle.GetHidden() === true) return;
                arr.push({
                    imageUrl: style.asc_getImage(),`);
  return replaceOnce(source, 'var menu = this.toolbar.styleMenu;', `var menu = this.toolbar.styleMenu;
            var localPluginConfig = this.getApplication().getController('Common.Controllers.Plugins').configPlugins.config;
            var localStyleDeleteEnabled = localPluginConfig?.options?.['${guid}']?.gallery === true;
            menu.items[6].setVisible(!!record && localStyleDeleteEnabled);
            menu.items[6].setDisabled(!record || !(${excludeStyle.toString()})(window, record.get('title'), true));
            menu.items[5].setVisible(!!record && localStyleDeleteEnabled);`);
}

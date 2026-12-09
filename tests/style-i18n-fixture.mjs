// Keep the existing Portuguese regression cases on the source catalog.
import pt from '../locales/pt-BR.json' with { type: 'json' };
import nativeVM from 'node:vm';
import { setTranslations, t, getUILanguage, translateError } from '../extensions/style-editor/ui/src/shared/i18n/index.js';
setTranslations(pt, 'pt-BR');
export { pt, t, getUILanguage, translateError };
const translatedContext = context => {
  if (typeof context.t !== 'function') context.t = t;
  if (typeof context.getUILanguage !== 'function') context.getUILanguage = getUILanguage;
  context.translateError ??= translateError;
  context.URLSearchParams ??= URLSearchParams;
  context.window ??= {};
  context.window.location ??= { search: '' };
  context.window.Asc ??= {};
  context.window.Asc.plugin ??= {};
  context.window.Asc.plugin.info ??= {};
  context.window.Asc.plugin.info.lang ??= 'pt-BR';
  context.window.Asc.plugin.translateManager ??= pt;
  return context;
};
export const runInNewContext = (source, context = {}, options) => nativeVM.runInNewContext(source, translatedContext(context), options);
export default { ...nativeVM, runInNewContext, runInContext: (source, context, options) => nativeVM.runInContext(source, translatedContext(context), options) };

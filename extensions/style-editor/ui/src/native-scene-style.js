import { t, translateError } from './shared/i18n/index.js';
// Read the transient native style with the same reader used after Apply.
// Public effective-property getters close over the live document, so bind those
// reads explicitly to the scene's native managers. Never register its styles.
export function readNativeSceneStyle(host, scene, readStyle, contextStyleId) {
  const api = host.AscBuilder.Word.Api, live = api.GetDocument();
  const document = Object.create(live);
  document.Document = scene.owner;
  const wrappers = new Map();
  const wrap = id => {
    if (wrappers.has(id)) return wrappers.get(id);
    const native = scene.styles.Get(id);
    if (!native) return undefined;
    const wrapper = new host.AscBuilder.ApiStyle(native);
    wrapper.GetEffectiveTextPr = () => {
      const result = api.CreateTextPr();
      result.TextPr = scene.styles.Get_Pr(id, native.Get_Type()).TextPr.Copy();
      return result;
    };
    wrapper.GetNoIndentAfter = () => host.AscWord.ContextualFirstLine.enabled(scene.owner, id);
    if (host.AscWord?.ContextualParagraphSpacing) wrapper.GetNoSpacingAfter = () => host.AscWord.ContextualParagraphSpacing.enabled(scene.owner, id);
    wrappers.set(id, wrapper);
    return wrapper;
  };
  const related = new Set();
  const visit = id => {
    if (!id || related.has(id)) return;
    const native = scene.styles.Get(id);
    if (!native) return;
    related.add(id);
    visit(native.BasedOn);
    visit(native.Link);
  };
  const context = contextStyleId || scene.styles.Get_Default_Paragraph();
  visit(scene.styleId);
  visit(context);
  const styles = [...related].map(wrap);
  document.GetAllStyles = () => styles;
  document.GetStyle = name => name === '__draft_style__' ? wrap(scene.styleId) : styles.find(style => style.GetName() === name);
  document.GetCurrentParagraph = () => ({ GetStyle: () => wrap(context) });
  const readerApi = Object.create(api);
  readerApi.GetDocument = () => document;
  const value = readStyle(readerApi, { styleName: '__draft_style__' });
  const result = typeof value === 'string' ? JSON.parse(value) : value;
  if (!result || result.error) throw Error((result?.error ? translateError(result) : '') || t('errors.nativeDraft'));
  return result;
}

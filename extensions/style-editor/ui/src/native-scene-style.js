// Read the transient native style with the same reader used after Apply.
// Public effective-property getters close over the live document, so bind those
// reads explicitly to the scene's native managers. Never register its styles.
export function readNativeSceneStyle(host, scene, readStyle, contextStyleId) {
  const api = host.AscBuilder.Word.Api, live = api.GetDocument();
  const document = Object.create(live);
  document.Document = scene.owner;
  const originals = live.GetAllStyles(), template = originals[0];
  const wrappers = new Map();
  const wrap = id => {
    if (wrappers.has(id)) return wrappers.get(id);
    const native = scene.styles.Get(id);
    if (!native) return undefined;
    const original = originals.find(style => style.Style.Get_Id() === id) || template;
    const wrapper = Object.create(original);
    wrapper.Style = native;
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
  const styles = originals.map(style => wrap(style.Style.Get_Id()));
  if (!styles.some(style => style.Style.Get_Id() === scene.styleId)) styles.push(wrap(scene.styleId));
  document.GetAllStyles = () => styles;
  document.GetStyle = name => name === '__draft_style__' ? wrap(scene.styleId) : styles.find(style => style.GetName() === name);
  const context = contextStyleId || scene.styles.Get_Default_Paragraph();
  document.GetCurrentParagraph = () => ({ GetStyle: () => wrap(context) });
  const readerApi = Object.create(api);
  readerApi.GetDocument = () => document;
  const value = readStyle(readerApi, { styleName: '__draft_style__' });
  const result = typeof value === 'string' ? JSON.parse(value) : value;
  if (!result || result.error) throw Error(result?.error || 'Não foi possível ler o rascunho nativo.');
  return result;
}

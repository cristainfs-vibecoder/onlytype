import { t } from './shared/i18n/index.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { readStyleData } from './read-style-data.js';
import { createNativePreviewScene } from './native-preview-scene.js';
import { tableAreaContains } from './table-properties.js';
import { updateNativePreview } from './native-preview.js';

export function NativePreview({ numberingKind, markerFont = false, request, active, fontSection, snapshot, type, numberingId, selectedLevel, tableArea = 'wholeTable' }) {
  const canvas = useRef(null);
  const viewport = useRef(null);
  const [state, setState] = useState({});
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    // The dialog is resizable sideways and hides this column when narrow: redraw at the settled width only.
    let timer;
    const measure = () => setWidth(viewport.current?.clientWidth || 0);
    const resized = () => { clearTimeout(timer); timer = setTimeout(measure, 120); };
    measure();
    window.addEventListener('resize', resized);
    return () => { clearTimeout(timer); window.removeEventListener('resize', resized); };
  }, []);
  useEffect(() => {
    if (!width) return;
    let current = true;
    const render = async () => {
      setState({ loading: true });
      try {
        const value = request();
        if (value.error) throw Error(value.error);
        const host = window.parent;
        const prepared = value.prepared || readStyleData(host, window.writeStyle, value.scope);
        const scene = createNativePreviewScene(host, prepared, { active, numberingKind, markerFont, numberingId, selectedLevel, contextStyleId: snapshot.paragraphContext?.id });
        if (viewport.current) { scene.marginPixels = 24; scene.width = width; scene.pagePixels = viewport.current.clientHeight; }
        const result = await updateNativePreview(host, canvas.current, scene, () => current);
        if (current) setState({ result });
      } catch (error) {
        if (current) { canvas.current.width = 0; canvas.current.height = 0; canvas.current.style.height = '0px'; setState({ error: error.message }); }
      }
    };
    render();
    return () => { current = false; };
  }, [request, active, numberingKind, markerFont, fontSection, snapshot, numberingId, selectedLevel, width]);
  const row = active === 'numbering' && state.result?.paragraphs.find(row => row.number && row.level === selectedLevel);
  const bounds = row?.bounds, pixelsPerMM = 1 / state.result?.mmPerPixel;
  useLayoutEffect(() => {
    if (!bounds || !viewport.current) return;
    const element = viewport.current, top = bounds.Top * pixelsPerMM, bottom = bounds.Bottom * pixelsPerMM;
    if (top < element.scrollTop) element.scrollTop = top;
    else if (bottom > element.scrollTop + element.clientHeight) element.scrollTop = bottom - top > element.clientHeight ? top : bottom - element.clientHeight;
  }, [bounds, pixelsPerMM]);
  const description = state.result?.paragraphs.map(row => [row.number,row.text].filter(Boolean).join(' ')).join('; ');
  const multiplePages = state.result?.pageCount > 1 && !state.result.truncated;
  return <aside className="sd-preview-container" aria-label={t('preview.title')}><section className="sd-preview">
    <div className="sd-preview-head"><h3>{t('preview.title')}</h3></div>
    <div ref={viewport} className="sd-native-preview-scroll" role="region" tabIndex={0} aria-label={t('preview.page')} aria-busy={Boolean(state.loading)}>
      <div className="sd-native-paper"><canvas ref={canvas} role="img" aria-label={multiplePages ? t('preview.pageCount', [description || t('preview.renderedSample'), state.result.pageCount]) : description || t('preview.renderedSample')} />
        {type === 'table' && state.result?.tableCells?.filter(cell => tableAreaContains(tableArea,cell.row,cell.column,state.result.tableBands)).map(cell => <div key={cell.row+'-'+cell.column} aria-hidden="true" className="sd-native-table-area" style={{ left:cell.left*pixelsPerMM, top:cell.top*pixelsPerMM, width:cell.width*pixelsPerMM, height:cell.height*pixelsPerMM }} />)}
        {!markerFont && bounds && <div aria-hidden="true" className="sd-native-selected-level" style={{ top: bounds.Top * pixelsPerMM, height: Math.max(4, (bounds.Bottom - bounds.Top) * pixelsPerMM) }} />}
      </div>
    </div>
    </section>
    {!markerFont && (type === 'character' || active === 'tabs' || row || multiplePages) && <div className="sd-summary">
      {type === 'character' && <p>{t('preview.context', [snapshot.paragraphContext?.name || t('preview.currentParagraph')])}</p>}

      {active === 'numbering' && row && <p>{t('preview.editingLevel', [selectedLevel + 1])}</p>}
      {multiplePages && <p>{t('preview.samplePages', [state.result.pageCount])}</p>}
    </div>}
    {state.result?.truncated && <p className="sd-info" role="status">{t('preview.truncated')}</p>}
    {state.error && <p className="sd-preview-error" role="status">{state.error}</p>}
  </aside>;
}

export const originalHash = 'da81cf48a1f4a89d4f7014b4d3a3535fa3fa0c3cc67b6d09fd7358904c73f6c4';

function queueWheelZoom(controller, event) {
    const api = controller.api;
    const word = api.WordControl;
    if (!api.bInit_word_control || !word?.CanAdvanceVerticalScrollPaint?.())
        return false;

    const input = event.originalEvent ?? event;
    // A standard wheel notch is 120 legacy units. Preserve sub-notch motion.
    const units = input.deltaMode === 1 ? 40 : input.deltaMode === 2 ? 120 : 1;
    const delta = input.wheelDeltaY ?? input.wheelDelta ?? -input.deltaY * units;
    if (!Number.isFinite(delta) || delta === 0)
        return true;

    let state = controller._wheelZoom;
    if (!state || state.word !== word || state.applied !== word.m_nZoomValue || state.mode !== word.m_nZoomType) {
        state = controller._wheelZoom = {
            word, applied: word.m_nZoomValue, mode: word.m_nZoomType, target: word.m_nZoomValue,
            scheduled: false, needsFinalPaint: false, finish: null,
        };
    }
    const min = word.m_nZoomValueMin > 0 ? Math.min(50, word.m_nZoomValueMin) : 50;
    const max = Math.max(500, word.m_nZoomValueMax || 0);
    // Five percent per notch gives comparable steps at different magnifications.
    state.target = Math.max(min, Math.min(max, state.target * Math.pow(1.05, delta / 120)));
    if (state.scheduled)
        return true;

    const settle = () => {
        if (!state.needsFinalPaint)
            return;
        state.finish = setTimeout(() => {
            state.finish = null;
            state.needsFinalPaint = false;
            if (controller._wheelZoom !== state || controller.api !== api ||
                word.m_nZoomValue !== state.applied || word.m_nZoomType !== state.mode)
                return;
            word.m_bIsFullRepaint = true;
            word.OnScroll();
        }, 145);
    };

    state.scheduled = true;
    requestAnimationFrame(() => {
        state.scheduled = false;
        if (controller._wheelZoom !== state)
            return;
        if (controller.api !== api || word.m_nZoomValue !== state.applied || word.m_nZoomType !== state.mode ||
            document.hidden || word.DrawingFreeze || api.isLongAction()) {
            // If the view is temporarily unavailable, discard only the unapplied pulses.
            state.target = state.applied;
            return;
        }
        // Keep the previous preview's final paint armed until this frame can advance it.
        clearTimeout(state.finish);
        state.finish = null;
        const next = Math.round(state.target);
        if (next === state.applied) {
            settle();
            return;
        }

        const drawing = word.m_oDrawingDocument;
        const first = drawing.m_lDrawingFirst;
        const last = drawing.m_lDrawingEnd;
        // Reuse an available bitmap at every zoom. Its area is relevant to
        // final rasterization cost, not to whether it can be scaled here.
        let preview = !word.NoneRepaintPages && !word.m_bIsFullRepaint && first >= 0 && last >= first &&
            drawing.m_arrPages.slice(first, last + 1).every(page => {
                const cache = page?.drawingPage.cachedImage;
                return !!cache?.image && !page.drawingPage.IsRecalculate;
            });

        if (preview)
            word.NoneRepaintPages = true;
        try {
            api.zoom(next);
            if (preview && !(word.CanPaintViewportZoomPreview?.() ??
                drawing.m_arrPages.slice(drawing.m_lDrawingFirst, drawing.m_lDrawingEnd + 1)
                    .every(page => page?.drawingPage.cachedImage))) {
                word.NoneRepaintPages = false;
                preview = false;
            }
            if (word.m_bIsScroll) {
                word.PaintPendingScroll();
                word.verticalScrollPainted = true;
            }
        } finally {
            if (preview)
                word.NoneRepaintPages = false;
        }
        state.applied = word.m_nZoomValue;
        state.mode = word.m_nZoomType;
        state.needsFinalPaint = preview;
        settle();
    });
    return true;
}

export function patchDocumentHolder(source) {
    const declaration = '    DE.Controllers.DocumentHolder = Backbone.Controller.extend({';
    const handler = '            if (me._ctrlPressedAtScrollStart && !event.altKey) {\n';
    if (source.split(declaration).length !== 2 || source.split(handler).length !== 2)
        throw new Error('Controlador de zoom incompatível.');
    return source
        .replace(declaration, `${queueWheelZoom.toString()}\n\n${declaration}`)
        .replace(handler, `${handler}                if (queueWheelZoom(me, event)) {
                    me._handleZoomWheel = true;
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
`);
}

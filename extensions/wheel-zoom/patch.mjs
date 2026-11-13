export const originalHash = 'da81cf48a1f4a89d4f7014b4d3a3535fa3fa0c3cc67b6d09fd7358904c73f6c4';

function bindTrackpadPinch(controller) {
    if (!window.webkit?.messageHandlers?.desktopReady)
        return;

    const element = controller.documentHolder.el;
    const markPinch = event => {
        if (event.isTrusted)
            controller._lastPinchEvent = event.timeStamp;
    };
    element.addEventListener('gesturestart', event => {
        if (!event.isTrusted)
            return;
        const state = controller._wheelZoom;
        if (state) {
            state.inertia = null;
            state.pinchPulse = null;
        }
        markPinch(event);
    });
    element.addEventListener('gesturechange', markPinch);
    element.addEventListener('gestureend', event => {
        if (!event.isTrusted)
            return;
        controller._lastPinchEvent = undefined;
        const state = controller._wheelZoom;
        const pulse = state?.pinchPulse;
        const age = event.timeStamp - pulse?.at;
        if (!(age >= 0 && age <= 90) || Math.abs(pulse.pixels) < 4)
            return;

        // The release distance follows the last movement and fades if the fingers paused.
        const distance = Math.min(1200, Math.abs(pulse.delta) * 100 / pulse.interval) * (1 - age / 90);
        if (distance < 15)
            return;
        state.inertia = { at: event.timeStamp, total: Math.sign(pulse.delta) * distance, emitted: 0 };
        scheduleZoomFrame(controller, state);
    });
}

function queueWheelZoom(controller, event) {
    const api = controller.api;
    const word = api.WordControl;
    if (!api.bInit_word_control || !word?.CanAdvanceVerticalScrollPaint?.())
        return false;

    const input = event.originalEvent ?? event;
    // A standard wheel notch is 120 legacy units. Preserve sub-notch motion.
    const units = input.deltaMode === 1 ? 40 : input.deltaMode === 2 ? 120 : 1;
    let delta = input.wheelDeltaY ?? input.wheelDelta ?? -input.deltaY * units;
    // WKWebView sends gesture changes alongside synthetic Ctrl-wheel events.
    const isPinch = input.isTrusted && input.ctrlKey && input.deltaMode === 0 &&
        Number.isFinite(input.deltaY) && Math.abs(input.timeStamp - controller._lastPinchEvent) <= 8;
    if (isPinch) {
        // Keep fine motion near 1x and cap the gain for quick pinches.
        const gain = 1 + Math.min(6, Math.max(0, Math.abs(input.deltaY) - 10) / 6);
        delta = -input.deltaY * 3 * gain;
    }
    if (!Number.isFinite(delta) || delta === 0)
        return true;

    let state = controller._wheelZoom;
    if (!state || state.word !== word || state.applied !== word.m_nZoomValue || state.mode !== word.m_nZoomType) {
        state = controller._wheelZoom = {
            api, word, applied: word.m_nZoomValue, mode: word.m_nZoomType, target: word.m_nZoomValue,
            scheduled: false, needsFinalPaint: false, finish: null, inertia: null, pinchPulse: null,
        };
    }
    state.inertia = null;
    state.pinchPulse = isPinch ? {
        at: input.timeStamp, delta, pixels: input.deltaY,
        interval: state.pinchPulse ? Math.max(8, Math.min(24, input.timeStamp - state.pinchPulse.at)) : 16,
    } : null;
    advanceZoomTarget(state, delta);
    scheduleZoomFrame(controller, state);
    return true;
}

function advanceZoomTarget(state, delta) {
    const { word } = state;
    const min = word.m_nZoomValueMin > 0 ? Math.min(50, word.m_nZoomValueMin) : 50;
    const max = Math.max(500, word.m_nZoomValueMax || 0);
    // Five percent per notch gives comparable steps at different magnifications.
    state.target = Math.max(min, Math.min(max, state.target * Math.pow(1.05, delta / 120)));
}

function scheduleZoomFrame(controller, state) {
    if (state.scheduled)
        return;
    const { api, word } = state;

    const settle = () => {
        if (state.inertia) {
            scheduleZoomFrame(controller, state);
            return;
        }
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
    requestAnimationFrame(timestamp => {
        state.scheduled = false;
        if (controller._wheelZoom !== state)
            return;
        if (controller.api !== api || word.m_nZoomValue !== state.applied || word.m_nZoomType !== state.mode ||
            document.hidden || word.DrawingFreeze || api.isLongAction()) {
            // If the view is temporarily unavailable, discard only the unapplied pulses.
            state.target = state.applied;
            state.inertia = null;
            return;
        }
        // Keep the previous preview's final paint armed until this frame can advance it.
        clearTimeout(state.finish);
        state.finish = null;
        const inertia = state.inertia;
        if (inertia) {
            const progress = Math.max(0, Math.min(1, (timestamp - inertia.at) / 600));
            const emitted = inertia.total * (1 - Math.pow(1 - progress, 4));
            advanceZoomTarget(state, emitted - inertia.emitted);
            inertia.emitted = emitted;
            if (progress === 1)
                state.inertia = null;
        }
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
        if (!preview)
            state.inertia = null;
        settle();
    });
}

export function patchDocumentHolder(source) {
    const declaration = '    DE.Controllers.DocumentHolder = Backbone.Controller.extend({';
    const handler = '            if (me._ctrlPressedAtScrollStart && !event.altKey) {\n';
    const launch = '            this.documentHolder.el.tabIndex = -1;\n';
    const wheel = '            if (!me.api) return;\n\n            _.defer(function() {';
    if ([declaration, handler, launch, wheel].some(anchor => source.split(anchor).length !== 2))
        throw new Error('Controlador de zoom incompatível.');
    return source
        .replace(declaration, `${[bindTrackpadPinch, queueWheelZoom, advanceZoomTarget, scheduleZoomFrame].join('\n\n')}\n\n${declaration}`)
        .replace(launch, `${launch}            bindTrackpadPinch(this);\n`)
        .replace(wheel, `            if (!me.api) return;
            if (!event.ctrlKey && me._wheelZoom?.inertia)
                me._wheelZoom.inertia = null;

            _.defer(function() {`)
        .replace(handler, `${handler}                if (queueWheelZoom(me, event)) {
                    me._handleZoomWheel = true;
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
`);
}

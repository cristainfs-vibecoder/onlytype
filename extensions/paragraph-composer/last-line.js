/* Per-style last-line tracking derived during native paragraph layout. */
(function (window) {
    'use strict';

    var states = new WeakMap();
    var unitsPerTenth = 25.4 / 720;

    function decode(value) {
        if (!Number.isSafeInteger(value) || value < 0 || value >= 2000000000) return null;
        var words = Math.floor(value / 1000000) % 1000;
        var min = Math.floor(value / 1000) % 1000;
        var max = value % 1000;
        if (!words || min < 1 || max < min || max > 200) return null;
        return { enabled: value >= 1000000000, words: words, min: min, max: max };
    }

    function active(pr) {
        if (!(pr.LastLineAdjustment >= 1000000000) || pr.Jc !== AscCommon.align_Justify) return false;
        var profile = decode(pr.LastLineAdjustment);
        return !!(profile && profile.enabled);
    }

    function eligible(paragraph, pr) {
        return active(pr) && !(paragraph.Parent && typeof paragraph.Parent.IsHdrFtr === 'function'
            && paragraph.Parent.IsHdrFtr(true));
    }

    function needsWholeParagraph(paragraph, pr) {
        var state = states.get(paragraph);
        return eligible(paragraph, pr) || !!(state && state.tenth);
    }

    function requestMeasurement(paragraph) {
        paragraph.CheckRunContent(function (run) { run.RecalcMeasure(); });
        paragraph.RecalcInfo.NeedShapeText();
    }

    function needsRemeasure(state) {
        return state.rewind || state.measuredTenth !== state.tenth;
    }

    function geometry(paragraph) {
        var result = { fonts: AscWord.ParagraphComposer.fontEpoch(), pages: [], ranges: [] };
        for (var i = 0; i < paragraph.Pages.length; i++) {
            var page = paragraph.Pages[i];
            if (!paragraph.IsEmptyPage(i)) result.pages.push(page.X, page.XLimit);
        }
        for (var i = 0; i < paragraph.Lines.length; i++) {
            var ranges = paragraph.Lines[i].Ranges;
            result.ranges.push(ranges.length);
            for (var j = 0; j < ranges.length; j++) result.ranges.push(ranges[j].X, ranges[j].XEnd);
        }
        return result;
    }

    function sameRanges(paragraph, saved) {
        if (!saved || !saved.ranges) return false;
        var at = 0;
        for (var i = 0; i < paragraph.Lines.length; i++) {
            var ranges = paragraph.Lines[i].Ranges;
            if (saved.ranges[at++] !== ranges.length) return false;
            for (var j = 0; j < ranges.length; j++)
                if (saved.ranges[at++] !== ranges[j].X || saved.ranges[at++] !== ranges[j].XEnd) return false;
        }
        return at === saved.ranges.length;
    }

    function sameFonts(saved) {
        return saved && saved.fonts === AscWord.ParagraphComposer.fontEpoch();
    }

    function sameGeometry(paragraph, saved, allowFewerPages) {
        if (!sameFonts(saved)) return false;
        var at = 0;
        for (var i = 0; i < paragraph.Pages.length; i++) {
            var page = paragraph.Pages[i];
            if (!paragraph.IsEmptyPage(i) && (saved.pages[at++] !== page.X || saved.pages[at++] !== page.XLimit)) return false;
        }
        return allowFewerPages ? at <= saved.pages.length : at === saved.pages.length;
    }

    function prepare(paragraph) {
        var state = states.get(paragraph);
        var pr = paragraph.Get_CompiledPr2(false).ParaPr;
        if (!eligible(paragraph, pr)) {
            if (state && (state.tenth || state.measuredTenth || state.rewind)) requestMeasurement(paragraph);
            states.delete(paragraph);
            return;
        }
        var document = paragraph.GetLogicDocument();
        if (!document) return;
        var released = state && state.settledRecalcId !== undefined && state.settledRecalcId !== document.GetRecalcId();
        var reusable = state && !state.dirty && !released && sameFonts(state.geometry)
            && state.value === pr.LastLineAdjustment && (state.rewind || !paragraph.RecalcInfo.ShapeText);
        if (reusable) {
            if (needsRemeasure(state)) requestMeasurement(paragraph);
            state.rewind = false;
            state.measuredTenth = state.tenth;
            return;
        }
        // Native content/property invalidation starts a new search. Context-only
        // changes are checked against the actual layout in finish().
        states.set(paragraph, {
            value: pr.LastLineAdjustment,
            phase: 'baseline', tenth: 0, measuredTenth: 0, properties: state && !state.tenth ? state.properties : new WeakMap(),
            geometry: { fonts: AscWord.ParagraphComposer.fontEpoch() },
            retryRecalcId: state && state.retryRecalcId, retries: state && state.retries,
            settledRecalcId: released ? undefined : state && state.settledRecalcId
        });
        if (state && (state.tenth || state.measuredTenth || state.rewind)) requestMeasurement(paragraph);
    }

    function wordCount(paragraph, lines) {
        var text = lines ? paragraph.GetTextOnLine(lines - 1) : '';
        var words = text.replace(/\u00AD/g, '').match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:[-\u2011’'][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu);
        return words ? words.length : 0;
    }

    function fragment(paragraph, lines, words) {
        if (lines < 2 || words !== undefined && words !== 1) return false;
        var start = paragraph.Get_StartRangePos2(lines - 1, 0);
        var previous = paragraph.GetPrevRunElement(start);
        if (!previous) return false;
        // ParaInstrText inherits IsHyphen() === false even for code point 0x002D.
        var code = previous.GetCodePoint && previous.GetCodePoint();
        var hyphen = !!(previous.IsTemporaryHyphenAfter && previous.IsTemporaryHyphenAfter())
            || code === 0x00AD || code === 0x002D;
        return !!hyphen && (words === undefined ? wordCount(paragraph, lines) : words) === 1;
    }

    function summary(paragraph, lines) {
        if (lines === undefined) lines = paragraph.GetLinesCount();
        var words = wordCount(paragraph, lines);
        return { lines: lines, words: words, fragment: fragment(paragraph, lines, words) };
    }

    function sameSummary(a, b) {
        return a.lines === b.lines && a.words === b.words && a.fragment === b.fragment;
    }

    function record(state, result, paragraph) {
        state.baseline = result;
        state.geometry = geometry(paragraph);
        state.phase = 'done';
    }

    function acceptable(paragraph, lines, baseline) {
        return lines === baseline.lines - 1 && !fragment(paragraph, lines);
    }

    function next(state, tenth, phase) {
        if (state.tenth !== tenth) state.properties = new WeakMap();
        state.tenth = tenth;
        state.phase = phase;
        state.rewind = true;
        return true;
    }

    function reset(state, phase) {
        if (state.tenth) return next(state, 0, phase);
        state.phase = phase;
        return false;
    }

    function canRewind(paragraph) {
        var document = paragraph.GetLogicDocument();
        if (!document) return false;
        return paragraph.Parent.GetDocumentContentForRecalcInfo() === document;
    }

    function restartSearch(paragraph, state) {
        var document = paragraph.GetLogicDocument();
        if (!document) return false;
        var id = document.GetRecalcId();
        if (state.retryRecalcId !== id) { state.retryRecalcId = id; state.retries = 0; }
        // Native flow-object negotiation can need several fresh baselines (six
        // in the wrapped-anchor regression). Bound it independently of validity.
        if (state.retries >= 8) {
            state.settledRecalcId = id;
            return reset(state, 'restore');
        } else {
            state.retries++;
            return reset(state, 'baseline');
        }
    }

    function finish(paragraph, continuing) {
        var state = states.get(paragraph);
        if (!state || state.rewind) return false;
        var document = paragraph.GetLogicDocument();
        if (!document) return false;
        // Nested paginators do not propagate PrevPage. Detect a candidate that
        // overflows while still on its first page, and restore that page locally.
        var contentPages = 0;
        if (!canRewind(paragraph)) for (var i = 0; i < paragraph.Pages.length; i++) if (!paragraph.IsEmptyPage(i)) contentPages++;
        if ((contentPages > 1 || continuing && contentPages > 0) && reset(state, 'restore')) return true;
        if (continuing) return false;
        var lines = paragraph.GetLinesCount(), result;
        if (state.settledRecalcId === document.GetRecalcId() && reset(state, 'restore')) return true;
        if (state.phase === 'done') {
            if (!state.tenth) result = summary(paragraph, lines);
            // External wrapped objects can change available widths without
            // dirtying this paragraph or changing its page margins.
            if (sameGeometry(paragraph, state.geometry) && sameRanges(paragraph, state.geometry) && (state.tenth ? acceptable(paragraph, lines, state.baseline)
                : sameSummary(result, state.baseline))) return false;
            if (restartSearch(paragraph, state)) return true;
        }
        if (state.phase === 'restore' || state.phase === 'baseline') {
            var searching = state.phase === 'baseline';
            result = result || summary(paragraph, lines);
            record(state, result, paragraph);
            var profile = decode(state.value);
            if (!searching || lines < 2 || result.words < 1 || result.words > profile.words) return false;
            return next(state, profile.min, 'candidate');
        }
        if (state.phase === 'candidate') {
            if (!sameGeometry(paragraph, state.geometry, true)) return restartSearch(paragraph, state);
            if (acceptable(paragraph, lines, state.baseline)) {
                state.phase = 'done';
                // A removed line can also remove a page; validate the resulting extent.
                state.geometry = geometry(paragraph);
                return false;
            }
            if (state.tenth < decode(state.value).max) return next(state, state.tenth + 1, 'candidate');
            return next(state, 0, 'restore');
        }
        return false;
    }

    function restartPage(paragraph, page) {
        var state = states.get(paragraph);
        return !isFirstPage(paragraph, page) && !!(state && (state.rewind || state.dirty)) && canRewind(paragraph);
    }

    function isFirstPage(paragraph, page) {
        // Native anchor/keep pagination may leave leading pages without lines.
        // Rewinding those pages would restart its already negotiated placement.
        if (page === 0) return true;
        if (!states.has(paragraph)) return false;
        // Check_EmptyPages treats missing pages as empty; a retry must not.
        for (var i = 0; i < page; i++) if (!paragraph.Pages[i] || !paragraph.IsEmptyPage(i)) return false;
        return true;
    }

    function isRewinding(paragraph) {
        var state = states.get(paragraph);
        return !!(state && state.rewind);
    }

    function invalidate(paragraph) {
        var state = states.get(paragraph);
        if (state) state.dirty = true;
    }

    function save(paragraph) {
        var state = states.get(paragraph);
        return state ? { tenth: state.tenth, measuredTenth: state.measuredTenth,
            baseline: state.baseline, geometry: state.geometry } : null;
    }

    function load(paragraph, layout) {
        var state = states.get(paragraph);
        var pr = paragraph.Get_CompiledPr2(false).ParaPr;
        // Header/footer page snapshots restore widths outside native recalc.
        if (!eligible(paragraph, pr)) {
            if (state && (state.tenth || state.measuredTenth || state.rewind)
                || layout && (layout.tenth || layout.measuredTenth)) requestMeasurement(paragraph);
            states.delete(paragraph);
            return;
        }
        // A layout snapshot must never cancel a pending content/property change.
        if (state && (state.dirty || state.value !== pr.LastLineAdjustment)) {
            var previous = state.measuredTenth || 0;
            state.measuredTenth = layout ? layout.measuredTenth : 0;
            if (previous !== state.measuredTenth) requestMeasurement(paragraph);
            return;
        }
        if (!state) state = { value: pr.LastLineAdjustment, properties: new WeakMap() };
        var tenth = layout ? layout.tenth : 0;
        var measuredTenth = layout ? layout.measuredTenth : 0;
        if ((state.measuredTenth || 0) !== measuredTenth) requestMeasurement(paragraph);
        if (state.tenth !== tenth) state.properties = new WeakMap();
        state.tenth = tenth;
        state.measuredTenth = measuredTenth;
        state.baseline = layout && layout.baseline;
        state.geometry = layout ? layout.geometry : { fonts: AscWord.ParagraphComposer.fontEpoch() };
        state.phase = state.baseline ? 'done' : 'baseline';
        state.rewind = false;
        states.set(paragraph, state);
    }

    function textPr(run, base) {
        var state = states.get(run.GetParagraph());
        if (!state || !state.tenth || run.IsParaEndRun()) return base;
        var pr = state.properties.get(base);
        if (!pr) {
            pr = base.Copy();
            pr.Spacing = (base.Spacing || 0) - state.tenth * unitsPerTenth;
            state.properties.set(base, pr);
        }
        return pr;
    }

    window.AscWord.LastLineAdjustment = {
        decode: decode, active: active, prepare: prepare, invalidate: invalidate,
        finish: finish, restartPage: restartPage, isFirstPage: isFirstPage, isRewinding: isRewinding,
        save: save, load: load,
        needsWholeParagraph: needsWholeParagraph, textPr: textPr,
        // Read-only hooks for native layout and performance verification.
        summary: summary,
        reduction: function (paragraph) { var state = states.get(paragraph); return state ? state.tenth : 0; }
    };
})(window);

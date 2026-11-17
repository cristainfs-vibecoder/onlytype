/* Per-style last-line tracking derived during native paragraph layout. */
(function (window) {
    'use strict';

    var states = new WeakMap();
    var trials = new WeakMap();
    var unitsPerTenth = 25.4 / 720;

    function decode(value) {
        if (!Number.isSafeInteger(value) || value < 0 || value >= 2000000000) return null;
        var words = Math.floor(value / 1000000) % 1000;
        var min = Math.floor(value / 1000) % 1000;
        var max = value % 1000;
        if (!words || min < 1 || max < min || max > 200) return null;
        return { enabled: value >= 1000000000, words: words, min: min, max: max };
    }

    function choose(value, lines, words, measure) {
        var profile = decode(value);
        if (!profile || !profile.enabled || lines < 2 || words < 1 || words > profile.words) return 0;
        for (var tenth = profile.min; tenth <= profile.max; tenth++)
            if (measure(tenth) === lines - 1) return tenth;
        return 0;
    }

    function active(pr) {
        return pr.LastLineAdjustment >= 1000000000 && pr.Jc === AscCommon.align_Justify && !pr.Bidi;
    }

    function needsWholeParagraph(paragraph, pr) {
        var state = states.get(paragraph);
        return active(pr) || !!(state && state.tenth);
    }

    function runsOf(content, runs, references) {
        for (var i = 0; i < content.length; ++i) {
            var node = content[i];
            if (node instanceof AscWord.ParaRun && !node.IsMathRun()) {
                var pr = node.Get_CompiledPr(false);
                if (pr.CS || pr.RTL) return false;
                if (node.Content.some(function (item) {
                    if (item instanceof AscWord.CRunFootnoteReference) {
                        if (references && !item.IsCustomMarkFollows()) references.push([item, item.Number, item.NumFormat]);
                        return false;
                    }
                    return !item.IsText() && !item.IsSpace() && !item.IsParaEnd()
                        || item.IsText() && (item.getBidiType() & AscBidi.FLAG.RTL);
                })) return false;
                runs.push(node);
            } else if (node instanceof AscWord.ParaHyperlink) {
                if (!runsOf(node.Content, runs, references)) return false;
            } else return false;
        }
        return true;
    }

    function eligible(paragraph, document, pr, section) {
        if (!document || paragraph.Parent !== document || !paragraph.Is_Inline() || paragraph.Get_SectionPr()
            || pr.NumPr || pr.FramePr || paragraph.IsEmpty() || document.IsTrackRevisions()) return false;
        if (!section || section.GetColumnCount() !== 1 || section.GetGutter() !== 0) return false;
        // Wrapped anchors can change the available width from line to line.
        var drawings = document.DrawingObjects && document.DrawingObjects.drawingObjects;
        return !drawings || !drawings.some(function (drawing) { return drawing.Use_TextWrap && drawing.Use_TextWrap(); });
    }

    function measureAgain(paragraph, runs) {
        for (var i = 0; i < runs.length; i++) runs[i].RecalcMeasure();
        paragraph.RecalcInfo.NeedShapeText();
    }

    function copyNoteReference(reference) {
        // Keep the native marker and its number without copying or registering the note body.
        var copy = new reference.constructor(null, reference.GetCustomText());
        copy.Number = reference.Number;
        copy.NumFormat = reference.NumFormat;
        return copy;
    }

    function tryLayout(paragraph, document, value) {
        var noHistory = document.StartNoHistoryMode();
        try {
            var copy = paragraph.Copy(document, document.DrawingDocument, {
                CopyReviewPr: false, CopyLayoutNoteReference: copyNoteReference
            });
            var effective = paragraph.Get_CompiledPr();
            effective.ParaPr.KeepNext = effective.ParaPr.KeepLines = effective.ParaPr.WidowControl = effective.ParaPr.PageBreakBefore = false;
            copy.Get_CompiledPr = function () { return { TextPr: effective.TextPr, ParaPr: effective.ParaPr.Copy() }; };
            var runs = [];
            runsOf(copy.Content, runs);
            var state = { tenth: 0, properties: new WeakMap() };
            trials.set(copy, state);
            var composer = AscWord.ParagraphComposer;
            var composition = composer && composer.configuration(effective.ParaPr);
            var countOnlyTrial = composition && composition.widthAdjustment && composition.redistribution
                && AscWord.ParagraphOptical;
            function measure(tenth, countOnly) {
                state.tenth = tenth;
                state.countOnly = countOnly;
                state.properties = new WeakMap();
                measureAgain(copy, runs);
                copy.Reset(paragraph.X, paragraph.Y, paragraph.XLimit, paragraph.Y + 100000,
                    paragraph.PageNum, 0, 1, paragraph.SectionNum, paragraph.Get_SectPr());
                copy.ShapeText();
                copy.HyphenateText();
                copy.SetIsRecalculated(true);
                var result = copy.private_RecalculatePage(0, false);
                return result & recalcresult_NextElement ? copy.GetLinesCount() : 0;
            }
            var lines = measure(0);
            if (lines < 2) return 0;
            var last = copy.GetTextOnLine(lines - 1);
            var words = last.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu);
            return choose(value, lines, words ? words.length : 0, function (tenth) {
                if (!countOnlyTrial) return measure(tenth);
                // Optical ranking can move a break, but preserves the number
                // of lines. Only the initial trial needs the last line's text.
                var count = measure(tenth, true);
                if (count && composer.plannedLineCount(copy) === count) return count;
                // The native engine may have declined a planned break.
                composer.invalidate(copy);
                return measure(tenth);
            });
        } finally {
            document.EndNoHistoryMode(noHistory);
        }
    }

    function layoutKey(paragraph, document, pr, section) {
        var settings = document.GetDocumentSettings();
        var hyphenation = paragraph.isAutoHyphenation();
        return [pr.LastLineAdjustment, paragraph.X, paragraph.XLimit, pr.Jc, pr.Ind.Left, pr.Ind.Right,
            AscWord.ContextualFirstLine.applies(paragraph) ? 0 : pr.Ind.FirstLine,
            pr.ParagraphComposer, pr.ComposerWidthAdjustment, pr.OpticalMarginAlignment, pr.OpticalIntensity, pr.SpaceRedistribution, section.GetPageWidth(), pr.SnapToGrid,
            pr.Spacing.LineRule, pr.Spacing.Line, settings.getCompatibilityMode(),
            paragraph.IsBalanceSingleByteDoubleByteWidth(), hyphenation,
            hyphenation && settings.getConsecutiveHyphenLimit(), hyphenation && settings.getHyphenationZone(),
            hyphenation && settings.isHyphenateCaps()].join(':');
    }

    function prepare(paragraph) {
        if (trials.has(paragraph)) return;
        var state = states.get(paragraph);
        var pr = paragraph.Get_CompiledPr2(false).ParaPr;
        if (!state && !active(pr)) return;
        var document = paragraph.GetLogicDocument();
        var section = document && paragraph.Parent === document && paragraph.Get_SectPr();
        var use = active(pr) && eligible(paragraph, document, pr, section);
        var key = use ? layoutKey(paragraph, document, pr, section) : null;
        var streams = window.AscFonts.g_fonts_streams;
        var fontCount = streams ? streams.length : 0;
        var rewind = state && state.rewindNotes;
        if (rewind) state.rewindNotes = false;
        var retryExpired = use && state && state.unstableNotes && state.noteRetryRecalcId !== document.GetRecalcId();
        if (state && state.key === key && state.streams === streams && state.fontCount === fontCount && !state.dirty
            && !paragraph.RecalcInfo.ShapeText && !retryExpired) {
            if (rewind) requestMeasurement(paragraph);
            return;
        }

        var references = [];
        var supported = use && runsOf(paragraph.Content, [], references);
        var tenth = supported
            ? tryLayout(paragraph, document, pr.LastLineAdjustment) : 0;
        var old = state ? state.tenth : 0;
        if (use) states.set(paragraph, {
            tenth: tenth, key: key, streams: streams, fontCount: fontCount, properties: new WeakMap(),
            references: supported && references.length ? references : null
        });
        else states.delete(paragraph);
        if (rewind || tenth !== old) requestMeasurement(paragraph);
    }

    function requestMeasurement(paragraph) {
        paragraph.CheckRunContent(function (run) { run.RecalcMeasure(); });
        paragraph.RecalcInfo.NeedShapeText();
    }

    function finish(paragraph) {
        var state = states.get(paragraph);
        if (!state || !state.references) return false;
        var document = paragraph.GetLogicDocument();
        if (!document) return false;
        var recalcId = document.GetRecalcId();
        var retrying = state.noteRetryRecalcId === recalcId;
        if (state.unstableNotes && retrying) return false;
        // A new pagination may start on a continuation page without calling prepare.
        var retryExpired = state.unstableNotes;
        state.unstableNotes = false;
        var changed = false;
        for (var i = 0; i < state.references.length; i++) {
            var entry = state.references[i], note = entry[0];
            if (entry[1] === note.Number && entry[2] === note.NumFormat) continue;
            entry[1] = note.Number;
            entry[2] = note.NumFormat;
            changed = true;
        }
        if (!changed && !retryExpired) {
            state.noteRetryRecalcId = undefined;
            return false;
        }

        // Changing the break can move a footnote to a page with different numbering.
        // If the first retry changes the numbering again, settle with native spacing.
        var tenth = 0;
        if (retrying) state.unstableNotes = true;
        else tenth = tryLayout(paragraph, document, paragraph.Get_CompiledPr2(false).ParaPr.LastLineAdjustment);
        if (tenth === state.tenth) return false;
        state.tenth = tenth;
        state.properties = new WeakMap();
        state.noteRetryRecalcId = recalcId;
        state.rewindNotes = true;
        return true;
    }

    function restartPage(paragraph, page) {
        var state = states.get(paragraph);
        return page > 0 && !!(state && state.rewindNotes);
    }

    function invalidate(paragraph) {
        var state = states.get(paragraph);
        if (state) state.dirty = true;
    }

    function textPr(run, base) {
        var paragraph = run.GetParagraph();
        var state = trials.get(paragraph) || states.get(paragraph);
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
        decode: decode, choose: choose, prepare: prepare, invalidate: invalidate,
        finish: finish, restartPage: restartPage,
        isTrial: function (paragraph) { return trials.has(paragraph); },
        isCountingLines: function (paragraph) {
            var state = trials.get(paragraph);
            return !!(state && state.countOnly);
        },
        needsWholeParagraph: needsWholeParagraph, textPr: textPr,
        reduction: function (paragraph) { var state = states.get(paragraph); return state ? state.tenth : 0; }
    };
})(window);

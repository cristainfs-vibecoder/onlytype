/* Maintained SDK 10.0.0-169. Native custom properties + hidden bookmarks and
 * history own persistence. Existing separators change only on explicit Apply. */
(function () {
    'use strict';
    var propertyName = 'ONLYOFFICE.LocalNoteSeparators.v1';
    function read(document) {
        var properties = document.CustomProperties.getAllProperties();
        for (var i = 0; i < properties.length; i++) {
            if (properties[i].name === propertyName) {
                var state = JSON.parse(properties[i].asc_getValue());
                if (state.version !== 1) throw Error('Preferência de notas incompatível.');
                return state;
            }
        }
        return {version: 1, footnote: {sections: []}, endnote: {sections: []}};
    }
    function sectionEntry(document, entries, section) {
        for (var i = 0; i < entries.length; i++) {
            var bookmark = document.BookmarksManager.GetBookmarkByName(entries[i].anchor);
            if (bookmark && document.SectionsInfo.GetSectPrByElement(bookmark[0].GetParagraph()) === section) return entries[i];
        }
        return null;
    }
    function preference(document, endnote, section) {
        var state = read(document)[endnote ? 'endnote' : 'footnote'];
        var entry = sectionEntry(document, state.sections, section);
        return entry ? entry.value : state.document || {punctuation: '', spacing: 'space', tabMm: 7.5};
    }
    function unidentifiableMark(message) {
        var error = Error(message);
        error.localNoteMark = true;
        return error;
    }
    function existingSeparator(note, endnote, previous, requested) {
        var paragraph = note.GetFirstParagraph(), ref = note.GetRef();
        var custom = ref && ref.CustomMark;
        // DOCX imports may retain only customMarkFollows=true. The literal
        // marker then follows the native reference in its own body text run.
        if (custom === true) {
            custom = ''; var after = false;
            ref.Run.GetParagraph().CheckRunContent(function(run, start, end) {
                for (var i = start; i < end; i++) {
                    var item = run.Content[i];
                    if (item === ref) { after = true; continue; }
                    if (!after) continue;
                    var point = item.GetCodePoint();
                    if (!point) return true;
                    custom += String.fromCodePoint(point);
                }
                return Boolean(custom);
            });
            if (!custom) throw unidentifiableMark('Marca personalizada importada não identificável. Nenhuma alteração foi aplicada.');
        }
        var mark = custom ? Array.from(custom) : null;
        var matched = 0, boundary = null, removed = [], candidate = null;
        paragraph.CheckRunContent(function(run, start, end) {
            for (var i = start; i < end; i++) {
                var item = run.Content[i], point = item.GetCodePoint(), character = point ? String.fromCodePoint(point) : '';
                if (!boundary) {
                    if (mark ? character !== mark[matched++] : item.Type !== (endnote ? para_EndnoteRef : para_FootnoteRef))
                        throw unidentifiableMark('Não foi possível identificar a marca de uma nota. Nenhuma alteração foi aplicada.');
                    if (!mark || matched === mark.length) boundary = {run: run, index: i + 1};
                } else if (!removed.length && !candidate && ['.', ')', '-'].indexOf(character) >= 0) {
                    candidate = {run: run, index: i, character: character};
                } else if (item.Type === para_Space || item.Type === para_Tab) {
                    removed.push({run: run, index: i});
                } else return true;
            }
            return false;
        });
        if (!boundary) throw unidentifiableMark('Nota sem marca identificável. Nenhuma alteração foi aplicada.');
        // A lone leading hyphen can be note text. Remove punctuation only when
        // separated from the text, or when it matches the saved or explicitly requested punctuation.
        if (candidate && (removed.length || candidate.character === previous.punctuation || candidate.character === requested.punctuation)) removed.unshift(candidate);
        return {paragraph: paragraph, boundary: boundary, removed: removed};
    }
    function sameSeparator(left, right) {
        return left && left.punctuation === right.punctuation && left.spacing === right.spacing && left.tabMm === right.tabMm;
    }
    function separatorMatches(plan, value) {
        var text = plan.removed.map(function(item) {
            var content = item.run.Content[item.index];
            return content.Type === para_Tab ? '\t' : String.fromCodePoint(content.GetCodePoint());
        }).join('');
        if (text !== value.punctuation + (value.spacing === 'space' ? ' ' : value.spacing === 'tab' ? '\t' : '')) return false;
        if (value.spacing !== 'tab') return true;
        var tabs = plan.paragraph.Get_CompiledPr2(false).ParaPr.Tabs.Tabs, matched = false;
        for (var i = 0; i < tabs.length; i++) {
            if (tabs[i].Pos < value.tabMm - 0.001) return false;
            if (Math.abs(tabs[i].Pos - value.tabMm) <= 0.001 && tabs[i].Value === tab_Left) matched = true;
        }
        return matched;
    }
    function replaceSeparator(plan, value) {
        for (var i = plan.removed.length - 1; i >= 0; i--) {
            var item = plan.removed[i]; item.run.RemoveFromContent(item.index, 1, true);
        }
        var items = [];
        if (value.punctuation) items.push(new AscWord.CRunText(value.punctuation.codePointAt(0)));
        if (value.spacing === 'space') items.push(new AscWord.CRunSpace());
        else if (value.spacing === 'tab') {
            items.push(new AscWord.CRunTab());
            var tabs = new CParaTabs(), current = plan.paragraph.Get_CompiledPr2(false).ParaPr.Tabs.Tabs;
            for (var i = 0; i < current.length; i++) if (current[i].Pos > value.tabMm + 0.001) tabs.Add(current[i]);
            tabs.Add(new CParaTab(tab_Left, value.tabMm));
            plan.paragraph.Set_Tabs(tabs);
        }
        for (var i = items.length - 1; i >= 0; i--) plan.boundary.run.AddToContent(plan.boundary.index, items[i], true);
    }
    CDocument.prototype.GetLocalNotePreferences = function(endnote) {
        return preference(this, endnote, this.GetCurrentSectionPr());
    };
    CDocument.prototype.GetLocalNoteBounds = function(endnote, setting) {
        var section = this.GetCurrentSectionPr(), styles = this.GetStyles();
        var text = styles.Get_Pr(endnote ? styles.GetDefaultEndnoteText() : styles.GetDefaultFootnoteText(), styletype_Paragraph).TextPr.Copy();
        text.Merge(styles.Get_Pr(endnote ? styles.GetDefaultEndnoteReference() : styles.GetDefaultFootnoteReference(), styletype_Character).TextPr);
        var font = text.GetFontInfo(AscWord.fontslot_ASCII), ratio = text.VertAlign === AscCommon.vertalign_Baseline ? 1 : AscCommon.vaKSize;
        g_oTextMeasurer.SetFontInternal(font.Name, font.Size * ratio, font.Style);
        var mark = setting.mark;
        if (setting.format !== 'custom') {
            var ref = new AscWord.CRunFootnoteReference(null);
            ref.Number = setting.start; ref.NumFormat = setting.format;
            mark = ref.private_GetString();
        }
        var width = 0, string = mark + setting.punctuation;
        for (var i = 0; i < string.length; i++) width += g_oTextMeasurer.Measure(string.charAt(i)).Width;
        return {widthMm: section.GetContentFrameWidth(), markWidthMm: width};
    };
    function prepareNoteSettings(settings, active, insert) {
        if (insert && ((this.GetDocPosType() !== docpostype_Content && this.GetDocPosType() !== (active === 'endnote' ? docpostype_Endnotes : docpostype_Footnotes)) || this.GetSelectedElementsInfo().GetMath())) return null;
        var section = this.GetCurrentSectionPr(), state = read(this), names = ['footnote', 'endnote'], plans = {}, entries = {}, separatorChanges = {};
        var anchorParagraph, paragraphs = [];
        for (var i = 0; i < names.length; i++) {
            var value = settings[names[i]];
            if (!value) continue;
            if (['', '.', ')', '-'].indexOf(value.punctuation) < 0 || ['none', 'space', 'tab'].indexOf(value.spacing) < 0 || !isFinite(value.tabMm)) throw Error('Separador inválido.');
            if (value.format !== 'custom' && (value.start !== Math.floor(value.start) || value.start < 1 || value.start > 16383)) throw Error('Início inválido.');
            if (value.format === 'custom' && (!value.mark || !value.mark.trim())) throw Error('Digite a marca personalizada.');
            var bounds = this.GetLocalNoteBounds(names[i] === 'endnote', value);
            if (value.spacing === 'tab' && (value.tabMm <= bounds.markWidthMm || value.tabMm >= bounds.widthMm)) throw Error('Tabulação fora da área válida.');
            var saved = state[names[i]], bySection = new Map(), doc = this;
            var previousFor = function(noteSection) {
                if (!bySection.has(noteSection)) {
                    var entry = sectionEntry(doc, saved.sections, noteSection);
                    bySection.set(noteSection, entry ? entry.value : saved.document || {punctuation: '', spacing: 'space', tabMm: 7.5});
                }
                return bySection.get(noteSection);
            };
            var previous = previousFor(section);
            if (insert && sameSeparator(previous, value)) continue;
            if (!value.applyToAll) entries[names[i]] = sectionEntry(this, saved.sections, section);
            var stateChanged = value.applyToAll ? !sameSeparator(saved.document || {punctuation: '', spacing: 'space', tabMm: 7.5}, value) || saved.sections.length > 0 :
                !sameSeparator(entries[names[i]] ? entries[names[i]].value : previous, value);
            if (!insert) {
                var endnote = names[i] === 'endnote', notes = endnote ? this.GetEndnotesList(null, null) : this.GetFootnotesList(null, null);
                plans[names[i]] = [];
                for (var j = 0; j < notes.length; j++) {
                    var noteSection = notes[j].GetReferenceSectPr();
                    if (value.applyToAll || noteSection === section) {
                        var notePrevious = previousFor(noteSection), notePlan;
                        try { notePlan = existingSeparator(notes[j], endnote, notePrevious, value); }
                        catch (error) {
                            if (error.localNoteMark && sameSeparator(notePrevious, value)) continue;
                            throw error;
                        }
                        if (!separatorMatches(notePlan, value)) plans[names[i]].push(notePlan);
                    }
                }
            }
            if (insert || stateChanged || (plans[names[i]] || []).length) {
                separatorChanges[names[i]] = true;
                if (!value.applyToAll && !entries[names[i]] && !anchorParagraph) {
                    anchorParagraph = this.SectionsInfo.GetFirstParagraph(this.SectionsInfo.Find(section));
                    paragraphs.push(anchorParagraph);
                }
            }
        }
        for (var i = 0; i < names.length; i++) for (var j = 0; j < (plans[names[i]] || []).length; j++) paragraphs.push(plans[names[i]][j].paragraph);
        return {section: section, state: state, names: names, plans: plans, entries: entries, separatorChanges: separatorChanges, anchorParagraph: anchorParagraph, paragraphs: paragraphs};
    }
    CDocument.prototype.ApplyLocalNoteSettings = function(settings, active, insert) {
        var doc = this;
        return new Promise(function(resolve, reject) {
            var plan = prepareNoteSettings.call(doc, settings, active, insert);
            if (!plan) { resolve(false); return; }
            var types = [AscCommon.changestype_CustomPr];
            if (insert) types.push(changestype_Paragraph_Content);
            var additional = [{Type: AscCommon.changestype_2_AdditionalTypes, Types: types}];
            if (plan.paragraphs.length) additional.push({Type: AscCommon.changestype_2_ElementsArray_and_Type, Elements: plan.paragraphs, CheckType: changestype_Paragraph_Content});
            doc.IsSelectionLocked(AscCommon.changestype_Document_SectPr, additional, false, false, function(locked) {
                if (locked) { resolve(false); return; }

                var collaborative = doc.CollaborativeEditing;
                function apply() {
                    try {
                        var current = prepareNoteSettings.call(doc, settings, active, insert);
                        var checked = new Set(plan.paragraphs);
                        if (!current || current.section !== plan.section || current.paragraphs.some(function(paragraph) {
                            return !checked.has(paragraph);
                        })) { resolve(false); return; }
                        applyNoteSettings.call(doc, settings, active, insert, current);
                        resolve(true);
                    } catch (error) { reject(error); }
                }
                try {
                    // Merge accepted peer changes before replacing the shared property.
                    if (collaborative.Have_OtherChanges()) collaborative.Apply_Changes(apply);
                    else apply();
                } catch (error) { reject(error); }
            });
        });
    };
    function applyNoteSettings(settings, active, insert, plan) {
        var names = plan.names, state = plan.state;
        this.StartAction(AscDFH.historydescription_Document_SetFootnotePr);
        try {
            for (var i = 0; i < names.length; i++) {
                var name = names[i], value = settings[name];
                if (!value) continue;
                var props = new Asc.CAscFootnotePr();
                props.put_Pos(value.position);
                props.put_NumRestart(value.restart);
                if (value.format !== 'custom') { props.put_NumFormat(value.format); props.put_NumStart(value.start); }
                if (name === 'endnote') this.private_SetEndnotePr(props, value.applyToAll); else this.private_SetFootnotePr(props, value.applyToAll);
                if (!plan.separatorChanges[name]) continue;
                for (var j = 0; j < (plan.plans[name] || []).length; j++) replaceSeparator(plan.plans[name][j], value);
                var separator = {punctuation: value.punctuation, spacing: value.spacing, tabMm: value.tabMm};
                if (value.applyToAll) { state[name].document = separator; state[name].sections = []; }
                else {
                    var entry = plan.entries[name];
                    if (!entry) {
                        var anchor = '_LocalNote_' + AscCommon.CreateGUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 28);
                        var id = this.BookmarksManager.GetNewBookmarkId();
                        plan.anchorParagraph.AddToContent(0, new AscWord.CParagraphBookmark(false, id, anchor));
                        plan.anchorParagraph.AddToContent(0, new AscWord.CParagraphBookmark(true, id, anchor));
                        entry = {anchor: anchor}; state[name].sections.push(entry);
                    }
                    entry.value = separator;
                }
            }
            if (Object.keys(plan.separatorChanges).length) this.CustomProperties.AddProperty(propertyName, 22, JSON.stringify(state));
            if (insert) {
                var current = settings[active], custom = current && current.format === 'custom' ? current.mark : undefined;
                if (active === 'endnote') this._addEndnote(custom); else this._addFootnote(custom);
            }
            this.Recalculate();
        } finally { this.FinalizeAction(); }
    }
    CDocument.prototype['GetLocalNotePreferences'] = CDocument.prototype.GetLocalNotePreferences;
    CDocument.prototype['GetLocalNoteBounds'] = CDocument.prototype.GetLocalNoteBounds;
    CDocument.prototype['ApplyLocalNoteSettings'] = CDocument.prototype.ApplyLocalNoteSettings;
})();

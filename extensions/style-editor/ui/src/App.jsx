import { t, getUILanguage } from './shared/i18n/index.js';
import { nativeFontSource } from './native-font-picker.js';
import { affectsStyleOrganization, withStyleOrganization, retryStyleLock, runStyleCommand } from './panel-organization-storage.js';
import { inheritancePresentation, characterDefinitionSummary } from './inheritance-presentation.js';
import { InheritanceScope } from './shared/components/InheritanceContext.jsx';
import { inheritEditableFeatures } from './brazil-authoring.js';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { TextAlignLeftRegular, TextAlignCenterRegular, TextAlignRightRegular, TextAlignJustifyRegular, TextNumberListLtrRegular, TextBulletListTreeRegular, TextBulletListRegular, ArrowUndoRegular, ChevronUpRegular, ChevronDownRegular } from '@fluentui/react-icons';
import { AppSelect, Button, IconButton, Toggle } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { IconChoiceGroup } from './shared/components/IconChoiceGroup.jsx';
import { Island } from './Island.jsx';
import { GeneralPanel } from './GeneralPanel.jsx';
import { FontPanel } from './FontPanel.jsx';
import { LanguagePanel } from './LanguagePanel.jsx';
import { ParagraphPanel } from './ParagraphPanel.jsx';
import { lastLineProfile, encodeLastLineProfile, lastLineError } from './last-line-profile.js';
import { TabsPanel } from './TabsPanel.jsx';
import { pointToMM, mmToPoints } from './paragraph-properties.js';
import { tabState, prepareTabForm, removeTabChanges, inheritTabChanges } from './tabs-state.js';
import { BorderPanel } from './BorderPanel.jsx';
import { inheritAllCharacters } from './character-inheritance.js';
import { StyleProperty } from './shared/components/StyleProperty.jsx';
import { nameError, styleTypes, hasParagraphChanges } from './general.js';
import { availableListLevel, numberingKind } from './numbering-model.js';
import { ListEditor } from './ListEditor.jsx';
import { NativePreview } from './NativePreview.jsx';
import { createNativePreviewScene } from './native-preview-scene.js';
import { readNativeSceneStyle } from './native-scene-style.js';
import { editorThemeType } from './theme-state.js';
import { labelNativePluginWindow } from './native-window-label.js';
import { installNativeWindowDrag, nativeWindowHost, placeNativeWindow, centerNativeWindow } from './native-window-drag.js';
import { PREVIEW_MIN_WINDOW_WIDTH, readWindowState, saveWindowState, setNativeWindowCollapsed, styleNativeWindow, shouldRestoreCollapsed } from './native-window-state.js';
import { switchBlocked, stashEntry, pendingStyleNames, orderForApply, applyResults } from './style-draft-set.js';
import { writeStyleBatch, assertStyleWritable, rebaseNumbering } from './style-apply-batch.js';
import { readStyleData } from './read-style-data.js';
import { nativeNumberingLevels } from './native-numbering.js';
import { mergePropertyDraft, mergeLevelChanges, markerValues, markerSources } from './numbering-draft-state.js';
import './shared/lib/focus-modality.js';
import './tokens.css';
import './controls.css';
import './dialog.css';
import './editor-layout.css';
import './table.css';
import { TablePanel } from './TablePanel.jsx';
import { ShadingPanel } from './ShadingPanel.jsx';
import { StyleSummary } from './StyleSummary.jsx';
import { nativePropertyState } from './native-property-state.js';
import { stylePagesFor, stylePageAllowed, nextStylePage, availableStylePage } from './style-pages.js';
import { changeSelectedTextCase, textCaseOptions } from './text-case-command.js';

const options = entries => entries.map(([value, label]) => ({ value, label }));
const languages = options([['pt-BR', t('editor.language.ptBR')], ['pt-PT', t('editor.language.ptPT')], ['en-US', t('editor.language.enUS')], ['en-GB', t('editor.language.enGB')], ['es-ES', t('editor.language.spanish')], ['fr-FR', t('editor.language.french')], ['de-DE', t('editor.language.german')]]);
const highlights = options([['none', t('common.none')], ['yellow', t('editor.colors.yellow')], ['green', t('editor.colors.green')], ['cyan', t('editor.colors.cyan')], ['magenta', t('editor.colors.magenta')], ['red', t('editor.colors.red')], ['blue', t('editor.colors.blue')], ['darkBlue', t('editor.colors.darkBlue')], ['darkCyan', t('editor.colors.darkCyan')], ['darkGreen', t('editor.colors.darkGreen')], ['darkMagenta', t('editor.colors.darkMagenta')], ['darkRed', t('editor.colors.darkRed')], ['darkYellow', t('editor.colors.darkYellow')], ['darkGray', t('editor.colors.darkGray')], ['lightGray', t('editor.colors.lightGray')], ['white', t('editor.colors.white')], ['black', t('editor.colors.black')]]);
const alignments = [['left', t('editor.align.left'), TextAlignLeftRegular], ['center', t('editor.align.center'), TextAlignCenterRegular], ['right', t('editor.align.right'), TextAlignRightRegular], ['both', t('editor.align.justify'), TextAlignJustifyRegular]];
const units = { fontSize: 2, left: 20, right: 20, firstLine: 20, before: 20, after: 20, tracking: 20, position: 2 };
const closeWindow = () => Asc.plugin.windowID ? Asc.plugin.sendToPlugin('styleDialogClose', {}) : Asc.plugin.executeCommand('close', '');
const windowStorage = () => { try { return window.parent.localStorage; } catch { return null; } };
const load = name => readStyleData(window.parent, window.readStyle, { styleName: name });
const emptyLevelForm = () => ({ position: null, pending: false, editor: { position: 36, alignment: 'Left', leader: 'None' } });
const scopeFor = (snapshot, draft, type) => {
  const changes = { ...draft };
  delete changes.type; delete changes.newStyle; delete changes.copy;
  if (draft.newStyle || draft.copy) {
    delete changes.name; delete changes.base;
    return { uiLanguage: getUILanguage(), styleCreate: { name: draft.name, type, ...(!draft.newStyle ? { sourceId: snapshot.id, sourceDefinition: snapshot.definition } : {}), base: draft.base ?? null, changes } };
  }
  const styleTypography = snapshot.nativeParagraph && {
    paragraph: snapshot.nativeParagraph.own,
    noIndentAfter: snapshot.noIndentAfterState?.own,
    noSpacingAfter: snapshot.noSpacingAfterState?.own,
  };
  return { uiLanguage: getUILanguage(), styleName: snapshot.name, styleDefinition: snapshot.definition, styleChanges: changes, styleTypography };
};

function App({ initial }) {
  const [snapshot, setSnapshot] = useState(initial);
  const [draft, setDraft] = useState(() => new URLSearchParams(location.search).get('newStyle') === '1' ? { newStyle: true, type: 'character', name: '', base: null } : {});
  const [fontNames, setFontNames] = useState(() => {
    const catalog = nativeFontSource()?.toolbar.store.toJSON() || [];
    return catalog.filter(font => !font.cloneid).map(font => font.name);
  });
  const [active, setActive] = useState('general');
  const [fontSection, setFontSection] = useState('basic');
  const [fontResourceTags, setFontResourceTags] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useState(() => editorThemeType(Asc.plugin.theme, new URLSearchParams(location.search).get('theme-type')));
  const [tabDraft, setTabDraft] = useState({ position: 36, alignment: 'Left', leader: 'None' });
  const [tabPosition, setTabPosition] = useState(null);
  const [tabPending, setTabPending] = useState(false);
  const [numbering, setNumbering] = useState(null);
  const [editingLevel, setEditingLevel] = useState(0);
  const [numberingView, setNumberingView] = useState('basic');
  const markerFontBaseline = useRef(null);
  const markerFontOpen = numberingView === 'font' && markerFontBaseline.current !== null;
  const [borderSide, setBorderSide] = useState('Bottom');
  const [tableArea, setTableArea] = useState('wholeTable');
  const [levelForm, setLevelForm] = useState(emptyLevelForm);
  const drafts = useRef(new Map());
  const restoringEntry = useRef(false);
  const keepLevelAfterRefresh = useRef(null);
  const writtenLists = useRef(new Set()); // lists this window changed; later drafts rebase on them
  const [collapsed, setCollapsed] = useState(false);
  const collapsedRef = useRef(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const dialog = useRef(null);
  const windowDragCleanup = useRef(null);
  const collapseWindow = next => {
    collapsedRef.current = next;
    setCollapsed(next);
    const frame = window.frameElement, { host, view } = nativeWindowHost(frame);
    setNativeWindowCollapsed(frame, next);
    if (host && view) {
      const rect = host.getBoundingClientRect();
      if (!next) placeNativeWindow(host, view, rect.left, rect.top);
    }
    saveWindowState(windowStorage(), { collapsed: next });
  };
  useEffect(() => {
    let timer;
    const resize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => saveWindowState(windowStorage(), { wide: window.innerWidth >= PREVIEW_MIN_WINDOW_WIDTH }), 120);
    };
    window.addEventListener('resize', resize);
    return () => { window.removeEventListener('resize', resize); clearTimeout(timer); };
  }, []);
  const attachDialog = useCallback(node => {
    windowDragCleanup.current?.();
    windowDragCleanup.current = null;
    dialog.current = node;
    if (node) {
      const frame = window.frameElement, { host, view } = nativeWindowHost(frame);
      styleNativeWindow(frame, node);
      setNativeWindowCollapsed(frame, false);
      const saved = readWindowState(windowStorage());
      if (host && view) centerNativeWindow(host, view);
      if (shouldRestoreCollapsed(saved, { creating: Boolean(draft.newStyle || draft.copy), markerFontOpen })) collapseWindow(true);
      // Keep viewport clamping before the first drag without persisting position.
      windowDragCleanup.current = installNativeWindowDrag(frame, node.querySelector('.sd-dialog-header'), { onDrop: () => {} });
    }
  }, []);
  const creatingStyle = Boolean(draft.newStyle || draft.copy);
  const headerLocked = busy || creatingStyle || markerFontOpen;
  const editingType = draft.type || snapshot.type;
  const paragraph = editingType === 'paragraph';
  const lastLineValue = draft.paragraphNative?.LastLineAdjustment;
  const lastLineDraft = lastLineValue == null ? undefined : lastLineProfile(lastLineValue);
  const lastLineValidation = lastLineDraft ? lastLineError(lastLineDraft) : '';
  const previewChanges = changes => {
    if (!lastLineValidation) return changes;
    const { LastLineAdjustment, ...rest } = changes.paragraphNative;
    const safe = { ...changes };
    if (Object.keys(rest).length) safe.paragraphNative = rest;
    else delete safe.paragraphNative;
    return safe;
  };
  const compose = changes => {
    const prepared = readStyleData(window.parent, window.writeStyle, { ...scopeFor(snapshot, changes, editingType), stylePreview: true });
    const scene = createNativePreviewScene(window.parent, prepared, { contextStyleId: snapshot.paragraphContext?.id });
    return { prepared, snapshot: readNativeSceneStyle(window.parent, scene, window.readStyle, snapshot.paragraphContext?.id) };
  };
  const composition = useMemo(() => {
    try {
      const changes = previewChanges(draft);
      return Object.keys(changes).length ? compose(changes) : { snapshot };
    } catch (error) { return { error: error.message }; }
  }, [snapshot, draft, editingType, lastLineValidation]);
  const tabFoundation = useMemo(() => {
    if (!draft.tabChanges || composition.error) return composition.snapshot?.nativeTabs;
    try { const { tabChanges, ...changes } = draft; return compose(changes).snapshot.nativeTabs; }
    catch { return undefined; }
  }, [composition, snapshot, draft, editingType]);
  const nativeSnapshot = composition.snapshot || snapshot;
  const editingSnapshot = { ...nativeSnapshot, name: snapshot.name, catalog: snapshot.catalog, id: creatingStyle ? undefined : snapshot.id, nativeTabs: tabFoundation || nativeSnapshot.nativeTabs };
  const nativeTextState = editingSnapshot.nativeText;
  const nativeParagraphState = editingSnapshot.nativeParagraph;
  const character = nativeTextState ? { values: markerValues(nativeTextState.values), sources: markerSources(nativeTextState.sources), inheritedFontFeatures: nativeTextState.inherited.FontFeatures } : { values: {}, sources: {} };
  const nativeTabState = tabState(editingSnapshot.nativeTabs, draft.tabChanges);
  const inheritanceEnabled = snapshot.inheritanceCapabilities?.nativeReset;
  const value = key => key in character.values ? character.values[key] : editingSnapshot.values[key];
  const inherit = key => updateMany({ [key]: null });
  const display = key => value(key) == null ? undefined : typeof value(key) === 'number' ? value(key) / (units[key] || 1) : value(key);
  const renameError = composition.error || ('name' in draft ? nameError(draft.name, snapshot.catalog, creatingStyle ? undefined : snapshot.id) : '');
  const updateMany = patch => {
    if ('base' in patch && patch.base !== draft.base) { keepLevelAfterRefresh.current = null; setNumbering(null); }
    setDraft(current => mergePropertyDraft(current, patch)); setMessage('');
  };
  const update = (key, next) => { setDraft(current => ({ ...current, [key]: next })); setMessage(''); };
  const number = (key, label, min = 0, max = 1584, step = .5) => <NumberField label={label} value={display(key)} unit="pt" min={min} max={max} step={step} onValueChange={next => update(key, Math.round(next * (units[key] || 1)))} />;
  const choose = (key, label, choices) => <PropertyRow label={label}><AppSelect label={label} {...(inheritanceEnabled && key === 'language' ? { inherited: character.sources.language?.kind !== 'self', onInherit: () => inherit('language') } : {})} className="sd-wide" value={value(key) ?? ''} options={value(key) == null ? [{ value: '', label: key === 'outline' ? t('editor.paragraph.bodyText') : t('common.automatic'), disabled: true }, ...choices] : choices} onValueChange={next => update(key, next)} /></PropertyRow>;
  const toggle = (key, label) => <Toggle label={label} value={Boolean(value(key))} onValueChange={next => update(key, next)} />;
  const allowed = id => stylePageAllowed(id, editingType, { markerFontOpen, hasNumbering: numbering ? Boolean(selectedList) : true });
  const selectedList = draft.numbering?.remove ? undefined : draft.numbering?.create ? { id: '__new__', name: t('editor.numbering.newList'), editable: true, levels: draft.numbering.levels, nativeLevels: draft.numbering.nativeLevels, bindings: [] } : numbering?.lists.find(list => list.id === (draft.numbering?.id || numbering.current?.id));
  const inheritedList = numbering?.current?.inheritedFrom && numbering.lists.find(list => list.id === numbering.current.id);
  const showInheritedList = Boolean(inheritedList && !draft.numbering);
  useEffect(() => {
    if (numbering === null && active === 'numbering-font') return;
    const next = availableStylePage(active, editingType, { markerFontOpen, hasNumbering: Boolean(selectedList) });
    if (next !== active) setActive(next);
  }, [active, editingType, markerFontOpen, numbering === null, selectedList?.id]);
  const selectedLevel = draft.numbering?.level ?? numbering?.current?.level ?? 0;
  const levelDelta = draft.numbering?.levelChanges?.find(item => item.index === editingLevel);
  const levelRead = useMemo(() => {
    if (!selectedList || showInheritedList) return {};
    try { return { snapshot: readStyleData(window.parent, window.readNumberingLevel, { id: selectedList.id, index: editingLevel, styleName: snapshot.name, nativeLevels: draft.numbering?.nativeLevels, ...('styleId' in (levelDelta || {}) ? { contextStyleId: levelDelta.styleId } : {}) }) }; }
    catch (error) { return { error: error.message }; }
  }, [selectedList?.id, selectedList?.definition, showInheritedList, editingLevel, snapshot, draft.numbering?.nativeLevels, levelDelta?.styleId]);
  const levelPending = levelForm.pending;
  const dirty = Object.keys(draft).length > 0 || tabPending || levelPending;
  const pendingNames = pendingStyleNames(drafts.current, snapshot.name, dirty && !creatingStyle, snapshot.catalog);
  const pendingKey = pendingNames.join('\n');
  const styleOptions = useMemo(() => snapshot.catalog.map(item => ({ value: item.name, label: item.name, ...(pendingNames.includes(item.name) ? { badge: t('common.changed') } : {}) })), [snapshot.catalog, pendingKey]);
  const pendingLabel = pendingNames.length === 1 ? t('editor.pending.one') : t('editor.pending.many', [pendingNames.length]);
  const pendingStatus = `${pendingLabel} · ${pendingNames.slice(0, 3).join(', ')}${pendingNames.length > 3 ? '…' : ''}`;
  // Creating a style writes only the new one; stashed drafts wait for Aplicar tudo.
  const multiStyle = drafts.current.size > 0 && !creatingStyle;
  const close = () => {
    if (busy) return;
    if (drafts.current.size || pendingNames.length >= 2) { if (collapsed) collapseWindow(false); setConfirmClose(true); }
    else closeWindow();
  };
  const hostRequests = useRef({});
  useEffect(() => {
    const request = () => hostRequests.current.close();
    Asc.plugin.button = request;
    Asc.plugin.attachEvent('styleDialogRequestClose', request);
    Asc.plugin.attachEvent('styleDialogTheme', next => setTheme(editorThemeType(next)));
    Asc.plugin.attachEvent('styleDialogSwitch', data => { if (data?.name) hostRequests.current.changeStyle(data.name); });
    return () => { Asc.plugin.button = closeWindow; Asc.plugin.attachEvent('styleDialogRequestClose', closeWindow); Asc.plugin.detachEvent('styleDialogSwitch'); Asc.plugin.detachEvent('styleDialogTheme'); };
  }, []);
  const levelChangesPending = Boolean(draft.numbering?.levelChanges?.length || levelPending);
  const withLevelChange = (current, patch) => {
    const numberingDraft = current.numbering || { id: selectedList.id, level: selectedLevel, baseline: selectedList.definition, levels: [], attachToStyle: false };
    return { ...current, numbering: { ...numberingDraft, levelChanges: mergeLevelChanges(numberingDraft.levelChanges, patch) } };
  };
  const updateLevel = patch => { setDraft(current => {
    const next = withLevelChange(current, patch);
    if (patch.styleId === snapshot.id) next.numbering = { ...next.numbering, level: patch.index, attachToStyle: Boolean(next.numbering.create) };
    else if ('styleId' in patch && patch.index === selectedLevel && numbering?.current?.id === selectedList.id && numbering.current.level === patch.index) next.numbering = { ...next.numbering, attachToStyle: false };
    return next;
  }); setMessage(''); };
  const prepareLevelTabs = (asNew = false) => {
    const operations = prepareTabForm(levelRead.snapshot?.nativeTabs, levelDelta?.properties?.tabChanges, asNew ? { ...levelForm, pending: true, position: null } : levelForm);
    return operations ? { index: editingLevel, properties: { tabChanges: operations } } : null;
  };
  const commitLevelTabs = (asNew = false) => { const patch = prepareLevelTabs(asNew); if (patch) updateLevel(patch); setLevelForm(current => ({ ...current, pending: false })); };
  const selectNumberingView = next => {
    try {
      if (next === 'font') { const tabs = prepareLevelTabs(); markerFontBaseline.current = tabs ? withLevelChange(draft, tabs) : draft; }
      commitLevelTabs(); setNumberingView(next); if (next === 'font') setActive('numbering-font'); return true;
    }
    catch (error) { setMessage(error.message); return false; }
  };

  const finishMarkerFont = confirm => {
    if (!confirm && markerFontBaseline.current) setDraft(markerFontBaseline.current);
    markerFontBaseline.current = null;
    setNumberingView('basic'); setActive('numbering'); setMessage('');
  };


  useEffect(() => { document.documentElement.dataset.theme = theme; styleNativeWindow(window.frameElement, dialog.current); }, [theme]);
  useEffect(() => {
    const selector = markerFontOpen
      ? '.sd-font-marker [data-font-picker], .sd-font-marker input.sd-catalog-input'
      : '.sd-marker-advanced-trigger';
    dialog.current?.querySelector(selector)?.focus();
  }, [markerFontOpen]);
  useEffect(() => labelNativePluginWindow(window.frameElement, markerFontOpen ? t('editor.numberingFont') : t('editor.title')), [creatingStyle, markerFontOpen]);
  useEffect(() => {
    let mounted = true;
    Asc.plugin.executeMethod('GetFontList', null, fonts => {
      if (mounted && Array.isArray(fonts)) setFontNames([...new Set(fonts.map(font => font.m_wsFontName).filter(name => typeof name === 'string' && name))]);
    });
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    Asc.plugin.onThemeChanged = next => setTheme(editorThemeType(next));
    return () => { Asc.plugin.onThemeChanged = undefined; };
  }, []);

  useEffect(() => {
    const restoring = restoringEntry.current;
    restoringEntry.current = false;
    if (!['paragraph', 'numbering'].includes(editingType) || !['numbering', 'numbering-font'].includes(active) || numbering !== null) return;
    try {
      const draftBase = editingType === 'paragraph' && 'base' in draft;
      const lists = creatingStyle && !(editingType === 'paragraph' && draft.base) ? { lists: [], current: null } :
        readStyleData(window.parent, window.readNumbering, { styleName: snapshot.name,
          ...(draftBase ? { base: draft.base, newStyle: creatingStyle } : {}) });
      setNumbering(lists);
      // changeStyle clears numbering; an Apply refresh or a restored draft keeps the chosen level.
      if (keepLevelAfterRefresh.current !== null) {
        setEditingLevel(keepLevelAfterRefresh.current); keepLevelAfterRefresh.current = null;
      } else if (numbering === null && !restoring) setEditingLevel(draft.numbering?.level ?? lists.current?.level ?? 0);
    } catch (error) { setMessage(error.message); }
  }, [snapshot, editingType, creatingStyle, active, numbering, draft.base, draft.numbering?.level]);
  const activate = async id => {
    if (!allowed(id)) return false;
    if (id !== active && ['numbering', 'numbering-font'].includes(active)) {
      try { commitLevelTabs(); } catch (error) { setMessage(error.message); return false; }
    }
    if (id === 'numbering-font') setNumberingView('font');
    else if (!markerFontOpen) setNumberingView('basic');
    setActive(id); return true;
  };
  const resetDraft = () => {
    keepLevelAfterRefresh.current = null;
    setDraft({}); setNumbering(null); setTabPosition(null); setTabPending(false); setTabDraft({ position: 36, alignment: 'Left', leader: 'None' }); setLevelForm(emptyLevelForm()); setEditingLevel(0);
    setNumberingView('basic'); markerFontBaseline.current = null; setBorderSide('Bottom'); setTableArea('wholeTable'); setMessage('');
  };
  const currentEntry = () => ({ snapshot, draft: pendingChanges(), tabPosition, tabDraft, tabPending: false, levelForm: { ...levelForm, pending: false }, editingLevel, numbering, borderSide, tableArea, active });
  const discard = all => {
    if (busy) return;
    if (all) drafts.current.clear();
    resetDraft();
    // Reset numbering without changing the current style snapshot.
    if (['paragraph', 'numbering'].includes(snapshot.type) && ['numbering', 'numbering-font'].includes(active)) {
      try { const lists = readStyleData(window.parent, window.readNumbering, { styleName: snapshot.name }); setNumbering(lists); setEditingLevel(lists.current?.level ?? 0); }
      catch (error) { setMessage(error.message); }
    }
  };
  const changeStyle = async name => {
    if (busy || name === snapshot.name) return;
    const warn = text => { setMessage(text); if (collapsedRef.current) collapseWindow(false); }; // the footer is hidden while collapsed
    if (switchBlocked({ creating: creatingStyle, newList: draft.numbering?.create, markerFontOpen })) { warn(t('errors.styleSwitchPending')); return; }
    if (lastLineValidation) { warn(lastLineValidation); return; }
    setBusy(true);
    try {
      const entry = dirty ? currentEntry() : null;
      const saved = drafts.current.get(name);
      // A stashed draft is a delta: restore it on the style as the document has it now.
      const next = await load(name);
      keepLevelAfterRefresh.current = null;
      if (entry) stashEntry(drafts.current, snapshot.name, entry); else drafts.current.delete(snapshot.name);
      drafts.current.delete(name);
      setSnapshot(next); setTabPending(false); setMessage(''); setNumberingView('basic');
      if (saved) {
        restoringEntry.current = true;
        setDraft(saved.draft); setTabPosition(saved.tabPosition); setTabDraft(saved.tabDraft); setLevelForm(saved.levelForm); setEditingLevel(saved.editingLevel);
        setNumbering(saved.numbering); setBorderSide(saved.borderSide); setTableArea(saved.tableArea); setActive(saved.active);
      } else {
        resetDraft();
        if (!stylePageAllowed(active, next.type)) setActive('general');
      }
    } catch (error) { warn(error.message); }
    finally { setBusy(false); }
  };
  hostRequests.current = { close, changeStyle };
  const applyAll = async finish => {
    if (busy || markerFontOpen) return;
    setBusy(true);
    const entries = [...drafts.current.values()], results = [], batch = [];
    try {
      if (dirty) {
        try { entries.push(currentEntry()); }
        catch (error) { entries.push({ snapshot, draft }); results.push({ name: snapshot.name, ok: false, error: error.message }); }
      }
      const api = window.parent.AscBuilder.Word.Api;
      for (const entry of orderForApply(entries, snapshot.catalog)) {
        const name = entry.snapshot.name;
        if (results.some(result => result.name === name)) continue;
        try {
          const scope = rebaseNumbering(api, scopeFor(entry.snapshot, entry.draft, entry.draft.type || entry.snapshot.type), writtenLists.current, window.readNumbering);
          assertStyleWritable(api, scope);
          const error = name === snapshot.name ? renameError || lastLineValidation : 'name' in entry.draft ? nameError(entry.draft.name, snapshot.catalog, entry.snapshot.id) : '';
          if (error) throw Error(error);
          readStyleData(window.parent, window.writeStyle, scope);
          batch.push({ name, scope });
        } catch (error) { results.push({ name, ok: false, error: error.message }); }
      }
      if (batch.length) {
        const organization = batch.some(({ scope }) => affectsStyleOrganization(scope.styleChanges));
        try {
          const result = await retryStyleLock(() => runStyleCommand(api, (api, scopes) => writeStyleBatch(api, scopes, window.writeStyle, undefined, window.readNumbering, writtenLists.current), batch, { styles: true, organization }));
          results.push(...result.results);
        } catch (error) { results.push(...batch.map(({ name }) => ({ name, ok: false, error: error.message }))); }
      }
      const outcome = applyResults(entries, results);
      for (const entry of outcome.applied) drafts.current.delete(entry.snapshot.name);
      const current = outcome.applied.find(entry => entry.snapshot.name === snapshot.name);
      if (current) {
        resetDraft();
        setSnapshot(await load(current.appliedName));
      } else if (outcome.applied.length) {
        try {
          setSnapshot(await load(snapshot.name));
          keepLevelAfterRefresh.current = editingLevel;
          setNumbering(null);
        } catch { setSnapshot({ ...snapshot, catalog: (await load(outcome.applied[0].appliedName)).catalog }); } // current style was removed
      }
      setMessage(outcome.message || t('editor.applied'));
      if (outcome.message && collapsed) collapseWindow(false);
      if (finish && !outcome.remaining.length) closeWindow();
    } catch (error) { setMessage(error.message); if (collapsed) collapseWindow(false); }
    finally { setBusy(false); }
  };
  const apply = async finish => {
    if (multiStyle) return applyAll(finish);
    if (busy || lastLineValidation) return;
    if (!dirty) { if (finish) close(); return; }
    if (renameError) { setMessage(renameError); setActive('general'); return; }
    setBusy(true);
    try {
      const api = window.parent.AscBuilder.Word.Api;
      const pendingScope = rebaseNumbering(api, scopeFor(snapshot, pendingChanges(), editingType), writtenLists.current, window.readNumbering);
      assertStyleWritable(api, pendingScope);
      const { scope, changesOrganization } = withStyleOrganization(api, pendingScope);
      const command = creatingStyle ? window.createStyle : window.writeStyle;
      readStyleData(window.parent, command, scope);
      const applied = await retryStyleLock(() => runStyleCommand(api, command, scope, { styles: true, organization: changesOrganization }));
      if (scope.styleChanges?.numbering?.id) writtenLists.current.add(scope.styleChanges.numbering.id);
      if (finish && !drafts.current.size) { closeWindow(); return; }
      setSnapshot(await load(applied.name || snapshot.name)); keepLevelAfterRefresh.current = null; setNumbering(null); setDraft({}); setTabPending(false); setTabPosition(null); setLevelForm(emptyLevelForm());
      setMessage(t('editor.applied'));
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const selectList = (id, level) => {
    if (id !== selectedList?.id) { setLevelForm(emptyLevelForm()); setEditingLevel(level ?? 0); }
    if (id === '__none__') { update('numbering', { remove: true }); return; }
    if (id === '__new__') { update('numbering', { ...draft.numbering, level: level ?? selectedLevel }); return; }
    const list = numbering.lists.find(item => item.id === id);
    update('numbering', { ...(draft.numbering?.id === id ? draft.numbering : {}), id, level: level ?? availableListLevel(list, snapshot.name), baseline: list.definition, levels: [], attachToStyle: true });
  };
  const createList = kind => {
    try { update('numbering', { id: '__new__', create: kind === 'bullet' ? 'bullet' : 'numbered', level: 0, levels: [], nativeLevels: nativeNumberingLevels(window.parent, kind) }); setEditingLevel(0); setLevelForm(emptyLevelForm()); }
    catch (error) { setMessage(error.message); }
  };
  const selectListKind = kind => {
    if (kind === 'inherited' && inheritedList) {
      setDraft(({ numbering: _list, ...rest }) => rest);
      setEditingLevel(numbering.current.level);
      setLevelForm(emptyLevelForm());
      setMessage('');
      return;
    }
    if (kind === 'none') { selectList('__none__'); return; }
    if (!selectedList || showInheritedList) { createList(kind === 'hierarchy' ? 'hierarchy' : 'numbered'); return; }
    // Change native level patterns explicitly; retain fonts, positions, overrides
    // and reciprocal style bindings instead of replacing the shared list.
    try {
      commitLevelTabs();
      setDraft(current => {
        const previous = current.numbering || {id:selectedList.id,level:selectedLevel,baseline:selectedList.definition,levels:[],attachToStyle:false};
        let levelChanges = previous.levelChanges;
        for (let index=0;index<9;index++) levelChanges=mergeLevelChanges(levelChanges,{index,format:'decimal',start:1,text:(kind==='hierarchy'?Array.from({length:index+1},(_,i)=>'%'+(i+1)).join('.'):'%'+(index+1))+'.'});
        return {...current,numbering:{...previous,levelChanges}};
      });
      setMessage('');
    } catch (error) { setMessage(error.message); }
  };
  const prepareTabChanges = (asNew = false) => {
    return prepareTabForm(editingSnapshot.nativeTabs, draft.tabChanges, { pending: true, position: asNew ? null : tabPosition, editor: tabDraft });
  };
  const addTab = (asNew = false) => {
    try { update('tabChanges', prepareTabChanges(asNew)); setTabPosition(tabDraft.position * pointToMM); setTabPending(false); return true; }
    catch (error) { setMessage(error.message); return false; }
  };
  const selectTab = row => {
    if (tabPending && !addTab()) return;
    const native = editingSnapshot.nativeTabs;
    setTabPosition(row.position); setTabPending(false);
    setTabDraft({ position: mmToPoints(row.position), alignment: Object.keys(native.types).find(key => native.types[key] === row.alignment), leader: Object.keys(native.leaders).find(key => native.leaders[key] === row.leader) });
  };
  const newTab = () => {
    if (tabPending && !addTab()) return;
    setTabPosition(null); setTabPending(false); setTabDraft({ position: 36, alignment: 'Left', leader: 'None' });
  };
  const removeTab = row => {
    update('tabChanges', removeTabChanges(editingSnapshot.nativeTabs, draft.tabChanges || [], row)); setTabPosition(null); setTabPending(false);
  };
  const restoreTab = position => {
    update('tabChanges', inheritTabChanges(draft.tabChanges || [], position)); setTabPosition(null); setTabPending(false);
  };
  const pendingChanges = () => {
    const patch = prepareLevelTabs();
    const changes = patch ? withLevelChange(draft, patch) : { ...draft };
    if (tabPending) changes.tabChanges = prepareTabChanges();
    return changes;
  };
  const newStyle = () => {
    keepLevelAfterRefresh.current = null;
    setDraft({ newStyle: true, type: 'character', name: '', base: null }); setActive('general'); setNumbering(null);
    setTabPosition(null); setTabPending(false); setTabDraft({ position: 36, alignment: 'Left', leader: 'None' }); setLevelForm(emptyLevelForm()); setEditingLevel(0); setMessage('');
  };
  const changeType = type => {
    if (type === editingType) return;
    if (type === 'character' && (hasParagraphChanges(draft) || tabPending || levelPending)) { setMessage(t('errors.copyParagraphPending')); return; }
    if (type === 'numbering' && (Object.keys(draft).some(key => !['name', 'type', 'base', 'newStyle', 'copy', 'styleMeta'].includes(key)) || 'next' in (draft.styleMeta || {}) || tabPending || levelPending)) { setMessage(t('errors.createNumberingPending')); return; }
    updateMany({ type, copy: !draft.newStyle, name: creatingStyle ? draft.name : '', base: null }); keepLevelAfterRefresh.current = null; setNumbering(null); setLevelForm(emptyLevelForm());
  };
  const previewRequest = useMemo(() => () => {
    try { return { ...(!tabPending && !levelForm.pending ? { prepared: composition.prepared } : {}), scope: { ...scopeFor(snapshot, previewChanges(pendingChanges()), editingType), stylePreview: true } }; }
    catch (error) { return { error: error.message }; }
  }, [snapshot, draft, composition, tabPending, tabPosition, tabDraft, levelForm, levelRead, selectedList?.id, selectedLevel, editingLevel]);
  const inheritedOwner = editingSnapshot.catalog.find(item => item.id === editingSnapshot.base);
  const fallbackOrigin = inheritedOwner ? { kind: 'base', name: inheritedOwner.name } : editingType === 'character' ? { kind: 'paragraph', name: editingSnapshot.paragraphContext?.name } : { kind: 'document' };
  const fontProps = { onFeatureTagsChange: setFontResourceTags, onSectionChange: setFontSection, nativeState: nativeTextState, themeColors: editingSnapshot.themeColors, inheritanceEnabled, sources: character.sources, onInherit: inherit, values: character.values, fonts: fontNames, highlights, onChange: updateMany, fontFeaturesSupported: snapshot.fontFeaturesSupported, ownFontFeatures: nativeTextState?.own.FontFeatures, inheritedFontFeatures: character.inheritedFontFeatures };
  const listProps = { view: 'basic', onViewChange: selectNumberingView, disabled: busy, list: selectedList, bindingLevel: selectedLevel, currentStyle: snapshot, index: editingLevel, onIndexChange: setEditingLevel, read: levelRead, tabForm: levelForm, onTabFormChange: setLevelForm, onCommitTabs: commitLevelTabs, draft: draft.numbering, fonts: fontNames, highlights, fontFeaturesSupported: snapshot.fontFeaturesSupported, onLevelChange: updateLevel, onError: setMessage, onListTypeChange: selectListKind,
    inherited: inheritedList ? { active: showInheritedList, kind: numberingKind(inheritedList), name: numbering.current.inheritedFrom, level: numbering.current.level } : undefined };
  const font = page => nativeTextState ? <FontPanel {...fontProps} page={page} /> : <p className="sd-info" role="status">{t('errors.nativeFont')}</p>;
  const marker = page => selectedList && !showInheritedList ? <ListEditor {...listProps} view="font" fontPage={page} /> : <Island title={t('editor.numbering.levelMarker')}><p className="sd-info">{showInheritedList ? t('editor.numbering.inheritedFont', [numbering.current.inheritedFrom]) : t('editor.numbering.noneInStyle')}</p></Island>;
  const markerContext = markerFontOpen || active === 'numbering-font' || editingType === 'numbering';
  const previewPage = active === 'numbering' || markerContext ? 'numbering' : ['spacing', 'flow', 'composition', 'optical'].includes(active) ? 'paragraph' : ['effects', 'color', 'position', 'case', 'features'].includes(active) ? 'font' : active;
  const pages = stylePagesFor(editingType);
  const currentPage = pages.find(page => page.id === active);
  return <InheritanceScope enabled={editingType === 'character' && active !== 'general' && !markerFontOpen} presentation={editingType === 'character' ? 'character' : 'paragraph'} source={fallbackOrigin}><Dialog.Root open modal={false} onOpenChange={(next, details) => { if (!next) { if (!['escape-key', 'close-press'].includes(details.reason)) { details.cancel(); return; } if (busy || details.reason === 'escape-key' && (details.event?.defaultPrevented || details.event?.target?.closest?.('[role=menu], [role=listbox], [role=combobox][aria-expanded=true]'))) details.cancel(); else if (markerFontOpen) { details.cancel(); finishMarkerFont(false); } else close(); } }}>
    <Dialog.Portal container={document.getElementById('root')} className="app-shell style-editor-root">
    <Dialog.Popup render={<section />} ref={attachDialog} className={'document-dialog sd-dialog sd-editorial' + (markerFontOpen ? ' sd-numbering-font' : '') + (collapsed ? ' is-collapsed' : '')} data-panel={active} data-style-context={editingType === 'character' ? 'character' : 'paragraph'} aria-labelledby="dialog-title" aria-busy={busy}
      initialFocus={() => dialog.current?.querySelector(collapsedRef.current ? '.sd-dialog-header button:not(:disabled)' : '[role=tab][aria-selected=true]')} finalFocus={false}>
    <header className="document-dialog-header sd-dialog-header"><span className="sd-drag-grip" aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <i key={index} />)}</span><h2 id="dialog-title">{markerFontOpen ? t('editor.numberingFont') : t('editor.title')}</h2>{markerFontOpen && <span className="sd-marker-font-context">{t('editor.numbering.fontContext', [editingLevel + 1, levelRead.snapshot?.styles.find(style => style.id === (levelDelta && 'styleId' in levelDelta ? levelDelta.styleId : draft.numbering?.create && editingLevel === selectedLevel ? snapshot.id : levelRead.snapshot?.boundStyleId))?.name || t('editor.unlinked')])}</span>}<AppSelect className="sd-style-switch" label={t('editor.selectStyle')} disabled={headerLocked} value={snapshot.name} options={styleOptions} onValueChange={changeStyle} onOpenChange={open => { if (open && collapsed && !busy) collapseWindow(false); }} /><IconButton label={collapsed ? t('common.expand') : t('common.collapse')} aria-expanded={!collapsed} disabled={headerLocked} onClick={() => { if (!headerLocked) collapseWindow(!collapsed); }}>{collapsed ? <ChevronDownRegular aria-hidden="true" /> : <ChevronUpRegular aria-hidden="true" />}</IconButton>{collapsed && pendingNames.length > 0 && <><span className="sd-collapsed-status" role="status">{pendingLabel}</span><Button variant="primary" disabled={headerLocked} onClick={() => applyAll(false)}>{t('editor.applyAll')}</Button></>}</header>
    {!collapsed && <><div className="sd-body">
      <nav className="sd-navigation" role="tablist" aria-orientation="vertical" aria-label={t('editor.formatting')} onKeyDown={event => {
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault(); const next = nextStylePage(active, event.key, editingType, { markerFontOpen, hasNumbering: numbering ? Boolean(selectedList) : true });
        activate(next).then(changed => { if (changed) dialog.current?.querySelector('#tab-' + next)?.focus(); });
      }}>{pages.map(page => <Fragment key={page.id}>{page.group && <h3 role="presentation">{page.group}</h3>}<button id={'tab-' + page.id} type="button" role="tab" className={(page.category || ['general', 'numbering', ...(editingType === 'table' ? [] : ['table'])].includes(page.id)) ? 'is-category' : ''} disabled={busy || !allowed(page.id)} title={!allowed(page.id) ? markerFontOpen ? t('editor.numbering.finishFont') : t('editor.pageNotApplicable') : undefined} aria-selected={active === page.id} tabIndex={active === page.id ? 0 : -1} aria-controls={'panel-' + page.id} onClick={() => activate(page.id)}>{page.label}</button></Fragment>)}</nav>
      <div className="sd-workspace">
        <div className="sd-form-column"><h2 className="sd-page-title" id="style-page-title">{currentPage?.title ?? currentPage?.label}</h2>
          <section key={active} className="sd-panel" role="tabpanel" id={'panel-' + active} aria-labelledby={'tab-' + active}>
            {editingSnapshot.linked && ['font', 'effects', 'color', 'position', 'case', 'features', 'language'].includes(active) && !markerFontOpen && <p className="sd-info">{t('editor.linkedChanges')}</p>}
            <fieldset className="sd-fieldset" disabled={busy}>
              {active === 'general' && <GeneralPanel snapshot={editingSnapshot} draft={draft} error={renameError} creating={creatingStyle} copying={Boolean(draft.copy)} disabled={busy} onChange={updateMany} onTypeChange={changeType} onNewStyle={newStyle} onStyleChange={changeStyle} />}
              {['font', 'effects', 'position', 'features'].includes(active) && font(active)}
              {active === 'color' && <>
                <fieldset className="sd-fieldset" disabled={markerFontOpen || editingType === 'numbering'}>{font('color')}</fieldset>
                {['paragraph', 'numbering'].includes(editingType) && marker('color')}
                {paragraph && <fieldset className="sd-fieldset" disabled={markerFontOpen}><BorderPanel state={nativeParagraphState} themeColors={editingSnapshot.themeColors} onChange={updateMany} page="color" side={borderSide} onSideChange={setBorderSide} /><ShadingPanel state={nativeParagraphState} themeColors={editingSnapshot.themeColors} onChange={updateMany} showOrigin={false} /></fieldset>}
              </>}
              {active === 'case' && <><fieldset className="sd-fieldset" disabled={markerFontOpen || editingType === 'numbering'}>{font('case')}</fieldset>{['paragraph', 'numbering'].includes(editingType) && marker('case')}{!markerFontOpen && <Island title={t('editor.case.transform')}><p className="sd-info">{t('editor.case.transformHelp')}</p><PropertyRow label={t('editor.case.transformation')}><AppSelect label={t('editor.case.selectedTransformation')} value="" disabled={dirty || multiStyle || creatingStyle || busy} options={[{value:'',label:t('editor.case.choose'),disabled:true},...textCaseOptions]} onValueChange={value=>{try{changeSelectedTextCase(window.parent,value);close();}catch(error){setMessage(error.message);}}} /></PropertyRow></Island>}</>}
              {['spacing', 'flow', 'composition', 'optical'].includes(active) && <ParagraphPanel section={active} state={nativeParagraphState} onChange={updateMany} lastLineDraft={lastLineDraft} onLastLineChange={profile => updateMany({ paragraphNative: { LastLineAdjustment: encodeLastLineProfile(profile) } })} spacingRuleState={editingSnapshot.noSpacingAfterState} spacingRule={snapshot.noSpacingAfterSupported ? Boolean(value('noSpacingAfter')) : undefined} onSpacingRuleChange={next => update('noSpacingAfter', next)} styleRuleState={editingSnapshot.noIndentAfterState} styleRule={snapshot.noIndentAfterSupported ? Boolean(value('noIndentAfter')) : undefined} onStyleRuleChange={next => update('noIndentAfter', next)} />}
              {active === 'tabs' && <TabsPanel snapshot={editingSnapshot.nativeTabs} state={nativeTabState} selectedPosition={tabPosition} editor={tabDraft} pending={tabPending} onSelect={selectTab} onEditorChange={patch => { setTabDraft(current => ({ ...current, ...patch })); setTabPending(true); }} onConfirm={() => addTab()} onAdd={() => addTab(true)} onNew={newTab} onRemove={removeTab} onRestore={restoreTab} onRestoreAll={() => { update('tabChanges', [{ action: 'inheritAll' }]); setTabPosition(null); setTabPending(false); }} onRemoveAll={() => { update('tabChanges', nativeTabState.values.reduce((operations, row) => removeTabChanges(editingSnapshot.nativeTabs, operations, row), draft.tabChanges || [])); setTabPosition(null); setTabPending(false); }} />}
              {active === 'borders' && <BorderPanel state={nativeParagraphState} themeColors={editingSnapshot.themeColors} onChange={updateMany} page="borders" side={borderSide} onSideChange={setBorderSide} />}
              {active === 'numbering' && (numbering ? <ListEditor {...listProps} /> : <p className="sd-info">{t('editor.numbering.loadingLists')}</p>)}
              {active === 'numbering-font' && marker('numbering-font')}
              {['table','table-text','table-cells','table-borders','table-rows'].includes(active) && <TablePanel state={editingSnapshot.nativeTable} fonts={fontNames} themeColors={editingSnapshot.themeColors} onChange={updateMany} page={active} area={tableArea} onAreaChange={setTableArea} onNavigate={activate} />}
              {active === 'language' && <LanguagePanel state={nativeTextState} catalog={typeof window !== 'undefined' ? window.parent?.Asc?.g_oLcidIdToNameMap : {}} onChange={updateMany} />}
            </fieldset>
          </section>
          <StyleSummary snapshot={editingSnapshot} draft={draft} type={editingType} text={character.values} marker={nativePropertyState(levelRead.snapshot?.nativeText, levelDelta?.properties?.textNative)} markerContext={markerContext} level={editingLevel} listKind={numberingKind(selectedList, draft.numbering?.levelChanges)} tableArea={active === 'table' ? 'wholeTable' : tableArea} page={active} />
        </div>
        <div className="sd-preview-column"><NativePreview tableArea={active === 'table' ? 'wholeTable' : tableArea} numberingKind={numberingKind(selectedList,draft.numbering?.levelChanges)} markerFont={markerFontOpen || active === 'numbering-font'} fontSection={fontSection} request={previewRequest} active={previewPage} snapshot={snapshot} type={editingType} numberingId={selectedList?.id} selectedLevel={editingLevel} /></div>
      </div>
    </div>
    {markerFontOpen ? <footer className="document-dialog-actions sd-actions"><span className="sd-status" role="status">{message || composition.error}</span><Button onClick={() => finishMarkerFont(false)}>{t('editor.numbering.cancelFont')}</Button><Button variant="primary" disabled={busy || Boolean(composition.error)} onClick={() => finishMarkerFont(true)}>{t('common.ok')}</Button></footer> : multiStyle ? <footer className="document-dialog-actions sd-actions"><span className="sd-status sd-pending-status" role="status" title={message || pendingStatus}>{busy ? t('common.wait') : message || pendingStatus}</span><Menu.Root modal={false}><Menu.Trigger render={<Button disabled={busy} />}>{t('editor.discard.menu')}</Menu.Trigger><Menu.Portal container={document.getElementById('root')}><Menu.Positioner className="font-menu-positioner" side="top" align="end" sideOffset={4}><Menu.Popup className="font-menu-popup sd-discard-menu"><Menu.Item className="style-item-context-action" disabled={busy || !dirty} onClick={() => discard(false)}>{t('editor.discard.style', [snapshot.name])}</Menu.Item><Menu.Item className="style-item-context-action" disabled={busy} onClick={() => discard(true)}>{t('editor.discard.styles', [pendingNames.length])}</Menu.Item></Menu.Popup></Menu.Positioner></Menu.Portal></Menu.Root><Button disabled={busy} onClick={() => applyAll(false)}>{t('editor.applyAll')}</Button><Button variant="primary" disabled={busy} onClick={() => applyAll(true)}>{t('common.ok')}</Button></footer> : <footer className="document-dialog-actions sd-actions"><div className="sd-footer-leading">{active === 'features' && editingType === 'character' && <Button disabled={!inheritanceEnabled || busy || !fontResourceTags} title={t('editor.resources.inheritHelp')} onClick={() => updateMany(inheritEditableFeatures(nativeTextState.own.FontFeatures, fontResourceTags))}><ArrowUndoRegular aria-hidden="true" />{t('editor.resources.inherit')}</Button>}</div><span className="sd-status" role="status">{busy ? t('common.wait') : message || renameError || (dirty ? t('editor.pending.changes') : t('editor.pending.none'))}</span><Button aria-disabled={busy} onClick={() => { if (!busy) close(); }}>{t('common.cancel')}</Button><Button aria-disabled={busy || !dirty || Boolean(renameError || lastLineValidation)} onClick={() => apply(false)}>{t('common.apply')}</Button><Button variant="primary" aria-disabled={busy || Boolean(renameError || lastLineValidation)} onClick={() => apply(true)}>{t('common.ok')}</Button></footer>}
    </>}
    <AlertDialog.Root open={confirmClose} onOpenChange={setConfirmClose}><AlertDialog.Portal container={document.getElementById('root')}><AlertDialog.Backdrop className="sd-discard-backdrop" /><AlertDialog.Popup className="sd-discard-dialog"><AlertDialog.Title>{pendingNames.length === 1 ? t('editor.discard.one') : t('editor.discard.many', [pendingNames.length])}</AlertDialog.Title><div><AlertDialog.Close render={<Button />}>{t('common.back')}</AlertDialog.Close><Button variant="primary" className="sd-discard-confirm" onClick={closeWindow}>{t('editor.discard.close')}</Button></div></AlertDialog.Popup></AlertDialog.Portal></AlertDialog.Root>
    </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root></InheritanceScope>;
}

const root = createRoot(document.getElementById('root'));
document.title = t('editor.title');
document.documentElement.lang = getUILanguage();
export async function init() {
  try { root.render(<App initial={await load(new URLSearchParams(location.search).get('styleName') || Asc.plugin.info.options?.styleName || '')} />); }
  catch (error) { Asc.plugin.attachEvent('styleDialogRequestClose', closeWindow); root.render(<section className="sd-start-error"><p role="alert">{error.message}</p><Button onClick={closeWindow}>{t('common.close')}</Button></section>); }
};
Asc.plugin.button = closeWindow;

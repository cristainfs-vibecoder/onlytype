import { prepareStyleOrganization } from './panel-organization-storage.js';
import { inheritancePresentation, characterDefinitionSummary } from './inheritance-presentation.js';
import { InheritanceScope } from './shared/components/InheritanceContext.jsx';
import { inheritEditableFeatures } from './brazil-authoring.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { TextAlignLeftRegular, TextAlignCenterRegular, TextAlignRightRegular, TextAlignJustifyRegular, TextNumberListLtrRegular, TextBulletListTreeRegular, TextBulletListRegular, ArrowUndoRegular } from '@fluentui/react-icons';
import { AppSelect, Button, IconButton, Toggle } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { IconChoiceGroup } from './shared/components/IconChoiceGroup.jsx';
import { Island } from './Island.jsx';
import { GeneralPanel } from './GeneralPanel.jsx';
import { FontPanel } from './FontPanel.jsx';
import { LanguagePanel } from './LanguagePanel.jsx';
import { ParagraphPanel } from './ParagraphPanel.jsx';
import { TabsPanel } from './TabsPanel.jsx';
import { pointToMM, mmToPoints } from './paragraph-properties.js';
import { tabState, prepareTabForm, removeTabChanges, inheritTabChanges } from './tabs-state.js';
import { BorderPanel } from './BorderPanel.jsx';
import { inheritAllCharacters } from './character-inheritance.js';
import { StyleProperty } from './shared/components/StyleProperty.jsx';
import { nameError, styleTypes, hasParagraphChanges } from './general.js';
import { availableListLevel } from './numbering-model.js';
import { ListEditor, numberingGroups } from './ListEditor.jsx';
import { NativePreview } from './NativePreview.jsx';
import { createNativePreviewScene } from './native-preview-scene.js';
import { readNativeSceneStyle } from './native-scene-style.js';
import { editorThemeType } from './theme-state.js';
import { labelNativePluginWindow } from './native-window-label.js';
import { installNativeWindowDrag } from './native-window-drag.js';
import { readStyleData } from './read-style-data.js';
import { nativeNumberingLevels } from './native-numbering.js';
import { mergePropertyDraft, mergeLevelChanges, markerValues, markerSources } from './numbering-draft-state.js';
import './shared/lib/focus-modality.js';
import './tokens.css';
import './controls.css';
import './dialog.css';
import { TablePanel } from './TablePanel.jsx';

const tabs = [['general', 'Geral'], ['font', 'Fonte'], ['paragraph', 'Parágrafo'], ['tabs', 'Tabulações'], ['borders', 'Bordas e fundo'], ['numbering', 'Numeração'], ['language', 'Idioma'], ['table', 'Tabela']];
const options = entries => entries.map(([value, label]) => ({ value, label }));
const languages = options([['pt-BR', 'Português (Brasil)'], ['pt-PT', 'Português (Portugal)'], ['en-US', 'Inglês (EUA)'], ['en-GB', 'Inglês (Reino Unido)'], ['es-ES', 'Espanhol'], ['fr-FR', 'Francês'], ['de-DE', 'Alemão']]);
const highlights = options([['none', 'Nenhum'], ['yellow', 'Amarelo'], ['green', 'Verde'], ['cyan', 'Ciano'], ['magenta', 'Magenta'], ['red', 'Vermelho'], ['blue', 'Azul'], ['darkBlue', 'Azul escuro'], ['darkCyan', 'Ciano escuro'], ['darkGreen', 'Verde escuro'], ['darkMagenta', 'Magenta escuro'], ['darkRed', 'Vermelho escuro'], ['darkYellow', 'Amarelo escuro'], ['darkGray', 'Cinza escuro'], ['lightGray', 'Cinza claro'], ['white', 'Branco'], ['black', 'Preto']]);
const alignments = [['left', 'Esquerda', TextAlignLeftRegular], ['center', 'Centro', TextAlignCenterRegular], ['right', 'Direita', TextAlignRightRegular], ['both', 'Justificado', TextAlignJustifyRegular]];
const units = { fontSize: 2, left: 20, right: 20, firstLine: 20, before: 20, after: 20, tracking: 20, position: 2 };
const request = (command, scope, recalculate = false) => new Promise((resolve, reject) => {
  Object.assign(Asc.scope, { styleCreate: null, styleChanges: null, styleName: null, styleDefinition: null, stylePanelOrganization: null }, scope);
  const timer = setTimeout(() => reject(Error('O editor não respondeu. Reabra a janela.')), 15000);
  Asc.plugin.callCommand(command, false, recalculate, result => {
    clearTimeout(timer);
    if (typeof result === 'string') result = JSON.parse(result);
    if (!result || result.error) reject(Error(result?.error || 'O editor não retornou os dados.'));
    else resolve(result);
  });
});
const close = () => Asc.plugin.windowID ? Asc.plugin.sendToPlugin('styleDialogClose', {}) : Asc.plugin.executeCommand('close', '');
const load = name => readStyleData(window.parent, window.readStyle, { styleName: name });
const emptyLevelForm = () => ({ position: null, pending: false, editor: { position: 36, alignment: 'Left', leader: 'None' } });
const scopeFor = (snapshot, draft, type) => {
  const changes = { ...draft };
  delete changes.type; delete changes.newStyle; delete changes.copy;
  if (draft.newStyle || draft.copy) {
    delete changes.name; delete changes.base;
    return { styleCreate: { name: draft.name, type, ...(!draft.newStyle ? { sourceId: snapshot.id, sourceDefinition: snapshot.definition } : {}), base: draft.base ?? null, changes } };
  }
  return { styleName: snapshot.name, styleDefinition: snapshot.definition, styleChanges: changes };
};

function App({ initial }) {
  const [snapshot, setSnapshot] = useState(initial);
  const [draft, setDraft] = useState(() => new URLSearchParams(location.search).get('newStyle') === '1' ? { newStyle: true, type: 'character', name: '', base: null } : {});
  const [fontNames, setFontNames] = useState([]);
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
  const [levelForm, setLevelForm] = useState(emptyLevelForm);
  const dialog = useRef(null);
  const windowDragCleanup = useRef(null);
  const attachDialog = useCallback(node => {
    windowDragCleanup.current?.();
    windowDragCleanup.current = null;
    dialog.current = node;
    if (node) windowDragCleanup.current = installNativeWindowDrag(window.frameElement, node.querySelector('.sd-dialog-header'));
  }, []);
  const creatingStyle = Boolean(draft.newStyle || draft.copy);
  const editingType = draft.type || snapshot.type;
  const paragraph = editingType === 'paragraph';
  const compose = changes => {
    const prepared = readStyleData(window.parent, window.writeStyle, { ...scopeFor(snapshot, changes, editingType), stylePreview: true });
    const scene = createNativePreviewScene(window.parent, prepared, { contextStyleId: snapshot.paragraphContext?.id });
    return { prepared, snapshot: readNativeSceneStyle(window.parent, scene, window.readStyle, snapshot.paragraphContext?.id) };
  };
  const composition = useMemo(() => {
    try {
      return Object.keys(draft).length ? compose(draft) : { snapshot };
    } catch (error) { return { error: error.message }; }
  }, [snapshot, draft, editingType]);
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
  const inheritanceEnabled = !editingSnapshot.linked && snapshot.inheritanceCapabilities?.nativeReset;
  const value = key => key in character.values ? character.values[key] : editingSnapshot.values[key];
  const inherit = key => updateMany({ [key]: null });
  const display = key => value(key) == null ? undefined : typeof value(key) === 'number' ? value(key) / (units[key] || 1) : value(key);
  const renameError = composition.error || ('name' in draft ? nameError(draft.name, snapshot.catalog, creatingStyle ? undefined : snapshot.id) : '');
  const updateMany = patch => { setDraft(current => mergePropertyDraft(current, patch)); setMessage(''); };
  const update = (key, next) => { setDraft(current => ({ ...current, [key]: next })); setMessage(''); };
  const number = (key, label, min = 0, max = 1584, step = .5) => <NumberField label={label} value={display(key)} unit="pt" min={min} max={max} step={step} onValueChange={next => update(key, Math.round(next * (units[key] || 1)))} />;
  const choose = (key, label, choices) => <PropertyRow label={label}><AppSelect label={label} {...(inheritanceEnabled && key === 'language' ? { inherited: character.sources.language?.kind !== 'self', onInherit: () => inherit('language') } : {})} className="sd-wide" value={value(key) ?? ''} options={value(key) == null ? [{ value: '', label: key === 'outline' ? 'Corpo do texto' : 'Automático', disabled: true }, ...choices] : choices} onValueChange={next => update(key, next)} /></PropertyRow>;
  const toggle = (key, label) => <Toggle label={label} value={Boolean(value(key))} onValueChange={next => update(key, next)} />;
  const allowed = id => id === 'table' ? editingType === 'table' : paragraph || (editingType === 'numbering' ? ['general', 'numbering'].includes(id) : !['paragraph', 'tabs', 'borders', 'numbering'].includes(id));
  const selectedList = draft.numbering?.remove ? undefined : draft.numbering?.create ? { id: '__new__', name: 'Nova lista', editable: true, levels: draft.numbering.levels, bindings: [] } : numbering?.lists.find(list => list.id === (draft.numbering?.id || numbering.current?.id));
  const selectedLevel = draft.numbering?.level ?? numbering?.current?.level ?? 0;
  const levelDelta = draft.numbering?.levelChanges?.find(item => item.index === editingLevel);
  const levelRead = useMemo(() => {
    if (!selectedList) return {};
    try { return { snapshot: readStyleData(window.parent, window.readNumberingLevel, { id: selectedList.id, index: editingLevel, styleName: snapshot.name, nativeLevels: draft.numbering?.nativeLevels, ...('styleId' in (levelDelta || {}) ? { contextStyleId: levelDelta.styleId } : {}) }) }; }
    catch (error) { return { error: error.message }; }
  }, [selectedList?.id, selectedList?.definition, editingLevel, snapshot, draft.numbering?.nativeLevels, levelDelta?.styleId]);
  const levelPending = levelForm.pending;
  const dirty = Object.keys(draft).length > 0 || tabPending || levelPending;
  const levelChangesPending = Boolean(draft.numbering?.levelChanges?.length || levelPending);
  const withLevelChange = (current, patch) => {
    const numberingDraft = current.numbering || { id: selectedList.id, level: selectedLevel, baseline: selectedList.definition, levels: [], attachToStyle: false };
    return { ...current, numbering: { ...numberingDraft, levelChanges: mergeLevelChanges(numberingDraft.levelChanges, patch) } };
  };
  const updateLevel = patch => { setDraft(current => {
    const next = withLevelChange(current, patch);
    if (patch.styleId === snapshot.id) next.numbering = { ...next.numbering, level: patch.index, attachToStyle: false };
    else if ('styleId' in patch && patch.index === selectedLevel && numbering?.current?.id === selectedList.id && numbering.current.level === patch.index) next.numbering = { ...next.numbering, attachToStyle: false };
    return next;
  }); setMessage(''); };
  const prepareLevelTabs = (asNew = false) => {
    const operations = prepareTabForm(levelRead.snapshot?.nativeTabs, levelDelta?.properties?.tabChanges, asNew ? { ...levelForm, pending: true, position: null } : levelForm);
    return operations ? { index: editingLevel, properties: { tabChanges: operations } } : null;
  };
  const commitLevelTabs = (asNew = false) => { const patch = prepareLevelTabs(asNew); if (patch) updateLevel(patch); setLevelForm(current => ({ ...current, pending: false })); };
  const selectNumberingView = next => {
    try { commitLevelTabs(); setNumberingView(next); return true; }
    catch (error) { setMessage(error.message); return false; }
  };

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => labelNativePluginWindow(window.frameElement, creatingStyle ? 'Criar novo estilo' : 'Editar estilo'), [creatingStyle]);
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

  const activate = async id => {
    if (id !== active && active === 'numbering') {
      try { commitLevelTabs(); }
      catch (error) { setMessage(error.message); return false; }
    }
    setActive(id);
    if (id !== 'numbering' || numbering || busy) return true;
    setBusy(true);
    try { const next = creatingStyle ? { lists: [], current: null } : readStyleData(window.parent, window.readNumbering, { styleName: snapshot.name }); setNumbering(next); setEditingLevel(next.current?.level ?? 0); }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
    return true;
  };
  const changeStyle = async name => {
    if (dirty) { setMessage('Aplique ou descarte as alterações antes de trocar de estilo.'); return; }
    setBusy(true);
    try {
      const next = await load(name);
      setSnapshot(next); setDraft({}); setNumbering(null); setMessage(''); setTabPosition(null); setTabPending(false); setLevelForm(emptyLevelForm()); setEditingLevel(0);
      if (active === 'table') {
        if (next.type !== 'table') setActive('general');
      } else if (active === 'numbering' && ['paragraph', 'numbering'].includes(next.type)) {
        const lists = readStyleData(window.parent, window.readNumbering, { styleName: next.name });
        setNumbering(lists); setEditingLevel(lists.current?.level ?? 0);
      } else if (next.type !== 'paragraph' && !(next.type === 'numbering' ? ['general', 'numbering'] : ['general', 'font', 'language']).includes(active)) setActive('general');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const apply = async finish => {
    if (busy) return;
    if (!dirty) { if (finish) close(); return; }
    if (renameError) { setMessage(renameError); setActive('general'); return; }
    setBusy(true);
    try {
      const scope = scopeFor(snapshot, pendingChanges(), editingType);
      scope.stylePanelOrganization = prepareStyleOrganization(window.parent.AscBuilder.Word.Api);
      const command = creatingStyle ? window.createStyle : window.writeStyle;
      readStyleData(window.parent, command, scope);
      const applied = await request(command, scope, true);
      if (finish) { close(); return; }
      setSnapshot(await load(applied.name || snapshot.name)); setDraft({}); setTabPending(false); setTabPosition(null); setLevelForm(emptyLevelForm());
      if (numbering) setNumbering(readStyleData(window.parent, window.readNumbering, { styleName: applied.name || snapshot.name }));
      setMessage('Estilo aplicado');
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
    setDraft({ newStyle: true, type: 'character', name: '', base: null }); setActive('general'); setNumbering(null);
    setTabPosition(null); setTabPending(false); setTabDraft({ position: 36, alignment: 'Left', leader: 'None' }); setLevelForm(emptyLevelForm()); setEditingLevel(0); setMessage('');
  };
  const changeType = type => {
    if (type === editingType) return;
    if (type === 'character' && (hasParagraphChanges(draft) || tabPending || levelPending)) { setMessage('Aplique ou descarte os ajustes de parágrafo antes de criar esta cópia.'); return; }
    if (type === 'numbering' && (Object.keys(draft).some(key => !['name', 'type', 'base', 'newStyle', 'copy', 'styleMeta'].includes(key)) || 'next' in (draft.styleMeta || {}) || tabPending || levelPending)) { setMessage('Aplique ou descarte os ajustes de formatação antes de criar o estilo de numeração.'); return; }
    updateMany({ type, copy: !draft.newStyle, name: creatingStyle ? draft.name : '', base: null }); setNumbering(null); setLevelForm(emptyLevelForm());
  };
  const previewRequest = useMemo(() => {
    try { return { ...(!tabPending && !levelForm.pending ? { prepared: composition.prepared } : {}), scope: { ...scopeFor(snapshot, pendingChanges(), editingType), stylePreview: true } }; }
    catch (error) { return { error: error.message }; }
  }, [snapshot, draft, composition, tabPending, tabPosition, tabDraft, levelForm, levelRead, selectedList?.id, selectedLevel, editingLevel]);
  const inheritedOwner = editingSnapshot.catalog.find(item => item.id === editingSnapshot.base);
  const fallbackOrigin = inheritedOwner ? { kind: 'base', name: inheritedOwner.name } : editingType === 'character' ? { kind: 'paragraph', name: editingSnapshot.paragraphContext?.name } : { kind: 'document' };
  return <InheritanceScope enabled={active !== 'general'} presentation={inheritancePresentation(editingType, active)} source={fallbackOrigin}><Dialog.Root open onOpenChange={(next, details) => { if (!next) { if (busy) details.cancel(); else close(); } }}>
    <Dialog.Portal container={document.getElementById('root')} className="app-shell style-editor-root">
    <Dialog.Popup render={<section />} ref={attachDialog} className="document-dialog sd-dialog" data-panel={active} data-font-section={active === 'font' ? fontSection : undefined} data-style-context={inheritancePresentation(editingType, active)} aria-labelledby="dialog-title" aria-busy={busy}
      initialFocus={() => dialog.current?.querySelector('[role=tab][aria-selected=true]')} finalFocus={false}>
    <header className="document-dialog-header sd-dialog-header"><h2 id="dialog-title">{creatingStyle ? 'Criar novo estilo' : editingType === 'numbering' ? 'Editar estilo de numeração' : 'Editar estilo'}</h2><AppSelect className="sd-style-switch" label="Selecionar estilo" disabled={busy || creatingStyle} value={snapshot.name} options={snapshot.catalog.map(item => ({ value: item.name, label: item.name }))} onValueChange={changeStyle} /></header>
    <div className="sd-identity"><span>{draft.name || (creatingStyle ? 'Novo estilo' : snapshot.name)} · Estilo de {styleTypes.find(item => item.value === editingType)?.label.toLocaleLowerCase('pt-BR')}{editingSnapshot.linked ? ' · Vinculado' : ''}{!['paragraph', 'character'].includes(editingType) && <> · Base: {'base' in draft ? draft.base || 'sem base' : snapshot.catalog.find(item => item.id === snapshot.base)?.name || 'sem base'}</>}</span>{editingType === 'character' && <span className="sd-definition-summary">{characterDefinitionSummary(nativeTextState?.own)}</span>}</div>
    <div className="sd-navigation"><div className="document-dialog-tabs sd-tabs" role="tablist" aria-label="Formatação do estilo" onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); const enabled = tabs.filter(([id]) => allowed(id)); const index = enabled.findIndex(([id]) => id === active);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length;
      activate(enabled[next][0]).then(changed => { if (changed) dialog.current?.querySelector('#tab-' + enabled[next][0])?.focus(); });
    }}>{tabs.filter(([id]) => id !== 'table' || editingType === 'table').map(([id, label]) => <button key={id} id={'tab-' + id} type="button" role="tab" disabled={!allowed(id)} title={!allowed(id) ? editingType === 'numbering' ? 'Edite estas propriedades no parágrafo do nível ou na fonte do marcador.' : 'Esta aba não se aplica ao tipo de estilo selecionado.' : undefined} aria-selected={active === id} tabIndex={active === id ? 0 : -1} aria-controls={'panel-' + id} onClick={() => activate(id)}>{label}</button>)}</div></div>
    <div className="sd-body">{active === 'numbering' && <div className="sd-numbering-groups" role="tablist" aria-label="Configuração do nível" aria-orientation="vertical" onKeyDown={event => {
      if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); const group = numberingView === 'font' ? 'basic' : numberingView, current = numberingGroups.findIndex(([key]) => key === group), next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (current + (event.key === 'ArrowDown' ? 1 : -1) + 3) % 3;
      if (selectNumberingView(numberingGroups[next][0])) event.currentTarget.querySelectorAll('button')[next]?.focus();
    }}>{numberingGroups.map(([key,label]) => <button key={key} type="button" role="tab" id={'numbering-group-' + key} aria-controls="panel-numbering" aria-selected={(numberingView === 'font' ? 'basic' : numberingView) === key} tabIndex={(numberingView === 'font' ? 'basic' : numberingView) === key ? 0 : -1} onClick={() => selectNumberingView(key)}>{label}</button>)}</div>}{active === 'numbering' ? (numbering ? <ListEditor view={numberingView} onViewChange={selectNumberingView} showNavigation={false} disabled={busy} list={selectedList} bindingLevel={selectedLevel} index={editingLevel} onIndexChange={setEditingLevel} read={levelRead} tabForm={levelForm} onTabFormChange={setLevelForm} onCommitTabs={commitLevelTabs} draft={draft.numbering} fonts={fontNames} highlights={highlights} fontFeaturesSupported={snapshot.fontFeaturesSupported} onLevelChange={updateLevel} onError={setMessage} creation={<>
          <Menu.Root><Menu.Trigger render={<Button disabled={levelChangesPending} />}>Criar lista…</Menu.Trigger><Menu.Portal><Menu.Positioner className="font-menu-positioner" align="end" sideOffset={4} collisionPadding={8}><Menu.Popup className="font-menu-popup">{[['numbered', 'Numeração simples'], ['bullet', 'Marcadores'], ['hierarchy', 'Hierarquia']].map(([kind, label]) => <Menu.Item key={kind} className="style-item-context-action" onClick={() => createList(kind)}>{label}</Menu.Item>)}</Menu.Popup></Menu.Positioner></Menu.Portal></Menu.Root>
        </>} header={<div className="sd-list-selectors">
          <PropertyRow label="Lista" stacked><AppSelect label="Lista vinculada" disabled={levelChangesPending} value={selectedList?.id || '__none__'} options={[{ value: '__none__', label: 'Sem vínculo próprio', disabled: editingType === 'numbering' }, ...(draft.numbering?.create ? [{ value: '__new__', label: 'Nova lista' }] : []), ...numbering.lists.map(list => ({ value: list.id, label: list.name, disabled: availableListLevel(list, snapshot.name) < 0 }))]} onValueChange={id => selectList(id)} /></PropertyRow>
          {selectedList && editingType !== 'numbering' && <PropertyRow label="Nível deste estilo" stacked><AppSelect label="Nível da lista" value={selectedLevel} options={Array.from({length:9},(_,index)=>({value:index,label:String(index+1),disabled:selectedList.bindings?.some(binding=>binding.level===index && binding.name!==snapshot.name)}))} onValueChange={level=>selectList(selectedList.id,level)} /></PropertyRow>}
        </div>} /> : <section className="sd-panel"><p className="sd-info">Carregando listas…</p></section>) : <section className="sd-panel" role="tabpanel" id={'panel-' + active} aria-labelledby={'tab-' + active}>
      <fieldset className="sd-fieldset" disabled={busy || editingSnapshot.linked && ['font', 'language'].includes(active)}>
        {active === 'general' && <GeneralPanel snapshot={editingSnapshot} draft={draft} error={renameError} creating={creatingStyle} copying={Boolean(draft.copy)} disabled={busy} onChange={updateMany} onTypeChange={changeType} onNewStyle={newStyle} />}
        {active === 'font' && (nativeTextState ? <FontPanel onFeatureTagsChange={setFontResourceTags} onSectionChange={setFontSection} nativeState={nativeTextState} themeColors={editingSnapshot.themeColors} inheritanceEnabled={inheritanceEnabled} sources={character.sources} onInherit={inherit} onInheritAll={() => { const reset = inheritAllCharacters(); delete reset.color; updateMany({ ...reset, textPaint: null, textShading: null }); }} values={character.values} fonts={fontNames} highlights={highlights} onChange={updateMany} fontFeaturesSupported={snapshot.fontFeaturesSupported} ownFontFeatures={nativeTextState.own.FontFeatures} inheritedFontFeatures={character.inheritedFontFeatures} /> : <p className="sd-info" role="status">As propriedades nativas de fonte não estão disponíveis nesta versão.</p>)}
        {active === 'paragraph' && <ParagraphPanel key={editingSnapshot.id || editingType} state={nativeParagraphState} onChange={updateMany} spacingRuleState={editingSnapshot.noSpacingAfterState} spacingRule={snapshot.noSpacingAfterSupported ? Boolean(value('noSpacingAfter')) : undefined} onSpacingRuleChange={next => update('noSpacingAfter', next)} styleRuleState={editingSnapshot.noIndentAfterState} styleRule={snapshot.noIndentAfterSupported ? Boolean(value('noIndentAfter')) : undefined} onStyleRuleChange={next => update('noIndentAfter', next)} />}
        {active === 'tabs' && <TabsPanel snapshot={editingSnapshot.nativeTabs} state={nativeTabState} selectedPosition={tabPosition} editor={tabDraft} pending={tabPending} onSelect={selectTab}
          onEditorChange={patch => { setTabDraft(current => ({ ...current, ...patch })); setTabPending(true); }} onConfirm={() => addTab()} onAdd={() => addTab(true)} onNew={newTab} onRemove={removeTab} onRestore={restoreTab}
          onRestoreAll={() => { update('tabChanges', [{ action: 'inheritAll' }]); setTabPosition(null); setTabPending(false); }}
          onRemoveAll={() => { update('tabChanges', nativeTabState.values.reduce((operations, row) => removeTabChanges(editingSnapshot.nativeTabs, operations, row), draft.tabChanges || [])); setTabPosition(null); setTabPending(false); }} />}
        {active === 'borders' && <BorderPanel key={editingSnapshot.id || editingType} state={nativeParagraphState} themeColors={editingSnapshot.themeColors} onChange={updateMany} />}

        {active === 'table' && <TablePanel key={editingSnapshot.id || editingType} state={editingSnapshot.nativeTable} fonts={fontNames} themeColors={editingSnapshot.themeColors} onChange={updateMany} />}
        {active === 'language' && <LanguagePanel state={nativeTextState} catalog={typeof window !== 'undefined' ? window.parent?.Asc?.g_oLcidIdToNameMap : {}} onChange={updateMany} />}
      </fieldset>
    </section>}<NativePreview fontSection={fontSection} request={previewRequest} active={active} snapshot={snapshot} type={editingType} numberingId={selectedList?.id} selectedLevel={editingLevel} /></div>
    <footer className="document-dialog-actions sd-actions"><div className="sd-footer-leading">{active === 'font' && editingType !== 'paragraph' && fontSection === 'features' && <Button disabled={!inheritanceEnabled || busy || !fontResourceTags} title="Restaura os recursos oferecidos e as ligaturas herdadas." onClick={() => updateMany(inheritEditableFeatures(nativeTextState.own.FontFeatures, fontResourceTags))}><ArrowUndoRegular aria-hidden="true" />Herdar recursos</Button>}</div><span className="sd-status" role="status">{busy ? 'Aguarde…' : message || renameError || (dirty ? 'Alterações pendentes' : 'Sem alterações')}</span><Button aria-disabled={busy} onClick={() => { if (!busy) close(); }}>Cancelar</Button><Button aria-disabled={busy || !dirty || Boolean(renameError)} onClick={() => apply(false)}>Aplicar</Button><Button variant="primary" aria-disabled={busy || Boolean(renameError)} onClick={() => apply(true)}>OK</Button></footer>
    </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root></InheritanceScope>;
}

const root = createRoot(document.getElementById('root'));
Asc.plugin.init = async () => {
  try { root.render(<App initial={await load(new URLSearchParams(location.search).get('styleName') || Asc.plugin.info.options?.styleName || '')} />); }
  catch (error) { root.render(<section className="sd-start-error"><p role="alert">{error.message}</p><Button onClick={close}>Fechar</Button></section>); }
};
Asc.plugin.button = close;

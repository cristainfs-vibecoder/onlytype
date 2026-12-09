import { translateError, t, getUILanguage } from './shared/i18n/index.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Menu, Tooltip } from '@base-ui/react';
import { CheckmarkRegular, ChevronRightRegular, FolderAddRegular, MoreHorizontalRegular, SearchRegular, TableRegular, TextCaseTitleRegular, TextNumberListLtrRegular, TextParagraphRegular } from '@fluentui/react-icons';
import { AppSelect, IconButton } from './shared/components/ui.jsx';
import { createOrganizationStore, runStyleCommand } from './panel-organization-storage.js';
import { panelStyles } from './panel-model.js';
import { canEditStyles, styleMenuActions } from './native-style-menu.js';
import { readStyleData } from './read-style-data.js';
import { createGroup, defaultOrganization, displayStyles, organizationForStyleEdit, organizationLimit, parseOrganization, moveGroup, moveStyle, reconcileOrganization, renameGroup, styleKey } from './panel-organization.js';
import './shared/lib/focus-modality.js';
import './tokens.css';
import './controls.css';
import './dialog.css';
import { createPanelPointerDrag } from './panel-pointer-drag.js';
import './panel.css';
import { WINDOW_SIZE, WINDOW_MIN_WIDTH, readWindowState } from './native-window-state.js';

const filterPreferenceKey = 'onlyoffice.style-panel.filter.v1';
function readFilterPreference() {
  try { const value = localStorage.getItem(filterPreferenceKey); if (['used', 'document', 'all'].includes(value)) return value; } catch {}
  return 'used';
}

function usageRevision(host) {
  // SDK 10.0.0-169: Builder exposes no revision; native history identity/counts detect edits in O(1), including merged typing and replaced redo branches.
  const document = host.AscBuilder?.Word?.Api?.GetDocument().Document;
  const history = document?.History;
  const point = history?.Points[history.Index];
  // Applied remote edits bypass local History. CoHistory.Changes is retained in the
  // pinned SDK; identity/count/tail also detect remote undo and replacement in O(1).
  const remote = document?.CollaborativeEditing?.CoHistory?.Changes;
  return [history, history?.Index, history?.Points.length, point, point?.Items.length, point?.Items.at(-1), remote, remote?.length, remote?.at(-1)];
}

function onlyTypedPlainText(previous, next, types) {
  try {
  const [history, index, count, point, items, tail] = previous;
  const [nextHistory, nextIndex, nextCount, nextPoint, nextItems] = next;
  if (!types || !history || history !== nextHistory || !nextPoint ||
      index !== count - 1 || nextIndex !== nextCount - 1 ||
      !next.slice(6).every((value, offset) => value === previous[6 + offset])) return false;
  const { historydescription_Document_AddLetter: typing,
    historydescription_Document_AddLetterUnion: mergedTyping,
    historyitem_ParaRun_AddItem: addRunItem } = types;
  if (typing === undefined || mergedTyping === undefined || addRunItem === undefined || nextPoint.Description !== typing) return false;
  const anchor = history.Points[index];
  const merged = history.Points[index - 1];
  let start = 0;
  if (point === nextPoint && nextIndex === index && nextPoint.Items[items - 1] === tail) {
    start = items;
  } else if (nextIndex === index + 1 && anchor === point && anchor?.Items.length === items && anchor?.Items.at(-1) === tail) {
    // A new point after the already observed tip, including an initially empty history.
  } else if (!(nextIndex === index && tail && merged?.Description === mergedTyping && merged.Items.at(-1) === tail)) {
    // The SDK can merge the previous two points before recording the next letter.
    // Without the observed tail in that merged point, the history change is unknown.
    return false;
  }
  return nextItems > start && nextPoint.Items.slice(start).every(({ Class: run, Data: change }) =>
    change?.Type === addRunItem && run?.Pr && run.Pr.RStyle == null && change.Items?.length > 0 &&
    change.Items.every(item => item.IsText?.() || item.IsSpace?.()));
  } catch { return false; }
}

function sameUsageMembers(previous, next) {
  if (previous === next) return true;
  if (!previous || !next || previous.length !== next.length) return false;
  const ids = new Set(previous);
  return next.every(id => ids.has(id));
}

function preferenceStorageKey() {
  let id;
  try {
    id = new URL(window.top.location.href).searchParams.get('document');
  } catch {}
  if (!id) try {
    // Production embeds the editor across origins. Its existing file configuration
    // carries our stable bridge session id; the native document key changes on reopen.
    const host = window.parent;
    const editor = host.Asc?.editor || host.editor;
    id = /^\/bridge\/([a-f0-9-]{36})\/[a-f0-9-]{36}\/file$/.exec(new URL(editor?.DocInfo?.get_Url?.()).pathname)?.[1];
  } catch {}
  return id ? `onlyoffice.style-panel.organization.v1.${id}` : null;
}

function GroupHeading({ group, collapsed, searching, onToggle, onRename, onCancel, onPointerDown }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(group.name);
  const cancel = useRef(false);
  const menu = useRef(null);
  const finish = () => {
    if (cancel.current) return true;
    if (name.trim() !== group.name && onRename(name) === false) return false;
    onCancel();
    cancel.current = true;
    setRenaming(false);
    return true;
  };
  return <header className="sp-group-head" onPointerDown={renaming ? undefined : onPointerDown}>
    {renaming ? <div className="sp-group-name-editor"><input autoFocus aria-label={t('panel.groupNameFor', [group.name])} maxLength={60} value={name} onFocus={event => event.target.select()} onChange={event => setName(event.target.value)} onBlur={event => { if (!finish() && document.hasFocus()) event.currentTarget.focus(); }} onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); if (finish()) menu.current?.focus(); }
      if (event.key === 'Escape') { event.preventDefault(); cancel.current = true; setRenaming(false); onCancel(); menu.current?.focus(); }
    }} /></div> : <button type="button" className="sp-group-toggle" draggable={false} aria-expanded={!collapsed} aria-controls={`sp-group-${group.id}`} disabled={searching} onClick={onToggle}><strong title={group.name}>{group.name}</strong><ChevronRightRegular aria-hidden="true" className={`sp-chevron${collapsed ? '' : ' is-open'}`} /></button>}
    <Tooltip.Root disableHoverablePopup><Tooltip.Trigger ref={menu} render={<button type="button" className="sp-group-options" aria-label={t('panel.editGroup', [group.name])} />} onMouseDown={event => { if (renaming) event.preventDefault(); }} onClick={() => { if (renaming) { if (finish()) menu.current?.focus(); return; } onCancel(); cancel.current = false; setName(group.name); setRenaming(true); }}><MoreHorizontalRegular aria-hidden="true" /></Tooltip.Trigger><Tooltip.Portal><Tooltip.Positioner sideOffset={6} className="sp-tooltip-positioner"><Tooltip.Popup className="sp-tooltip">{t('panel.editGroup', [group.name])}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>
  </header>;
}

let queue = Promise.resolve();
const request = (command, scope = {}, recalculate = false) => {
  const pending = queue.then(() => new Promise((resolve, reject) => {
    Object.assign(Asc.scope, scope);
    const timer = setTimeout(() => reject(Error(t('errors.panelUnresponsive'))), 15000);
    Asc.plugin.callCommand(command, false, recalculate, value => {
      clearTimeout(timer);
      try {
        const result = typeof value === 'string' ? JSON.parse(value) : value;
        if (!result || result.error) throw Error(translateError(result, 'errors.noDataReturned'));
        resolve(result);
      } catch (error) { reject(error); }
    });
  }));
  queue = pending.catch(() => {});
  return pending;
};

function StylePanel() {
  const [styles, setStyles] = useState([]);
  const [usage, setUsage] = useState({});
  const [filter, setFilter] = useState(readFilterPreference);
  const filterRef = useRef(filter);
  filterRef.current = filter;
  const usageCache = useRef({ stale: true, revision: [] });
  const [current, setCurrent] = useState('');
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [menuActions, setMenuActions] = useState([]);
  const [menuEditable, setMenuEditable] = useState(false);
  const [openStyleMenu, setOpenStyleMenu] = useState(null);
  const outsideClose = useRef(false);
  const editing = useRef(null);
  const panel = useRef(null);
  const closeModal = useRef(null);
  const refresh = useRef(null);
  const [preferenceKey] = useState(preferenceStorageKey);
  const [organization, setOrganization] = useState(defaultOrganization);
  const organizationRef = useRef(organization);
  organizationRef.current = organization;
  const lastCatalog = useRef([]);
  const [creating, setCreating] = useState(false);
  const [groupName, setGroupName] = useState('');
  const pointerDrag = useRef(null);
  const list = useRef(null);
  // Selection-only notifications do not repeat catalog sorting or document traversal.
  const display = useMemo(() => displayStyles(styles, organization, query, { mode: filter, usage }), [styles, organization, query, filter, usage]);
  refresh.usage = (invalidate = false) => {
    if (invalidate) usageCache.current.stale = true;
    if (filterRef.current !== 'used') return;
    try {
      const host = window.parent;
      const revision = usageRevision(host);
      const previous = usageCache.current.revision;
      if (!usageCache.current.stale) {
        if (revision.every((value, index) => value === previous[index])) return;
        if (onlyTypedPlainText(previous, revision, host.AscDFH)) {
          usageCache.current.revision = revision;
          return;
        }
      }
      const next = readStyleData(host, window.readPanelStyleUsage);
      setUsage(previous => sameUsageMembers(previous.used, next.used) &&
        sameUsageMembers(previous.unknownTypes, next.unknownTypes) ? previous : next);
      usageCache.current = { stale: false, revision };
    } catch (error) { setMessage(error.message); }
  };
  const changeFilter = value => {
    filterRef.current = value;
    setFilter(value);
    try { localStorage.setItem(filterPreferenceKey, value); } catch {}
    if (value === 'used') refresh.usage();
  };
  const organizationStore = useRef(null);
  if (!organizationStore.current) {
    let legacy;
    try { legacy = preferenceKey && localStorage.getItem(preferenceKey); } catch {}
    organizationStore.current = createOrganizationStore({
      legacy,
      read: () => readStyleData(window.parent, window.readPanelOrganization).organization,
      write: (serialized, options) => {
        if (!canEditStyles(window.parent)) throw Error(t('errors.organizationWriteDenied'));
        const api = window.parent.AscBuilder?.Word?.Api;
        const snapshot = JSON.stringify(organizationForStyleEdit(parseOrganization(serialized), lastCatalog.current));
        return runStyleCommand(api, window.writePanelOrganization, { panelOrganization: snapshot.length <= organizationLimit ? snapshot : serialized, panelOrganizationOnlyIfMissing: options.onlyIfMissing, panelOrganizationPrevious: options.previous }, { organization: true });
      },
      onChange: next => { organizationRef.current = next; setOrganization(next); },
      onError: setMessage,
    });
  }
  const updateOrganization = transform => organizationStore.current.update(transform);
  const toggleGroup = id => {
    const collapse = !organizationRef.current.closed.includes(id);
    updateOrganization(value => {
      const closed = value.closed.filter(item => item !== id);
      if (collapse) closed.push(id);
      return { ...value, closed };
    });
  };
  const startPointer = (event, kind, key) => {
    if (busy || query || event.target.closest('.icon-button, .sp-group-options, input, select')) return;
    pointerDrag.current?.begin(event.nativeEvent, { kind, key, element: event.currentTarget });
  };
  useEffect(() => {
    const controller = createPanelPointerDrag(panel.current, list.current, (source, target) => {
      updateOrganization(value => source.kind === 'group' ? moveGroup(value, source.key, target.group, target.before) : moveStyle(value, lastCatalog.current, source.key, target.group, target.style, target.before));
    });
    pointerDrag.current = controller;
    // ONLYOFFICE reports releases outside this iframe through its plugin API.
    const previousExternalMouseUp = Asc.plugin.onExternalMouseUp;
    const externalMouseUp = function(...args) {
      controller.cancel();
      return previousExternalMouseUp?.apply(this, args);
    };
    Asc.plugin.onExternalMouseUp = externalMouseUp;
    return () => {
      if (Asc.plugin.onExternalMouseUp === externalMouseUp) Asc.plugin.onExternalMouseUp = previousExternalMouseUp;
      controller.destroy(); pointerDrag.current = null;
    };
  }, []);
  const addGroup = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (await updateOrganization(value => createGroup(value, groupName))) {
        setCreating(false);
        setGroupName('');
      }
    } finally { setBusy(false); }
  };

  useEffect(() => {
    let mounted = true;
    let visible = true;
    let styleRevision = 0;
    let currentName = '';
    let defaultsSignature;
    const editor = window.parent.Asc?.editor || window.parent.editor;
    if (!editor?.asc_registerCallback || !editor?.asc_unregisterCallback) {
      setMessage(t('errors.styleRefreshUnavailable'));
      return;
    }
    const selection = name => {
      if (!mounted || !visible) return;
      styleRevision += 1;
      const next = name || '';
      const changed = currentName !== next;
      currentName = next;
      setCurrent(previous => previous === next ? previous : next);
      if (changed) refresh.usage?.();
    };
    // SDK 10.0.0 emits this even when already modified; unchanged revisions are O(1).
    const documentModified = () => {
      if (mounted && visible) refresh.usage?.();
    };
    const load = async () => {
      if (!mounted || !visible) return;
      const revision = styleRevision;
      try {
        const data = await readStyleData(window.parent, window.readPanelStyles);
        if (mounted && visible) {
          const nextStyles = panelStyles(data);
          defaultsSignature = JSON.stringify(data.defaults);
          const currentOrganization = organizationStore.current.load();
          organizationStore.current.present(reconcileOrganization(currentOrganization, lastCatalog.current, nextStyles));
          lastCatalog.current = nextStyles;
          setStyles(nextStyles);
          if (revision === styleRevision) { currentName = data.current || ''; setCurrent(currentName); }
          setMessage(organizationStore.current.message || '');
          refresh.usage?.(true);
        }
      } catch (error) { if (mounted) setMessage(error.message); }
    };
    const theme = next => { document.documentElement.dataset.theme = next?.type === 'light' ? 'light' : 'dark'; editing.current?.command('styleDialogTheme', next); };
    // Style history emits asc_onInitEditorStyles; isolated document-default
    // history does not. Compare only those two small records before deciding
    // whether the unchanged catalog needs to be serialized again.
    const undoRedo = () => {
      if (!mounted || !visible) return;
      try {
        const data = readStyleData(window.parent, window.readPanelDefaults);
        if (JSON.stringify(data.defaults) !== defaultsSignature) { load(); return; }
        organizationStore.current.load();
        refresh.usage?.(true);
      } catch (error) { setMessage(error.message); }
    };
    refresh.current = load;
    theme(Asc.plugin.theme);
    Asc.plugin.onThemeChanged = theme;
    const visibility = new IntersectionObserver(entries => {
      const next = entries[0]?.isIntersecting;
      const reopened = next && !visible;
      visible = Boolean(next);
      if (reopened) load();
    });
    visibility.observe(panel.current);
    let listening = false;
    const subscribe = () => {
      if (listening) return;
      editor.asc_registerCallback('asc_onParaStyleName', selection);
      editor.asc_registerCallback('asc_onInitEditorStyles', load);
      editor.asc_registerCallback('asc_onUndoRedo', undoRedo);
      editor.asc_registerCallback('asc_onDocumentModifiedChanged', documentModified);
      listening = true;
    };
    const unsubscribe = () => {
      if (!listening) return;
      editor.asc_unregisterCallback('asc_onParaStyleName', selection);
      editor.asc_unregisterCallback('asc_onInitEditorStyles', load);
      editor.asc_unregisterCallback('asc_onUndoRedo', undoRedo);
      editor.asc_unregisterCallback('asc_onDocumentModifiedChanged', documentModified);
      listening = false;
    };
    const resume = event => { if (event.persisted) { subscribe(); load(); } };
    subscribe();
    window.addEventListener('pagehide', unsubscribe);
    window.addEventListener('pageshow', resume);
    const closeWindow = () => {
      if (!editing.current) return;
      editing.current.close();
      editing.current = null;
      load();
    };
    closeModal.current = closeWindow;
    Asc.plugin.button = (id, windowId) => {
      if (windowId && windowId !== window.frameElement?.id) editing.current?.command('styleDialogRequestClose', {});
      else if (editing.current) editing.current.command('styleDialogRequestClose', {}); // the editor window confirms its drafts first
      else { root.unmount(); Asc.plugin.executeCommand('close', ''); }
    };
    load();
    return () => {
      mounted = false;
      refresh.current = null;
      refresh.usage = null;
      visibility.disconnect();
      unsubscribe();
      window.removeEventListener('pagehide', unsubscribe);
      window.removeEventListener('pageshow', resume);
      closeModal.current = null;
      Asc.plugin.onThemeChanged = undefined;
    };
  }, []);

  useEffect(() => {
    if (!openStyleMenu) return;
    // Pointer events in the parent editor do not bubble into this plugin iframe.
    const dismiss = () => { outsideClose.current = true; setOpenStyleMenu(null); };
    window.addEventListener('blur', dismiss);
    return () => window.removeEventListener('blur', dismiss);
  }, [openStyleMenu]);

  const apply = async style => {
    if (busy) return;
    setBusy(true);
    try {
      if (!canEditStyles(window.parent)) throw Error(t('errors.editStylesDenied'));
      readStyleData(window.parent, window.applyPanelStyle, { panelStyleName: style.name });
      await request(window.applyPanelStyle, { panelStyleName: style.name }, true);
      refresh.usage?.(true);
      setMessage('');
      window.parent.focus();
      Asc.plugin.executeMethod('FocusEditor', []);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  function edit(style, create = false) {
    if (!canEditStyles(window.parent)) { setMessage(t('errors.editStylesDenied')); return; }
    if (editing.current) { if (create) setMessage(t('errors.closeStyleFirst')); else if (style) editing.current.command('styleDialogSwitch', { name: style.name }); return; }
    const modal = new Asc.PluginWindow();
    editing.current = modal;
    modal.attachEvent('styleDialogClose', () => closeModal.current?.());
    const url = new URL(window.styleDialogUrl, location.href);
    if (Asc.plugin.info.options?.nativeFontPicker) url.searchParams.set('nativeFonts', '1');
    if (style) url.searchParams.set('styleName', style.name);
    if (create) url.searchParams.set('newStyle', '1');
    let saved;
    try { saved = readWindowState(window.parent.localStorage); } catch {}
    const { innerWidth, innerHeight } = window.parent, height = Math.min(WINDOW_SIZE[1], innerHeight), width = Math.min(saved?.wide === false ? WINDOW_MIN_WIDTH : WINDOW_SIZE[0], innerWidth);
    modal.show({ url: url.href, description: t('editor.modifyStyle'), type: 'window', isCustomWindow: true, isVisual: true, isModal: false, EditorsSupport: ['word'], size: [width, height], buttons: [] });
    // Official 10.0 ResizeWindow turns on the native side borders; equal min/max heights keep it horizontal only.
    Asc.plugin.executeMethod('ResizeWindow', [modal.id, [width, height], [Math.min(WINDOW_MIN_WIDTH, width), height], [WINDOW_SIZE[0], height]]);
  }

  useEffect(() => {
    openGalleryStyle = name => edit({ name });
    if (pendingGalleryStyle) {
      const name = pendingGalleryStyle;
      pendingGalleryStyle = undefined;
      openGalleryStyle(name);
    }
    return () => { openGalleryStyle = undefined; };
  }, []);

  const openMenu = style => {
    try { setMenuEditable(canEditStyles(window.parent)); setMenuActions(styleMenuActions(window.parent, style)); }
    catch (error) { setMenuEditable(false); setMenuActions([]); setMessage(error.message); }
  };
  const runMenuAction = async (style, id) => {
    if (busy) return;
    setBusy(true);
    try {
      const action = styleMenuActions(window.parent, style, { forExecution: true }).find(item => item.id === id);
      if (!action || action.disabled) return;
      if (action.run() === null) return;
      await refresh.current?.();
      window.parent.focus();
      Asc.plugin.executeMethod('FocusEditor', []);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };

  const styleRow = style => {
    const type = ({ paragraph: t('editor.paragraph'), character: t('editor.character'), table: t('editor.table'), numbering: t('editor.numbering') })[style.type];
    const TypeIcon = ({ paragraph: TextParagraphRegular, character: TextCaseTitleRegular, table: TableRegular, numbering: TextNumberListLtrRegular })[style.type] || TextParagraphRegular;
    const description = t(style.fontSizeInherited ? 'panel.styleTitleInherited' : 'panel.styleTitle', [style.name, type]);
    return <li key={style.id} data-style-key={styleKey(style)} data-preview-surface={style.previewSurface} style={{ '--sp-preview-size': style.fontSizeInherited ? 'var(--type-body-size)' : `${Math.min(22, style.font.fontSize * 4 / 3)}px` }} onPointerDown={event => startPointer(event, 'style', styleKey(style))} className={`sp-card${style.name === current ? ' is-current' : ''}`}>
        <Tooltip.Root disableHoverablePopup><Tooltip.Trigger render={<button type="button" className="sp-apply" disabled={busy} draggable={false} aria-label={t('panel.applyStyle', [style.name])} aria-description={description} aria-pressed={style.name === current} />} onClick={() => apply(style)}>
          <span className="sp-preview">
            <span style={{ fontFamily: JSON.stringify(style.font.fontFamily), fontWeight: style.font.bold ? 700 : 400, fontStyle: style.font.italic ? 'italic' : 'normal', '--sp-document-color': style.font.color || 'var(--ui-text)',
              fontVariantCaps: style.font.smallCaps ? 'small-caps' : 'normal', textTransform: style.font.caps ? 'uppercase' : 'none', letterSpacing: `${style.font.tracking}pt`, position: 'relative', top: `${-style.font.position}pt`,
              textDecorationLine: [style.font.underline && 'underline', style.font.strike && 'line-through'].filter(Boolean).join(' ') || 'none', textDecorationStyle: style.font.doubleStrike ? 'double' : 'solid' }}>{style.marker ? `${style.marker}\u00a0` : ''}{style.name}</span>
          </span>
          <CheckmarkRegular aria-hidden="true" className="sp-current-mark" />
          <span className="sp-style-type" role="img" aria-label={type} title={type}><TypeIcon aria-hidden="true" /></span>
        </Tooltip.Trigger><Tooltip.Portal><Tooltip.Positioner side="left" sideOffset={6} className="sp-tooltip-positioner"><Tooltip.Popup className="sp-tooltip">{description}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>
        <Menu.Root modal={false} open={openStyleMenu === styleKey(style)} onOpenChange={open => { if (open) { outsideClose.current = false; openMenu(style); } setOpenStyleMenu(current => open ? styleKey(style) : current === styleKey(style) ? null : current); }}><Menu.Trigger disabled={busy} render={<IconButton label={t('common.optionsFor', [style.name])} />}><MoreHorizontalRegular /></Menu.Trigger>
          <Menu.Portal><Menu.Positioner side="bottom" align="end" sideOffset={8} collisionPadding={8} className="sp-menu-positioner"><Menu.Popup className="sp-menu" finalFocus={() => !outsideClose.current}><Menu.Item disabled={busy || !menuEditable} onClick={() => edit(style)}>{t('panel.editStyle')}</Menu.Item>{menuActions.map(action => <Menu.Item key={action.id} disabled={action.disabled || busy} onClick={() => runMenuAction(style, action.id)}>{action.label}</Menu.Item>)}</Menu.Popup></Menu.Positioner></Menu.Portal>
        </Menu.Root>
      </li>;
  };

  return <Tooltip.Provider delay={500}><section ref={panel} className="sp-panel" aria-label={t('panel.title')} onPointerEnter={() => refresh.usage?.()} onFocus={() => refresh.usage?.()}>
    <div className="sp-search"><SearchRegular aria-hidden="true" /><input className="sd-text-input" type="search" aria-label={t('panel.search.placeholder')} placeholder={t('panel.search.placeholder')} value={query} onChange={event => setQuery(event.target.value)} /><button type="button" className="sp-new-style" disabled={busy} onClick={() => edit(null, true)}>{t('editor.newStyle')}</button></div>
    {creating && organization.view === 'groups' && <section className="sp-create-form" aria-label={t('panel.createGroup')}><label>{t('panel.groupName')}<input autoFocus disabled={busy} className="sd-text-input" maxLength={60} value={groupName} onChange={event => setGroupName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addGroup(); } if (event.key === 'Escape') { setCreating(false); setMessage(''); } }} /></label><div><button type="button" disabled={busy} onClick={() => { setCreating(false); setMessage(''); }}>{t('common.cancel')}</button><button type="button" disabled={busy} onClick={addGroup}>{t('common.create')}</button></div></section>}
    {message && <p className="sp-message" role="alert">{message}</p>}
    <div ref={list} className="sp-list" role="region" aria-label={t('panel.availableStyles')} aria-busy={busy} data-group-id={organization.view === 'list' ? '_all' : undefined}>
      {organization.view === 'list' ? <ul className="sp-flat-list">{display.list.map(styleRow)}</ul> : display.groups.map(group => <section key={group.id} className="sp-group" data-group-id={group.id}>
        <GroupHeading group={group} onCancel={() => setMessage('')} collapsed={!query && organization.closed.includes(group.id)} searching={Boolean(query)} onToggle={() => toggleGroup(group.id)} onPointerDown={event => startPointer(event, 'group', group.id)} onRename={name => { try { updateOrganization(value => renameGroup(value, group.id, name)); setMessage(''); return true; } catch (error) { setMessage(error.message); return false; } }} />
        <div id={`sp-group-${group.id}`} hidden={!query && organization.closed.includes(group.id)}>{(query || !organization.closed.includes(group.id)) && (group.styles.length ? <ul className="sp-group-list">{group.styles.map(styleRow)}</ul> : <p className="sp-empty">{t('panel.dropStyles')}</p>)}</div>
      </section>)}
      {!display.list.length && !display.groups.some(group => group.styles.length) && styles.length > 0 && (filter !== 'used' || Array.isArray(usage.used)) && <div className="sp-filter-empty"><p>{filter === 'all' ? t('panel.emptySearch') : query.trim() ? t('panel.emptyFilteredSearch', [filter === 'used' ? t('panel.usedStyles') : t('panel.documentStyles')]) : filter === 'used' ? t('panel.emptyUsed') : t('panel.emptyDocument')}</p>{filter !== 'all' && <button type="button" onClick={() => changeFilter('all')}>{query.trim() ? t('panel.searchAll') : t('panel.showAll')}</button>}</div>}
    </div>
    <footer className="sp-filter" role="group" aria-labelledby="sp-filter-label"><span id="sp-filter-label" className="sp-filter-label">{t('panel.show')}</span>
    <div className="sp-view"><div className="sp-segment" role="group" aria-label={t('panel.view')}><button type="button" aria-pressed={organization.view === 'groups'} onClick={() => updateOrganization(value => ({ ...value, view: 'groups' }))}>{t('panel.groups')}</button><button type="button" aria-pressed={organization.view === 'list'} onClick={() => { setCreating(false); setMessage(''); updateOrganization(value => ({ ...value, view: 'list' })); }}>{t('panel.list')}</button></div>{organization.view === 'list' && <AppSelect label={t('panel.sort')} className="sp-sort" side="top" popupClassName="sp-select-popup" itemClassName="sp-sort-option" value={organization.sort} onValueChange={sort => updateOrganization(value => ({ ...value, sort }))} options={[{value:'az', label:t('panel.sortAZ')}, {value:'za', label:t('panel.sortZA')}, {value:'manual', label:t('panel.sortManual')}, {value:'original', label:t('panel.sortOriginal')}]} />}{organization.view === 'groups' && <Tooltip.Root><Tooltip.Trigger render={<IconButton label={t('panel.createGroup')} />} onClick={() => { setCreating(true); setGroupName(''); setMessage(''); }}><FolderAddRegular aria-hidden="true" /></Tooltip.Trigger><Tooltip.Portal><Tooltip.Positioner sideOffset={6} className="sp-tooltip-positioner"><Tooltip.Popup className="sp-tooltip">{t('panel.createGroup')}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal></Tooltip.Root>}</div>
      <AppSelect label={t('panel.showStyles')} className="sp-filter-select" side="top" popupClassName="sp-select-popup" value={filter} onValueChange={changeFilter} options={[{value:'used', label:t('panel.usedStyles')}, {value:'document', label:t('panel.documentStyles')}, {value:'all', label:t('panel.allStyles')}]} />
    </footer>
  </section></Tooltip.Provider>;
}

let openGalleryStyle;
let pendingGalleryStyle;
Asc.plugin.event_onAdvancedEditStyle = name => {
  if (typeof name !== 'string' || !name) return;
  if (openGalleryStyle) openGalleryStyle(name);
  else pendingGalleryStyle = name;
};

const root = createRoot(document.getElementById('root'));
export function init() { document.title = t('panel.title'); document.documentElement.lang = getUILanguage(); root.render(<StylePanel />); }
Asc.plugin.button = () => Asc.plugin.executeCommand('close', '');

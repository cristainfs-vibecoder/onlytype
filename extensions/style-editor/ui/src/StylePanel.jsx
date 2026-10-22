import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Menu } from '@base-ui/react';
import { ChevronRightRegular, EditRegular, FolderAddRegular, MoreHorizontalRegular, SearchRegular } from '@fluentui/react-icons';
import { IconButton } from './shared/components/ui.jsx';
import { panelStyles } from './panel-model.js';
import { canEditStyles, styleMenuActions } from './native-style-menu.js';
import { readStyleData } from './read-style-data.js';
import { createGroup, defaultOrganization, displayStyles, moveGroup, moveStyle, readOrganization, reconcileOrganization, renameGroup, styleKey } from './panel-organization.js';
import './shared/lib/focus-modality.js';
import './tokens.css';
import './controls.css';
import './dialog.css';
import { createPanelPointerDrag } from './panel-pointer-drag.js';
import './panel.css';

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
    {renaming ? <div className="sp-group-name-editor"><input autoFocus aria-label={`Nome do grupo ${group.name}`} maxLength={60} value={name} onFocus={event => event.target.select()} onChange={event => setName(event.target.value)} onBlur={event => { if (!finish() && document.hasFocus()) event.currentTarget.focus(); }} onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); if (finish()) menu.current?.focus(); }
      if (event.key === 'Escape') { event.preventDefault(); cancel.current = true; setRenaming(false); onCancel(); menu.current?.focus(); }
    }} /><ChevronRightRegular aria-hidden="true" className={`sp-chevron${collapsed ? '' : ' is-open'}`} /></div> : <button type="button" className="sp-group-toggle" draggable={false} aria-expanded={!collapsed} disabled={searching} onClick={onToggle}><strong>{group.name}</strong><ChevronRightRegular aria-hidden="true" className={`sp-chevron${collapsed ? '' : ' is-open'}`} /></button>}
    <button ref={menu} type="button" className="sp-group-options" aria-label={`Editar grupo ${group.name}`} onMouseDown={event => { if (renaming) event.preventDefault(); }} onClick={() => { if (renaming) { if (finish()) menu.current?.focus(); return; } onCancel(); cancel.current = false; setName(group.name); setRenaming(true); }}><MoreHorizontalRegular /></button>
  </header>;
}

let queue = Promise.resolve();
const request = (command, scope = {}, recalculate = false) => {
  const pending = queue.then(() => new Promise((resolve, reject) => {
    Object.assign(Asc.scope, scope);
    const timer = setTimeout(() => reject(Error('O editor não respondeu. Reabra o painel.')), 15000);
    Asc.plugin.callCommand(command, false, recalculate, value => {
      clearTimeout(timer);
      try {
        const result = typeof value === 'string' ? JSON.parse(value) : value;
        if (!result || result.error) throw Error(result?.error || 'O editor não retornou os dados.');
        resolve(result);
      } catch (error) { reject(error); }
    });
  }));
  queue = pending.catch(() => {});
  return pending;
};

function StylePanel() {
  const [styles, setStyles] = useState([]);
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
  const [organization, setOrganization] = useState(() => {
    try { return readOrganization(preferenceKey && localStorage.getItem(preferenceKey)); }
    catch { return defaultOrganization(); }
  });
  const organizationRef = useRef(organization);
  organizationRef.current = organization;
  const lastCatalog = useRef([]);
  const [creating, setCreating] = useState(false);
  const [groupName, setGroupName] = useState('');
  const pointerDrag = useRef(null);
  const list = useRef(null);
  // Selection notifications change only `current`: catalog sorting is not repeated.
  const display = useMemo(() => displayStyles(styles, organization, query), [styles, organization, query]);
  const updateOrganization = transform => {
    const current = organizationRef.current;
    const next = transform(current);
    if (next === current) return;
    organizationRef.current = next;
    setOrganization(next);
    try { if (preferenceKey) localStorage.setItem(preferenceKey, JSON.stringify(next)); } catch {}
  };
  const toggleGroup = id => updateOrganization(value => ({ ...value, closed: value.closed.includes(id) ? value.closed.filter(item => item !== id) : [...value.closed, id] }));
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
  const addGroup = () => {
    try { updateOrganization(value => createGroup(value, groupName)); setCreating(false); setGroupName(''); setMessage(''); }
    catch (error) { setMessage(error.message); }
  };

  useEffect(() => {
    let mounted = true;
    let visible = true;
    let styleRevision = 0;
    const editor = window.parent.Asc?.editor || window.parent.editor;
    if (!editor?.asc_registerCallback || !editor?.asc_unregisterCallback) {
      setMessage('O editor não disponibilizou a atualização de estilos. Reabra o documento.');
      return;
    }
    const selection = name => {
      if (!mounted || !visible) return;
      styleRevision += 1;
      setCurrent(previous => previous === name ? previous : name || '');
    };
    const load = async () => {
      const revision = styleRevision;
      try {
        const data = await readStyleData(window.parent, window.readPanelStyles);
        if (mounted) {
          const nextStyles = panelStyles(data);
          updateOrganization(current => reconcileOrganization(current, lastCatalog.current, nextStyles));
          lastCatalog.current = nextStyles;
          setStyles(nextStyles);
          if (revision === styleRevision) setCurrent(data.current || '');
          setMessage('');
        }
      } catch (error) { if (mounted) setMessage(error.message); }
    };
    const theme = next => { document.documentElement.dataset.theme = next?.type === 'light' ? 'light' : 'dark'; };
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
      editor.asc_registerCallback('asc_onUndoRedo', load);
      listening = true;
    };
    const unsubscribe = () => {
      if (!listening) return;
      editor.asc_unregisterCallback('asc_onParaStyleName', selection);
      editor.asc_unregisterCallback('asc_onInitEditorStyles', load);
      editor.asc_unregisterCallback('asc_onUndoRedo', load);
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
      if (windowId && windowId !== window.frameElement?.id) closeWindow();
      else { root.unmount(); Asc.plugin.executeCommand('close', ''); }
    };
    load();
    return () => {
      mounted = false;
      refresh.current = null;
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
      if (!canEditStyles(window.parent)) throw Error('O documento não permite editar estilos neste momento.');
      readStyleData(window.parent, window.applyPanelStyle, { panelStyleName: style.name });
      await request(window.applyPanelStyle, { panelStyleName: style.name }, true);
      setMessage('');
      Asc.plugin.executeMethod('FocusEditor', []);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const edit = style => {
    if (!canEditStyles(window.parent)) { setMessage('O documento não permite editar estilos neste momento.'); return; }
    if (editing.current) return;
    const modal = new Asc.PluginWindow();
    editing.current = modal;
    modal.attachEvent('styleDialogClose', () => closeModal.current?.());
    const url = new URL(window.styleDialogUrl, location.href);
    url.searchParams.set('styleName', style.name);
    modal.show({ url: url.href, description: 'Modificar estilo', type: 'window', isVisual: true, isModal: true, EditorsSupport: ['word'], size: [1040, 704], buttons: [] });
  };

  const openMenu = style => {
    try { setMenuEditable(canEditStyles(window.parent)); setMenuActions(styleMenuActions(window.parent, style)); }
    catch (error) { setMenuEditable(false); setMenuActions([]); setMessage(error.message); }
  };
  const runMenuAction = async (style, id) => {
    if (busy) return;
    setBusy(true);
    try {
      const action = styleMenuActions(window.parent, style).find(item => item.id === id);
      if (!action || action.disabled) return;
      action.run();
      await refresh.current?.();
      Asc.plugin.executeMethod('FocusEditor', []);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };

  const styleRow = style => <li key={style.id} data-style-key={styleKey(style)} style={style.surface} onPointerDown={event => startPointer(event, 'style', styleKey(style))} className={`sp-card${style.name === current ? ' is-current' : ''}`}>
        <button type="button" className="sp-apply" disabled={busy} draggable={false} aria-label={`Aplicar ${style.name}`} aria-pressed={style.name === current} onClick={() => apply(style)}>
          <span className="sp-preview" style={{ paddingInlineStart: `${Math.max(0, style.paragraph.left)}pt`, paddingInlineEnd: `${Math.max(0, style.paragraph.right)}pt`, textIndent: `${style.paragraph.firstLine}pt`, textAlign: style.paragraph.alignment === 'both' ? 'justify' : style.paragraph.alignment }}>
            <span style={{ fontFamily: JSON.stringify(style.font.fontFamily), fontSize: `${style.font.fontSize}pt`, fontWeight: style.font.bold ? 700 : 400, fontStyle: style.font.italic ? 'italic' : 'normal', color: style.font.color || 'var(--ui-text)',
              fontVariantCaps: style.font.smallCaps ? 'small-caps' : 'normal', textTransform: style.font.caps ? 'uppercase' : 'none', letterSpacing: `${style.font.tracking}pt`, position: 'relative', top: `${-style.font.position}pt`,
              textDecorationLine: [style.font.underline && 'underline', style.font.strike && 'line-through'].filter(Boolean).join(' ') || 'none', textDecorationStyle: style.font.doubleStrike ? 'double' : 'solid' }}>{style.marker ? `${style.marker}\u00a0` : ''}{style.name}</span>
          </span>
        </button>
        <Menu.Root modal={false} open={openStyleMenu === styleKey(style)} onOpenChange={open => { if (open) { outsideClose.current = false; openMenu(style); } setOpenStyleMenu(current => open ? styleKey(style) : current === styleKey(style) ? null : current); }}><Menu.Trigger disabled={busy} render={<IconButton label={`Opções de ${style.name}`} />}><MoreHorizontalRegular /></Menu.Trigger>
          <Menu.Portal><Menu.Positioner side="bottom" align="end" sideOffset={4} className="sp-menu-positioner"><Menu.Popup className="sp-menu" finalFocus={() => !outsideClose.current}>{menuActions.map(action => <Menu.Item key={action.id} disabled={action.disabled || busy} onClick={() => runMenuAction(style, action.id)}>{action.label}</Menu.Item>)}<Menu.Item disabled={busy || !menuEditable} onClick={() => edit(style)}><EditRegular />Editar estilo…</Menu.Item></Menu.Popup></Menu.Positioner></Menu.Portal>
        </Menu.Root>
      </li>;

  return <section ref={panel} className="sp-panel" aria-label="Estilos">
    <div className="sp-search"><SearchRegular aria-hidden="true" /><input className="sd-text-input" type="search" aria-label="Buscar estilos" placeholder="Buscar estilos" value={query} onChange={event => setQuery(event.target.value)} /></div>
    <div className="sp-view"><div className="sp-segment" aria-label="Visualização"><button type="button" aria-pressed={organization.view === 'groups'} onClick={() => updateOrganization(value => ({ ...value, view: 'groups' }))}>Grupos</button><button type="button" aria-pressed={organization.view === 'list'} onClick={() => { setCreating(false); setMessage(''); updateOrganization(value => ({ ...value, view: 'list' })); }}>Lista</button></div>{organization.view === 'list' && <select aria-label="Ordenar estilos" value={organization.sort} onChange={event => updateOrganization(value => ({ ...value, sort: event.target.value }))}><option value="az">Nome A–Z</option><option value="za">Nome Z–A</option><option value="original">Ordem original</option><option value="manual">Minha ordem</option></select>}{organization.view === 'groups' && <button type="button" className="sp-create" onClick={() => { setCreating(true); setGroupName(''); setMessage(''); }}><FolderAddRegular />Criar grupo</button>}</div>
    {creating && organization.view === 'groups' && <section className="sp-create-form" aria-label="Criar grupo"><label>Nome do grupo<input autoFocus className="sd-text-input" maxLength={60} value={groupName} onChange={event => setGroupName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addGroup(); } if (event.key === 'Escape') { setCreating(false); setMessage(''); } }} /></label><div><button type="button" onClick={() => { setCreating(false); setMessage(''); }}>Cancelar</button><button type="button" onClick={addGroup}>Criar</button></div></section>}
    {message && <p className="sp-message" role="alert">{message}</p>}
    <div ref={list} className="sp-list" aria-label="Estilos disponíveis" aria-busy={busy} data-group-id={organization.view === 'list' ? '_all' : undefined}>
      {organization.view === 'list' ? <ul className="sp-flat-list">{display.list.map(styleRow)}</ul> : display.groups.map(group => <section key={group.id} className="sp-group" data-group-id={group.id}>
        <GroupHeading group={group} onCancel={() => setMessage('')} collapsed={!query && organization.closed.includes(group.id)} searching={Boolean(query)} onToggle={() => toggleGroup(group.id)} onPointerDown={event => startPointer(event, 'group', group.id)} onRename={name => { try { updateOrganization(value => renameGroup(value, group.id, name)); setMessage(''); return true; } catch (error) { setMessage(error.message); return false; } }} />
        {(query || !organization.closed.includes(group.id)) && (group.styles.length ? <ul className="sp-group-list">{group.styles.map(styleRow)}</ul> : <p className="sp-empty">Solte estilos aqui.</p>)}
      </section>)}
      {!display.list.length && !display.groups.some(group => group.styles.length) && styles.length > 0 && <p className="sp-message">Nenhum estilo encontrado.</p>}
    </div>
  </section>;
}

const root = createRoot(document.getElementById('root'));
Asc.plugin.init = () => root.render(<StylePanel />);
Asc.plugin.button = () => Asc.plugin.executeCommand('close', '');

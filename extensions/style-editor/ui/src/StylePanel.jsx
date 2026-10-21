import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Menu } from '@base-ui/react';
import { EditRegular, MoreHorizontalRegular, SearchRegular } from '@fluentui/react-icons';
import { IconButton } from './shared/components/ui.jsx';
import { panelStyles } from './panel-model.js';
import './shared/lib/focus-modality.js';
import './tokens.css';
import './controls.css';
import './dialog.css';
import './panel.css';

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
  const editing = useRef(null);
  const panel = useRef(null);
  const closeModal = useRef(null);
  const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim();
  const visible = styles.filter(style => normalize(style.name).includes(normalize(query)));

  useEffect(() => {
    let mounted = true;
    let reading = false;
    let pending = false;
    let visible = true;
    const selection = async () => {
      if (!mounted || !visible || editing.current) return;
      pending = true;
      if (reading) return;
      reading = true;
      try {
        while (pending && mounted) {
          pending = false;
          const result = await request(window.readPanelCurrent);
          if (mounted) setCurrent(previous => previous === result.id ? previous : result.id || '');
        }
      } catch (error) { if (mounted) setMessage(error.message); }
      finally { reading = false; }
    };
    const load = async () => {
      try {
        const data = await request(window.readPanelStyles);
        if (mounted) { setStyles(panelStyles(data)); setMessage(''); }
        await selection();
      } catch (error) { if (mounted) setMessage(error.message); }
    };
    const theme = next => { document.documentElement.dataset.theme = next?.type === 'light' ? 'light' : 'dark'; };
    theme(Asc.plugin.theme);
    Asc.plugin.onThemeChanged = theme;
    const visibility = new IntersectionObserver(entries => {
      const next = entries[0]?.isIntersecting;
      if (next && !visible) load();
      visible = Boolean(next);
    });
    visibility.observe(panel.current);
    Asc.plugin.attachEditorEvent('onTargetPositionChanged', selection);
    const closeWindow = () => {
      if (!editing.current) return;
      editing.current.close();
      editing.current = null;
      load();
    };
    closeModal.current = closeWindow;
    Asc.plugin.button = (id, windowId) => {
      if (windowId) closeWindow();
      else { root.unmount(); Asc.plugin.executeCommand('close', ''); }
    };
    load();
    return () => {
      mounted = false;
      visibility.disconnect();
      Asc.plugin.detachEditorEvent('onTargetPositionChanged', selection);
      closeModal.current = null;
      Asc.plugin.onThemeChanged = undefined;
    };
  }, []);

  const apply = async style => {
    if (busy) return;
    setBusy(true);
    try {
      await request(window.applyPanelStyle, { panelStyleName: style.name }, true);
      const result = await request(window.readPanelCurrent);
      setCurrent(result.id || '');
      setMessage('');
      Asc.plugin.executeMethod('FocusEditor', []);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const edit = style => {
    if (editing.current) return;
    const modal = new Asc.PluginWindow();
    editing.current = modal;
    modal.attachEvent('styleDialogClose', () => closeModal.current?.());
    const url = new URL(window.styleDialogUrl, location.href);
    url.searchParams.set('styleName', style.name);
    modal.show({ url: url.href, description: 'Modificar estilo', type: 'window', isVisual: true, isModal: true, EditorsSupport: ['word'], size: [1040, 704], buttons: [] });
  };

  return <section ref={panel} className="sp-panel" aria-label="Estilos">
    <div className="sp-search"><SearchRegular aria-hidden="true" /><input className="sd-text-input" type="search" aria-label="Buscar estilos" placeholder="Buscar estilos" value={query} onChange={event => setQuery(event.target.value)} /></div>
    {message && <p className="sp-message" role="alert">{message}</p>}
    <ul className="sp-list" aria-label="Estilos disponíveis" aria-busy={busy}>
      {visible.map(style => <li key={style.id} className={`sp-card${style.id === current ? ' is-current' : ''}`}>
        <button type="button" className="sp-apply" disabled={busy} aria-label={`Aplicar ${style.name}`} aria-pressed={style.id === current} onClick={() => apply(style)}>
          <span className="sp-preview" style={{ paddingInlineStart: `${Math.max(0, style.paragraph.left)}pt`, paddingInlineEnd: `${Math.max(0, style.paragraph.right)}pt`, textIndent: `${style.paragraph.firstLine}pt`, textAlign: style.paragraph.alignment === 'both' ? 'justify' : style.paragraph.alignment }}>
            <span style={{ fontFamily: JSON.stringify(style.font.fontFamily), fontSize: `${style.font.fontSize}pt`, fontWeight: style.font.bold ? 700 : 400, fontStyle: style.font.italic ? 'italic' : 'normal', color: style.font.color || 'var(--ui-text)',
              fontVariantCaps: style.font.smallCaps ? 'small-caps' : 'normal', textTransform: style.font.caps ? 'uppercase' : 'none', letterSpacing: `${style.font.tracking}pt`, position: 'relative', top: `${-style.font.position}pt`,
              textDecorationLine: [style.font.underline && 'underline', style.font.strike && 'line-through'].filter(Boolean).join(' ') || 'none', textDecorationStyle: style.font.doubleStrike ? 'double' : 'solid' }}>{style.marker ? `${style.marker}\u00a0` : ''}{style.name}</span>
          </span>
        </button>
        <Menu.Root><Menu.Trigger render={<IconButton label={`Opções de ${style.name}`} />}><MoreHorizontalRegular /></Menu.Trigger>
          <Menu.Portal><Menu.Positioner side="bottom" align="end" sideOffset={4} className="sp-menu-positioner"><Menu.Popup className="sp-menu"><Menu.Item onClick={() => edit(style)}><EditRegular />Editar estilo…</Menu.Item></Menu.Popup></Menu.Positioner></Menu.Portal>
        </Menu.Root>
      </li>)}
    </ul>
    {!visible.length && styles.length > 0 && <p className="sp-message">Nenhum estilo encontrado.</p>}
  </section>;
}

const root = createRoot(document.getElementById('root'));
Asc.plugin.init = () => root.render(<StylePanel />);
Asc.plugin.button = () => Asc.plugin.executeCommand('close', '');

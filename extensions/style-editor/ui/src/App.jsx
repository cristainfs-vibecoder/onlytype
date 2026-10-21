import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DismissRegular, WeatherMoonRegular, WeatherSunnyRegular, TextAlignLeftRegular, TextAlignCenterRegular, TextAlignRightRegular, TextAlignJustifyRegular } from '@fluentui/react-icons';
import { AppSelect, Button, IconButton, Toggle } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { ColorPicker } from './shared/components/ColorPicker.jsx';
import { IconChoiceGroup } from './shared/components/IconChoiceGroup.jsx';
import { Island } from './Island.jsx';
import { ListEditor } from './ListEditor.jsx';
import { previewCounter } from './preview-counter.js';
import './shared/lib/focus-modality.js';
import './tokens.css';
import './controls.css';
import './dialog.css';

const tabs = [['general', 'Geral'], ['font', 'Fonte'], ['paragraph', 'Parágrafo'], ['tabs', 'Tabulações'], ['borders', 'Bordas e fundo'], ['numbering', 'Numeração'], ['language', 'Idioma']];
const options = entries => entries.map(([value, label]) => ({ value, label }));
const languages = options([['pt-BR', 'Português (Brasil)'], ['pt-PT', 'Português (Portugal)'], ['en-US', 'Inglês (EUA)'], ['en-GB', 'Inglês (Reino Unido)'], ['es-ES', 'Espanhol'], ['fr-FR', 'Francês'], ['de-DE', 'Alemão']]);
const highlights = options([['none', 'Nenhum'], ['yellow', 'Amarelo'], ['green', 'Verde'], ['cyan', 'Ciano'], ['magenta', 'Magenta'], ['red', 'Vermelho'], ['blue', 'Azul'], ['darkBlue', 'Azul escuro'], ['darkCyan', 'Ciano escuro'], ['darkGreen', 'Verde escuro'], ['darkMagenta', 'Magenta escuro'], ['darkRed', 'Vermelho escuro'], ['darkYellow', 'Amarelo escuro'], ['darkGray', 'Cinza escuro'], ['lightGray', 'Cinza claro'], ['white', 'Branco'], ['black', 'Preto']]);
const alignments = [['left', 'Esquerda', TextAlignLeftRegular], ['center', 'Centro', TextAlignCenterRegular], ['right', 'Direita', TextAlignRightRegular], ['both', 'Justificado', TextAlignJustifyRegular]];
const units = { fontSize: 2, left: 20, right: 20, firstLine: 20, before: 20, after: 20, tracking: 20, position: 2 };
const points = value => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value);
const request = (command, scope, recalculate = false) => new Promise((resolve, reject) => {
  Object.assign(Asc.scope, scope);
  const timer = setTimeout(() => reject(Error('O editor não respondeu. Reabra a janela.')), 15000);
  Asc.plugin.callCommand(command, false, recalculate, result => {
    clearTimeout(timer);
    if (typeof result === 'string') result = JSON.parse(result);
    if (!result || result.error) reject(Error(result?.error || 'O editor não retornou os dados.'));
    else resolve(result);
  });
});
const close = () => Asc.plugin.executeCommand('close', '');
const load = name => request(window.readStyle, { styleName: name });
const borderValue = (snapshot, side, draft = []) => {
  const prepared = draft.find(item => item.side === side);
  if (prepared) return { ...prepared, size: prepared.size / 8 };
  const current = snapshot.values.borders?.[side];
  const color = current?.color && [current.color.r, current.color.g, current.color.b].every(Number.isFinite) ? '#' + [current.color.r, current.color.g, current.color.b].map(value => value.toString(16).padStart(2, '0')).join('') : '#808080';
  return { side, type: current?.value || 'none', size: current?.sz ? current.sz / 8 : 1, space: current?.space || 0, color };
};

function App({ initial }) {
  const [snapshot, setSnapshot] = useState(initial);
  const [draft, setDraft] = useState({});
  const [active, setActive] = useState('font');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useState(() => new URLSearchParams(location.search).get('theme-type') === 'light' ? 'light' : 'dark');
  const [tabDraft, setTabDraft] = useState({ pos: 72, val: 'left' });
  const [tabIndex, setTabIndex] = useState(-1);
  const [tabPending, setTabPending] = useState(false);
  const [border, setBorder] = useState(() => borderValue(initial, 'bottom'));
  const [numbering, setNumbering] = useState(null);
  const [listDraft, setListDraft] = useState(null);
  const dialog = useRef(null);
  const readonly = snapshot.linked;
  const paragraph = snapshot.type === 'paragraph';
  const value = key => key in draft ? draft[key] : snapshot.values[key];
  const display = key => value(key) == null ? undefined : typeof value(key) === 'number' ? value(key) / (units[key] || 1) : value(key);
  const update = (key, next) => { setDraft(current => ({ ...current, [key]: next })); setMessage(''); };
  const number = (key, label, min = 0, max = 1584, step = .5) => <NumberField label={label} value={display(key)} unit="pt" min={min} max={max} step={step} inherited={value(key) == null} onValueChange={next => update(key, Math.round(next * (units[key] || 1)))} />;
  const choose = (key, label, choices) => <PropertyRow label={label}><AppSelect label={label} className="sd-wide" inherited={value(key) == null} value={value(key)} options={choices} onValueChange={next => update(key, next)} /></PropertyRow>;
  const toggle = (key, label) => <Toggle label={label} value={Boolean(value(key))} inherited={value(key) == null} onValueChange={next => update(key, next)} />;
  const color = (key, label) => <PropertyRow label={label}><ColorPicker label={label} value={value(key)} inherited={value(key) == null} onChange={next => update(key, next)} /></PropertyRow>;
  const allowed = id => paragraph || !['paragraph', 'tabs', 'borders', 'numbering'].includes(id);
  const selectedList = numbering?.lists.find(list => list.id === (draft.numbering?.id || numbering.current?.id));
  const selectedLevel = draft.numbering?.level ?? numbering?.current?.level ?? 0;
  const listValue = listDraft || selectedList?.levels;
  const listPending = Boolean(listDraft && JSON.stringify(listDraft) !== JSON.stringify(draft.numbering?.levels?.length ? draft.numbering.levels : selectedList?.levels));
  const dirty = Object.keys(draft).length > 0 || listPending || tabPending;

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { dialog.current?.querySelector('[role=tab][aria-selected=true]')?.focus(); }, []);
  useEffect(() => {
    const cancel = event => {
      if (event.key !== 'Escape' || event.defaultPrevented || busy) return;
      if (document.querySelector('[role=listbox][data-open], .color-picker-popup[data-open], .font-menu-popup[data-open]')) return;
      close();
    };
    document.addEventListener('keydown', cancel);
    return () => document.removeEventListener('keydown', cancel);
  }, [busy]);
  useEffect(() => {
    Asc.plugin.onThemeChanged = next => setTheme(next.type === 'light' ? 'light' : 'dark');
    return () => { Asc.plugin.onThemeChanged = undefined; };
  }, []);

  const activate = async id => {
    setActive(id);
    if (id !== 'numbering' || numbering || busy) return;
    setBusy(true);
    try { setNumbering(await request(window.readNumbering, { styleName: snapshot.name })); }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const changeStyle = async name => {
    if (dirty) { setMessage('Aplique ou descarte as alterações antes de trocar de estilo.'); return; }
    setBusy(true);
    try {
      const next = await load(name);
      setSnapshot(next); setDraft({}); setNumbering(null); setListDraft(null); setMessage(''); setTabIndex(-1); setTabPending(false); setBorder(borderValue(next, 'bottom'));
      setActive('font');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const apply = async finish => {
    if (busy || readonly) { if (finish && readonly) close(); return; }
    if (!dirty) { if (finish) close(); return; }
    if (listPending) { setMessage('Use Atualizar lista antes de aplicar.'); return; }
    setBusy(true);
    try {
      const changes = { ...draft };
      if (tabPending) changes.tabs = [...tabsValue.filter((item, index) => index !== tabIndex && item.pos !== Math.round(tabDraft.pos * 20)), { pos: Math.round(tabDraft.pos * 20), val: tabDraft.val }].sort((first, second) => first.pos - second.pos);
      await request(window.writeStyle, { styleName: snapshot.name, styleDefinition: snapshot.definition, styleChanges: changes }, true);
      if (finish) { close(); return; }
      setSnapshot(await load(snapshot.name)); setDraft({}); setListDraft(null); setTabPending(false); setTabIndex(-1);
      if (numbering) setNumbering(await request(window.readNumbering, { styleName: snapshot.name }));
      setMessage('Estilo aplicado');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const selectList = (id, level = selectedLevel) => {
    const list = numbering.lists.find(item => item.id === id);
    setListDraft(null);
    update('numbering', { id, level, baseline: list.definition, levels: draft.numbering?.id === id ? draft.numbering.levels : [] });
  };
  const stageList = levels => {
    update('numbering', { id: selectedList.id, level: selectedLevel, baseline: selectedList.definition, levels });
    setMessage('Lista preparada. Use Aplicar ou OK.');
  };
  const tabsValue = value('tabs') || [];
  const tabsEditable = tabsValue.every(tab => ['left', 'center', 'right'].includes(tab.val) && (!tab.leader || tab.leader === 'none'));
  const bordersEditable = Object.entries(snapshot.values.borders || {}).every(([side, entry]) => ['top', 'bottom', 'left', 'right', 'between'].includes(side) && ['single', 'none'].includes(entry.value) && Object.keys(entry).every(key => ['value', 'color', 'sz', 'space'].includes(key)) && (!entry.color || entry.color.auto === false && [entry.color.r, entry.color.g, entry.color.b].every(Number.isFinite)));
  const addTab = () => {
    const entry = { pos: Math.round(tabDraft.pos * 20), val: tabDraft.val };
    update('tabs', [...tabsValue.filter((item, index) => index !== tabIndex && item.pos !== entry.pos), entry].sort((first, second) => first.pos - second.pos));
    setTabIndex(-1);
    setTabPending(false);
  };
  const changeBorder = (key, next) => {
    const updated = { ...border, [key]: next };
    setBorder(updated);
    update('borders', [...(draft.borders || []).filter(item => item.side !== updated.side), { ...updated, size: Math.round(updated.size * 8) }]);
  };
  const base = snapshot.catalog.find(item => item.id === snapshot.base);
  const headingFont = display('fontFamily') || base?.text?.rFonts?.ascii || 'Arial';
  const fontSize = display('fontSize') || (base?.text?.sz ? base.text.sz / 2 : 12);
  const previewStyle = {
    fontFamily: `"${headingFont.replaceAll('"', '')}", serif`, fontSize: `${fontSize}pt`, fontWeight: value('bold') ? 700 : 400, fontStyle: value('italic') ? 'italic' : 'normal',
    color: value('color') || '#202020', textAlign: value('alignment') === 'both' ? 'justify' : value('alignment') || 'left',
    marginTop: `${display('before') || 0}pt`, marginBottom: `${display('after') || 0}pt`, paddingLeft: `${display('left') || 0}pt`, paddingRight: `${display('right') || 0}pt`, textIndent: `${display('firstLine') || 0}pt`,
    letterSpacing: `${display('tracking') || 0}pt`, textTransform: value('caps') ? 'uppercase' : 'none', fontVariant: value('smallCaps') ? 'small-caps' : 'normal',
    lineHeight: value('lineValue') ? value('lineRule') === 'auto' ? value('lineValue') / 240 : `${value('lineValue') / 20}pt` : 1.4,
    backgroundColor: value('fill') || 'transparent', textDecorationLine: [value('underline') && 'underline', (value('strike') || value('doubleStrike')) && 'line-through'].filter(Boolean).join(' ') || 'none'
  };
  const ThemeIcon = theme === 'dark' ? WeatherSunnyRegular : WeatherMoonRegular;
  return <section ref={dialog} className="document-dialog sd-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-busy={busy}>
    <header className="document-dialog-header sd-dialog-header"><h2 id="dialog-title">Modificar estilo</h2><div className="document-dialog-header-actions">
      <AppSelect label="Selecionar estilo" className="sd-style-switch" disabled={busy || dirty} value={snapshot.name} options={snapshot.catalog.map(item => ({ value: item.name, label: item.name }))} onValueChange={changeStyle} />
      <IconButton label={theme === 'dark' ? 'Tema claro' : 'Tema escuro'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><ThemeIcon /></IconButton>
      <IconButton label="Fechar" disabled={busy} onClick={close}><DismissRegular /></IconButton>
    </div></header>
    <div className="sd-identity"><span>Nome <strong>{snapshot.name}</strong></span><span>Tipo <strong>{readonly ? 'Vinculado' : paragraph ? 'Parágrafo' : 'Caractere'}</strong></span>{readonly && <span className="sd-tag">Somente leitura</span>}</div>
    <div className="document-dialog-tabs sd-tabs" role="tablist" aria-label="Formatação do estilo" onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); const enabled = tabs.filter(([id]) => allowed(id)); const index = enabled.findIndex(([id]) => id === active);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length;
      activate(enabled[next][0]); dialog.current.querySelector('#tab-' + enabled[next][0]).focus();
    }}>{tabs.filter(([id]) => allowed(id)).map(([id, label]) => <button key={id} id={'tab-' + id} type="button" role="tab" aria-selected={active === id} tabIndex={active === id ? 0 : -1} aria-controls={'panel-' + id} onClick={() => activate(id)}>{label}</button>)}</div>
    <div className="sd-body"><section className="sd-panel" role="tabpanel" id={'panel-' + active} aria-labelledby={'tab-' + active}>
      <fieldset className="sd-fieldset" disabled={readonly || busy}>
        {active === 'general' && <div className="sd-columns"><Island title="Herança"><PropertyRow label="Baseado em"><AppSelect label="Baseado em" className="sd-wide" value={draft.base || base?.name || ''} options={[...(!base ? [{ value: '', label: 'Sem estilo base', disabled: true }] : []), ...snapshot.catalog.filter(item => item.type === snapshot.type && item.name !== snapshot.name).map(item => ({ value: item.name, label: item.name }))]} onValueChange={next => update('base', next)} /></PropertyRow></Island><Island title="Estilo"><p className="sd-info">As alterações atualizam os trechos que usam este estilo.</p></Island></div>}
        {active === 'font' && <div className="sd-columns"><Island title="Fonte"><PropertyRow label="Família"><input aria-label="Família" className="sd-text-input sd-wide" value={value('fontFamily') || ''} placeholder="Herdado" maxLength={128} onChange={event => update('fontFamily', event.target.value)} /></PropertyRow>{number('fontSize', 'Tamanho', .5, 1638)}{toggle('bold', 'Negrito')}{toggle('italic', 'Itálico')}{color('color', 'Cor do texto')}</Island>
          <Island title="Decoração">{toggle('underline', 'Sublinhado')}{toggle('strike', 'Tachado')}{toggle('doubleStrike', 'Tachado duplo')}{choose('highlight', 'Realce', highlights)}{choose('vertAlign', 'Posição', options([['baseline', 'Normal'], ['superscript', 'Sobrescrito'], ['subscript', 'Subscrito']]))}{toggle('caps', 'Maiúsculas')}{toggle('smallCaps', 'Versalete')}</Island>
          <Island title="Espaçamento de caracteres">{number('tracking', 'Espaçamento', -20, 100, .1)}{number('position', 'Deslocamento', -100, 100)}</Island></div>}
        {active === 'paragraph' && <div className="sd-columns"><Island title="Alinhamento e recuos"><PropertyRow label="Alinhamento"><IconChoiceGroup label="Alinhamento" className="sd-alignment" value={value('alignment')} options={alignments.map(([key, label, icon]) => ({ value: key, label, icon }))} onValueChange={next => update('alignment', next)} /></PropertyRow>{number('left', 'À esquerda', -100)}{number('right', 'À direita', -100)}{number('firstLine', 'Primeira linha', -100)}</Island>
          <Island title="Espaçamento">{number('before', 'Antes')}{number('after', 'Depois')}<PropertyRow label="Entre linhas"><AppSelect label="Entre linhas" className="sd-wide" inherited={value('lineRule') == null} value={value('lineRule')} options={options([['auto', 'Múltiplos'], ['exact', 'Exatamente'], ['atLeast', 'Pelo menos']])} onValueChange={next => { update('lineRule', next); update('lineValue', next === 'auto' ? 240 : Math.round(fontSize * 20)); }} /></PropertyRow><NumberField label="Em" min={.05} max={value('lineRule') === 'auto' ? 132 : 1584} step={value('lineRule') === 'auto' ? .05 : .5} unit={value('lineRule') === 'auto' ? 'li' : 'pt'} value={value('lineValue') ? value('lineValue') / (value('lineRule') === 'auto' ? 240 : 20) : undefined} inherited={value('lineValue') == null} onValueChange={next => { update('lineRule', value('lineRule') || 'auto'); update('lineValue', Math.round(next * ((value('lineRule') || 'auto') === 'auto' ? 240 : 20))); }} />{toggle('contextual', 'Não espaçar mesmo estilo')}</Island>
          <Island title="Quebras e fluxo">{toggle('keepNext', 'Manter com o próximo')}{toggle('keepLines', 'Manter linhas juntas')}{toggle('widows', 'Controlar viúvas e órfãs')}{toggle('breakBefore', 'Quebra de página antes')}</Island><Island title="Estrutura">{choose('outline', 'Nível', Array.from({ length: 9 }, (_, index) => ({ value: index + 1, label: 'Nível ' + (index + 1) })))}</Island></div>}
        {active === 'tabs' && <div className="sd-columns"><Island title="Posições do estilo"><div className="sd-table" role="listbox" aria-label="Tabulações">{tabsValue.length ? tabsValue.map((tab, index) => <button className="sd-table-row" type="button" role="option" aria-selected={tabIndex === index} key={tab.pos} onClick={() => { setTabIndex(index); setTabDraft({ pos: tab.pos / 20, val: tab.val }); setTabPending(false); }}><span>{points(tab.pos / 20)} pt</span><span>{({ left: 'Esquerda', center: 'Centro', right: 'Direita', decimal: 'Decimal', bar: 'Barra' })[tab.val] || tab.val}</span></button>) : <p className="sd-empty">Nenhuma tabulação</p>}</div>{tabsEditable && <div className="sd-row-actions"><Button disabled={tabIndex < 0} onClick={() => { update('tabs', tabsValue.filter((item, index) => index !== tabIndex)); setTabIndex(-1); }}>Remover</Button></div>}</Island><Island title={tabIndex < 0 ? 'Nova tabulação' : 'Editar tabulação'}>{tabsEditable ? <><NumberField label="Posição" value={tabDraft.pos} min={0} max={1584} step={.5} onValueChange={next => { setTabDraft(current => ({ ...current, pos: next })); setTabPending(true); }} /><PropertyRow label="Alinhamento"><AppSelect label="Alinhamento da tabulação" className="sd-wide" value={tabDraft.val} options={options([['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']])} onValueChange={next => { setTabDraft(current => ({ ...current, val: next })); setTabPending(true); }} /></PropertyRow><div className="sd-row-actions"><Button onClick={addTab}>{tabIndex < 0 ? 'Adicionar' : 'Atualizar'}</Button></div></> : <p className="sd-info">Tabulações especiais preservadas.</p>}</Island></div>}
        {active === 'borders' && <div className="sd-columns"><Island title="Borda">{bordersEditable ? <><PropertyRow label="Lado"><AppSelect label="Lado da borda" className="sd-wide" value={border.side} options={options([['top', 'Superior'], ['bottom', 'Inferior'], ['left', 'Esquerda'], ['right', 'Direita'], ['between', 'Entre parágrafos']])} onValueChange={next => setBorder(borderValue(snapshot, next, draft.borders))} /></PropertyRow><PropertyRow label="Traço"><AppSelect label="Traço" className="sd-wide" value={border.type} options={options([['single', 'Contínuo'], ['none', 'Nenhum']])} onValueChange={next => changeBorder('type', next)} /></PropertyRow><NumberField label="Espessura" value={border.size} min={.25} max={6} step={.25} onValueChange={next => changeBorder('size', next)} /><NumberField label="Distância" value={border.space} min={0} max={31} onValueChange={next => changeBorder('space', next)} /><PropertyRow label="Cor da borda"><ColorPicker label="Cor da borda" value={border.color} onChange={next => changeBorder('color', next)} /></PropertyRow></> : <p className="sd-info">Bordas especiais preservadas.</p>}</Island><Island title="Fundo">{color('fill', 'Cor do parágrafo')}</Island></div>}
        {active === 'numbering' && (numbering ? <ListEditor header={<Island title="Lista vinculada"><PropertyRow label="Lista"><AppSelect label="Lista vinculada" className="sd-wide" disabled={listPending || Boolean(draft.numbering?.levels?.length)} value={selectedList?.id || ''} options={[...(!selectedList ? [{ value: '', label: 'Nenhuma', disabled: true }] : []), ...numbering.lists.map(list => ({ value: list.id, label: list.name }))]} onValueChange={id => selectList(id)} /></PropertyRow>{selectedList && <PropertyRow label="Nível do estilo"><AppSelect label="Nível da lista" className="sd-wide" disabled={listPending} value={selectedLevel} options={Array.from({ length: 9 }, (_, index) => ({ value: index, label: 'Nível ' + (index + 1) }))} onValueChange={level => selectList(selectedList.id, level)} /></PropertyRow>}</Island>} name={selectedList?.name} levels={selectedList?.editable ? listValue : null} baseline={draft.numbering?.levels?.length ? draft.numbering.levels : selectedList?.levels} initialLevel={selectedLevel} family={headingFont} counter={previewCounter} onChange={setListDraft} onSave={stageList} onReset={() => setListDraft(draft.numbering?.levels?.length ? structuredClone(draft.numbering.levels) : null)} /> : <p className="sd-info">Carregando listas…</p>)}
        {active === 'language' && <div className="sd-columns"><Island title="Idioma">{choose('language', 'Texto latino', languages)}</Island></div>}
      </fieldset>
    </section><aside className="sd-preview" aria-label="Prévia"><div className="sd-preview-head"><h3>Prévia</h3><span>100%</span></div><div className="sd-paper"><p className="sd-neighbor">O texto também organiza o pensamento.</p><p className="sd-sample" style={previewStyle}>Uma boa formatação dá ritmo à leitura. O espaço entre os parágrafos organiza as ideias e mantém o texto confortável.</p><p className="sd-neighbor">O próximo parágrafo continua a leitura.</p></div><dl className="sd-summary"><dt>{snapshot.name}</dt><dd>{headingFont} · {points(fontSize)} pt</dd><dd>Prévia aproximada</dd></dl></aside></div>
    <footer className="document-dialog-actions sd-actions"><span className="sd-status" role="status">{busy ? 'Aguarde…' : message || (listPending ? 'Use Atualizar lista antes de aplicar.' : dirty ? 'Alterações pendentes' : '')}</span><Button disabled={busy} onClick={close}>Cancelar</Button><Button disabled={busy || !dirty || readonly || listPending} onClick={() => apply(false)}>Aplicar</Button><Button variant="primary" disabled={busy || listPending} onClick={() => apply(true)}>OK</Button></footer>
  </section>;
}

const root = createRoot(document.getElementById('root'));
Asc.plugin.init = async () => {
  try { root.render(<App initial={await load(Asc.plugin.info.options?.styleName || '')} />); }
  catch (error) { root.render(<section className="sd-start-error"><p role="alert">{error.message}</p><Button onClick={close}>Fechar</Button></section>); }
};
Asc.plugin.button = close;

import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TextAlignLeftRegular, TextAlignCenterRegular, TextAlignRightRegular, TextAlignJustifyRegular } from '@fluentui/react-icons';
import { AppSelect, Button, Toggle } from './shared/components/ui.jsx';
import { NumberField } from './shared/components/InspectorFields.jsx';
import { PropertyRow } from './shared/components/PropertyRow.jsx';
import { ColorPicker } from './shared/components/ColorPicker.jsx';
import { IconChoiceGroup } from './shared/components/IconChoiceGroup.jsx';
import { Island } from './Island.jsx';
import { GeneralPanel } from './GeneralPanel.jsx';
import { FontPanel } from './FontPanel.jsx';
import { nameError } from './general.js';
import { availableListLevel, defaultListLevels } from './numbering-model.js';
import { ListEditor } from './ListEditor.jsx';
import { readStyleData } from './read-style-data.js';
import { previewCounter } from './preview-counter.js';
import { mergeTab, removeTabDraft, visibleListLevels } from './drafts.js';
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
const close = () => Asc.plugin.windowID ? Asc.plugin.sendToPlugin('styleDialogClose', {}) : Asc.plugin.executeCommand('close', '');
const load = name => readStyleData(window.parent, window.readStyle, { styleName: name });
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
  const [fontNames, setFontNames] = useState([]);
  const [active, setActive] = useState('font');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useState(() => new URLSearchParams(location.search).get('theme-type') === 'light' ? 'light' : 'dark');
  const [tabDraft, setTabDraft] = useState({ pos: 72, val: 'left' });
  const [tabIndex, setTabIndex] = useState(-1);
  const [tabPending, setTabPending] = useState(false);
  const [border, setBorder] = useState(() => borderValue(initial, 'bottom'));
  const [numbering, setNumbering] = useState(null);
  const [newListKind, setNewListKind] = useState('numbered');
  const dialog = useRef(null);
  const paragraph = snapshot.type === 'paragraph';
  const value = key => key in draft ? draft[key] : snapshot.values[key];
  const display = key => value(key) == null ? undefined : typeof value(key) === 'number' ? value(key) / (units[key] || 1) : value(key);
  const renameError = 'name' in draft ? nameError(draft.name, snapshot.catalog, snapshot.id) : '';
  const updateMany = patch => { setDraft(current => ({ ...current, ...patch })); setMessage(''); };
  const update = (key, next) => { setDraft(current => ({ ...current, [key]: next })); setMessage(''); };
  const number = (key, label, min = 0, max = 1584, step = .5) => <NumberField label={label} value={display(key)} unit="pt" min={min} max={max} step={step} onValueChange={next => update(key, Math.round(next * (units[key] || 1)))} />;
  const choose = (key, label, choices) => <PropertyRow label={label}><AppSelect label={label} className="sd-wide" value={value(key) ?? ''} options={value(key) == null ? [{ value: '', label: key === 'outline' ? 'Corpo do texto' : 'Automático', disabled: true }, ...choices] : choices} onValueChange={next => update(key, next)} /></PropertyRow>;
  const toggle = (key, label) => <Toggle label={label} value={Boolean(value(key))} onValueChange={next => update(key, next)} />;
  const color = (key, label) => <PropertyRow label={label}><ColorPicker label={label} value={value(key)} onChange={next => update(key, next)} /></PropertyRow>;
  const allowed = id => paragraph || !['paragraph', 'tabs', 'borders', 'numbering'].includes(id);
  const selectedList = draft.numbering?.remove ? undefined : draft.numbering?.create ? { id: '__new__', name: 'Nova lista', editable: true, levels: draft.numbering.levels, bindings: [] } : numbering?.lists.find(list => list.id === (draft.numbering?.id || numbering.current?.id));
  const selectedLevel = draft.numbering?.level ?? numbering?.current?.level ?? 0;
  const listValue = visibleListLevels(selectedList, null, draft.numbering);
  const dirty = Object.keys(draft).length > 0 || tabPending;

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => {
    let mounted = true;
    Asc.plugin.executeMethod('GetFontList', null, fonts => {
      if (mounted && Array.isArray(fonts)) setFontNames([...new Set(fonts.map(font => font.m_wsFontName).filter(name => typeof name === 'string' && name))]);
    });
    return () => { mounted = false; };
  }, []);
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
    try { setNumbering(readStyleData(window.parent, window.readNumbering, { styleName: snapshot.name })); }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const changeStyle = async name => {
    if (dirty) { setMessage('Aplique ou descarte as alterações antes de trocar de estilo.'); return; }
    setBusy(true);
    try {
      const next = await load(name);
      setSnapshot(next); setDraft({}); setNumbering(null); setMessage(''); setTabIndex(-1); setTabPending(false); setBorder(borderValue(next, 'bottom'));
      setActive('font');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const apply = async finish => {
    if (busy) return;
    if (!dirty) { if (finish) close(); return; }
    if (renameError) { setMessage(renameError); setActive('general'); return; }
    setBusy(true);
    try {
      const changes = { ...draft };
      if (tabPending) changes.tabs = mergeTab(tabsValue, tabDraft, tabIndex);
      const scope = { styleName: snapshot.name, styleDefinition: snapshot.definition, styleChanges: changes };
      readStyleData(window.parent, window.writeStyle, scope);
      const applied = await request(window.writeStyle, scope, true);
      if (finish) { close(); return; }
      setSnapshot(await load(applied.name || snapshot.name)); setDraft({}); setTabPending(false); setTabIndex(-1);
      if (numbering) setNumbering(readStyleData(window.parent, window.readNumbering, { styleName: applied.name || snapshot.name }));
      setMessage('Estilo aplicado');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const selectList = (id, level) => {
    if (id === '__none__') { update('numbering', { remove: true }); return; }
    if (id === '__new__') { update('numbering', { ...draft.numbering, level: level ?? selectedLevel }); return; }
    const list = numbering.lists.find(item => item.id === id);
    update('numbering', { id, level: level ?? availableListLevel(list, snapshot.name), baseline: list.definition, levels: draft.numbering?.id === id ? draft.numbering.levels : [] });
  };
  const changeList = levels => update('numbering', draft.numbering?.create ? { ...draft.numbering, levels } : { id: selectedList.id, level: selectedLevel, baseline: selectedList.definition, levels });
  const createList = () => update('numbering', { id: '__new__', create: newListKind === 'bullet' ? 'bullet' : 'numbered', level: 0, levels: defaultListLevels(newListKind) });
  const tabsValue = value('tabs') || [];
  const tabsEditable = tabsValue.every(tab => ['left', 'center', 'right'].includes(tab.val) && (!tab.leader || tab.leader === 'none'));
  const bordersEditable = Object.entries(snapshot.values.borders || {}).every(([side, entry]) => ['top', 'bottom', 'left', 'right', 'between'].includes(side) && ['single', 'none'].includes(entry.value) && Object.keys(entry).every(key => ['value', 'color', 'sz', 'space'].includes(key)) && (!entry.color || entry.color.auto === false && [entry.color.r, entry.color.g, entry.color.b].every(Number.isFinite)));
  const addTab = () => {
    update('tabs', mergeTab(tabsValue, tabDraft, tabIndex));
    setTabIndex(-1);
    setTabPending(false);
  };
  const removeTab = () => {
    const next = removeTabDraft(tabsValue, tabIndex);
    update('tabs', next.tabs);
    setTabIndex(next.tabIndex); setTabDraft(next.tabDraft); setTabPending(next.tabPending);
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
    backgroundColor: value('fill') || 'transparent', textDecorationStyle: value('doubleStrike') ? 'double' : 'solid', position: 'relative', top: `${-(display('position') || 0)}pt`,
    textDecorationLine: [value('underline') && 'underline', (value('strike') || value('doubleStrike')) && 'line-through'].filter(Boolean).join(' ') || 'none'
  };
  return <section ref={dialog} className="document-dialog sd-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-busy={busy}>
    <header className="document-dialog-header sd-dialog-header"><h2 id="dialog-title">Modificar estilo</h2><div className="document-dialog-header-actions">
      <AppSelect label="Selecionar estilo" className="sd-style-switch" disabled={busy || dirty} value={snapshot.name} options={snapshot.catalog.map(item => ({ value: item.name, label: item.name }))} onValueChange={changeStyle} />
    </div></header>
    <div className="sd-identity"><span>Tipo <strong>{snapshot.linked ? 'Vinculado' : paragraph ? 'Parágrafo' : 'Caractere'}</strong></span></div>
    <div className="document-dialog-tabs sd-tabs" role="tablist" aria-label="Formatação do estilo" onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); const enabled = tabs.filter(([id]) => allowed(id)); const index = enabled.findIndex(([id]) => id === active);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length;
      activate(enabled[next][0]); dialog.current.querySelector('#tab-' + enabled[next][0]).focus();
    }}>{tabs.filter(([id]) => allowed(id)).map(([id, label]) => <button key={id} id={'tab-' + id} type="button" role="tab" aria-selected={active === id} tabIndex={active === id ? 0 : -1} aria-controls={'panel-' + id} onClick={() => activate(id)}>{label}</button>)}</div>
    <div className={'sd-body' + (active === 'numbering' ? ' sd-numbering-body' : '')}>{active === 'numbering' ? (numbering ? <ListEditor disabled={busy} creation={<>
          <PropertyRow label="Nova lista"><AppSelect label="Tipo da nova lista" className="sd-wide" value={newListKind} options={options([['numbered','Numeração simples'],['hierarchy','Hierarquia'],['bullet','Marcadores']])} onValueChange={setNewListKind} /></PropertyRow>
          <Button onClick={createList}>Criar lista</Button>
        </>} header={<Island title="Lista vinculada" className="sd-list-binding">
          <PropertyRow label="Lista"><AppSelect label="Lista vinculada" className="sd-wide" value={selectedList?.id || '__none__'} options={[{ value: '__none__', label: 'Sem vínculo próprio' }, ...(draft.numbering?.create ? [{ value: '__new__', label: 'Nova lista' }] : []), ...numbering.lists.map(list => ({ value: list.id, label: list.name, disabled: availableListLevel(list, snapshot.name) < 0 }))]} onValueChange={id => selectList(id)} /></PropertyRow>
          {selectedList && <PropertyRow label="Nível do estilo"><AppSelect label="Nível da lista" className="sd-wide" value={selectedLevel} options={Array.from({length:9},(_,index)=>({value:index,label:'Nível '+(index+1),disabled:selectedList.bindings?.some(binding=>binding.level===index && binding.name!==snapshot.name)}))} onValueChange={level=>selectList(selectedList.id,level)} /></PropertyRow>}
        </Island>} name={selectedList?.name} levels={selectedList?.editable ? listValue : null} initialLevel={selectedLevel} family={headingFont} fonts={fontNames} bindings={selectedList?.bindings} counter={previewCounter} onChange={changeList} /> : <section className="sd-panel"><p className="sd-info">Carregando listas…</p></section>) : <><section className="sd-panel" role="tabpanel" id={'panel-' + active} aria-labelledby={'tab-' + active}>
      <fieldset className="sd-fieldset" disabled={busy}>
        {active === 'general' && <GeneralPanel snapshot={snapshot} draft={draft} error={renameError} onChange={updateMany} />}
        {active === 'font' && <FontPanel values={{ ...snapshot.values, ...draft }} fonts={fontNames} highlights={highlights} onChange={updateMany} />}
        {active === 'paragraph' && <div className="sd-columns"><Island title="Alinhamento e recuos"><PropertyRow label="Alinhamento"><IconChoiceGroup label="Alinhamento" className="sd-alignment" value={value('alignment')} options={alignments.map(([key, label, icon]) => ({ value: key, label, icon }))} onValueChange={next => update('alignment', next)} /></PropertyRow>{number('left', 'À esquerda', -100)}{number('right', 'À direita', -100)}{number('firstLine', 'Primeira linha', -100)}{snapshot.noIndentAfterSupported && toggle('noIndentAfter', 'Próximo parágrafo sem recuo na primeira linha')}</Island>
          <Island title="Espaçamento">{number('before', 'Antes')}{number('after', 'Depois')}<PropertyRow label="Entre linhas"><AppSelect label="Entre linhas" className="sd-wide" value={value('lineRule')} options={options([['auto', 'Múltiplos'], ['exact', 'Exatamente'], ['atLeast', 'Pelo menos']])} onValueChange={next => { update('lineRule', next); update('lineValue', next === 'auto' ? 240 : Math.round(fontSize * 20)); }} /></PropertyRow><NumberField label="Em" min={.05} max={value('lineRule') === 'auto' ? 132 : 1584} step={value('lineRule') === 'auto' ? .05 : .5} unit={value('lineRule') === 'auto' ? 'li' : 'pt'} value={value('lineValue') ? value('lineValue') / (value('lineRule') === 'auto' ? 240 : 20) : undefined} onValueChange={next => { update('lineRule', value('lineRule') || 'auto'); update('lineValue', Math.round(next * ((value('lineRule') || 'auto') === 'auto' ? 240 : 20))); }} />{toggle('contextual', 'Não espaçar mesmo estilo')}</Island>
          <Island title="Quebras e fluxo">{toggle('keepNext', 'Manter com o próximo')}{toggle('keepLines', 'Manter linhas juntas')}{toggle('widows', 'Controlar viúvas e órfãs')}{toggle('breakBefore', 'Quebra de página antes')}</Island><Island title="Estrutura">{choose('outline', 'Nível', Array.from({ length: 9 }, (_, index) => ({ value: index + 1, label: 'Nível ' + (index + 1) })))}</Island></div>}
        {active === 'tabs' && <div className="sd-columns"><Island title="Posições do estilo"><div className="sd-table" role="listbox" aria-label="Tabulações">{tabsValue.length ? tabsValue.map((tab, index) => <button className="sd-table-row" type="button" role="option" aria-selected={tabIndex === index} key={tab.pos} onClick={() => { setTabIndex(index); setTabDraft({ pos: tab.pos / 20, val: tab.val }); setTabPending(false); }}><span>{points(tab.pos / 20)} pt</span><span>{({ left: 'Esquerda', center: 'Centro', right: 'Direita', decimal: 'Decimal', bar: 'Barra' })[tab.val] || tab.val}</span></button>) : <p className="sd-empty">Nenhuma tabulação</p>}</div>{tabsEditable && <div className="sd-row-actions"><Button disabled={tabIndex < 0} onClick={removeTab}>Remover</Button></div>}</Island><Island title={tabIndex < 0 ? 'Nova tabulação' : 'Editar tabulação'}>{tabsEditable ? <><NumberField label="Posição" value={tabDraft.pos} min={0} max={1584} step={.5} onValueChange={next => { setTabDraft(current => ({ ...current, pos: next })); setTabPending(true); }} /><PropertyRow label="Alinhamento"><AppSelect label="Alinhamento da tabulação" className="sd-wide" value={tabDraft.val} options={options([['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']])} onValueChange={next => { setTabDraft(current => ({ ...current, val: next })); setTabPending(true); }} /></PropertyRow><div className="sd-row-actions"><Button onClick={addTab}>{tabIndex < 0 ? 'Adicionar' : 'Atualizar'}</Button></div></> : <p className="sd-info">Tabulações especiais preservadas.</p>}</Island></div>}
        {active === 'borders' && <div className="sd-columns"><Island title="Borda">{bordersEditable ? <><PropertyRow label="Lado"><AppSelect label="Lado da borda" className="sd-wide" value={border.side} options={options([['top', 'Superior'], ['bottom', 'Inferior'], ['left', 'Esquerda'], ['right', 'Direita'], ['between', 'Entre parágrafos']])} onValueChange={next => setBorder(borderValue(snapshot, next, draft.borders))} /></PropertyRow><PropertyRow label="Traço"><AppSelect label="Traço" className="sd-wide" value={border.type} options={options([['single', 'Contínuo'], ['none', 'Nenhum']])} onValueChange={next => changeBorder('type', next)} /></PropertyRow><NumberField label="Espessura" value={border.size} min={.25} max={6} step={.25} onValueChange={next => changeBorder('size', next)} /><NumberField label="Distância" value={border.space} min={0} max={31} onValueChange={next => changeBorder('space', next)} /><PropertyRow label="Cor da borda"><ColorPicker label="Cor da borda" value={border.color} onChange={next => changeBorder('color', next)} /></PropertyRow></> : <p className="sd-info">Bordas especiais preservadas.</p>}</Island><Island title="Fundo">{color('fill', 'Cor do parágrafo')}</Island></div>}

        {active === 'language' && <div className="sd-columns"><Island title="Idioma">{choose('language', 'Texto latino', languages)}</Island></div>}
      </fieldset>
    </section><aside className="sd-preview" aria-label="Prévia"><div className="sd-preview-head"><h3>Prévia</h3><span>100%</span></div><div className="sd-paper"><p className="sd-neighbor">O texto também organiza o pensamento.</p><p className="sd-sample" style={previewStyle}>Uma boa formatação dá ritmo à leitura. O espaço entre os parágrafos organiza as ideias e mantém o texto confortável.</p><p className="sd-neighbor">O próximo parágrafo continua a leitura.</p></div><dl className="sd-summary"><dt>{snapshot.name}</dt><dd>{headingFont} · {points(fontSize)} pt</dd><dd>Prévia aproximada</dd></dl></aside></>}</div>
    <footer className="document-dialog-actions sd-actions"><span className="sd-status" role="status">{busy ? 'Aguarde…' : message || renameError || (dirty ? 'Alterações pendentes' : '')}</span><Button disabled={busy} onClick={close}>Cancelar</Button><Button disabled={busy || !dirty || Boolean(renameError)} onClick={() => apply(false)}>Aplicar</Button><Button variant="primary" disabled={busy || Boolean(renameError)} onClick={() => apply(true)}>OK</Button></footer>
  </section>;
}

const root = createRoot(document.getElementById('root'));
Asc.plugin.init = async () => {
  try { root.render(<App initial={await load(new URLSearchParams(location.search).get('styleName') || Asc.plugin.info.options?.styleName || '')} />); }
  catch (error) { root.render(<section className="sd-start-error"><p role="alert">{error.message}</p><Button onClick={close}>Fechar</Button></section>); }
};
Asc.plugin.button = close;

// Design apenas. Não executado: a cota MCP Starter bloqueou a gravação.
// Executar via use_figma no arquivo qVq7OzPrIS97ITDx0TVAfg.
// Após executar: conferir camadas, unidades, sobreposições e capturas antes de entregar.
// Não contém integração com o aplicativo nem ações documentais.
const manifest = {"semantic": {"Claro": {"ui-panel": "VariableID:3:5", "ui-control": "VariableID:3:7", "ui-canvas": "VariableID:3:9", "ui-toolbar": "VariableID:3:11", "ui-inspector": "VariableID:3:12", "ui-floating": "VariableID:3:13", "ui-control-hover": "VariableID:3:15", "ui-text": "VariableID:3:17", "ui-text-muted": "VariableID:3:19", "ui-text-faint": "VariableID:3:21", "ui-border": "VariableID:3:23", "ui-border-strong": "VariableID:3:25", "ui-accent": "VariableID:3:27", "ui-accent-strong": "VariableID:3:28", "ui-accent-hover": "VariableID:3:30", "ui-accent-soft": "VariableID:3:32", "ui-on-accent": "VariableID:3:33", "ui-danger": "VariableID:3:35", "focus-ring-color": "VariableID:3:36", "ui-switch-off": "VariableID:7:51", "ui-switch-thumb": "VariableID:7:52"}, "Escuro": {"ui-panel": "VariableID:3:39", "ui-control": "VariableID:3:40", "ui-canvas": "VariableID:3:41", "ui-toolbar": "VariableID:3:43", "ui-inspector": "VariableID:3:44", "ui-floating": "VariableID:3:45", "ui-control-hover": "VariableID:3:47", "ui-text": "VariableID:3:49", "ui-text-muted": "VariableID:3:51", "ui-text-faint": "VariableID:3:53", "ui-border": "VariableID:3:55", "ui-border-strong": "VariableID:3:56", "ui-accent": "VariableID:3:57", "ui-accent-strong": "VariableID:3:58", "ui-accent-hover": "VariableID:3:59", "ui-accent-soft": "VariableID:3:61", "ui-on-accent": "VariableID:3:62", "ui-danger": "VariableID:3:64", "focus-ring-color": "VariableID:3:66", "ui-switch-off": "VariableID:7:54", "ui-switch-thumb": "VariableID:7:55"}}, "textStyles": {"Micro": "S:eb0f29014094b1acdd9e3940016d83a5f25866a4,", "Legenda": "S:874f849178d5dfb77b8f9a1cd8d6349f98a5b4de,", "Campo": "S:b35b2f61de87de349cbf675fbcc0422ff0828501,", "Controle": "S:8fe58bf2da85c7310c378e3776b0dba19dfdd6aa,", "Corpo": "S:3a9d750cc2407c295a787918c770cb8df2773327,", "Título": "S:5aae8c9db6aab1b3afe0a7a251c6bf54ec6e6daa,"}};
const page = await figma.getNodeByIdAsync('3:112');
if (!page || page.type !== 'PAGE') throw Error('Página existente de exemplos não encontrada.');
const boardName = 'Parágrafo · proposta 2026-10-23';
if (page.children.some(n => n.name === boardName)) throw Error('Já existe uma composição com este nome; inspecionar antes de atualizar.');
const wanted = {
  numeric: ['5:129', '5:130'], select: ['5:218', '5:219'],
  off: ['7:56', '7:57'], on: ['7:60', '7:61'],
  tab: ['7:75', '7:76'], activeTab: ['7:73', '7:74'],
  primary: ['5:63', '5:64'], secondary: ['5:71', '5:72'],
  left: ['5:10', '5:11'], center: ['5:12', '5:13'],
  right: ['5:14', '5:15'], justify: ['5:16', '5:17']
};
const masters = {};
for (const [kind, ids] of Object.entries(wanted)) {
  masters[kind] = await Promise.all(ids.map(id => figma.getNodeByIdAsync(id)));
  if (masters[kind].some(n => !n || n.type !== 'COMPONENT')) throw Error(`Componente ausente: ${kind}`);
}
const variables = Object.fromEntries((await figma.variables.getLocalVariablesAsync()).map(v => [v.id, v]));
for (const vars of Object.values(manifest.semantic)) for (const id of Object.values(vars)) {
  if (!variables[id]) throw Error(`Variável ausente: ${id}`);
}
const fonts = new Map();
for (const master of Object.values(masters).flat()) for (const n of master.findAllWithCriteria({ types: ['TEXT'] })) {
  for (const seg of n.getStyledTextSegments(['fontName'])) fonts.set(JSON.stringify(seg.fontName), seg.fontName);
}
for (const weight of ['Regular', 'Medium', 'Semi Bold']) fonts.set(weight, { family: 'Inter', style: weight });
await Promise.all([...fonts.values()].map(font => figma.loadFontAsync(font)));
// Todas as dependências conhecidas são conferidas antes da primeira criação.
await figma.setCurrentPageAsync(page);
const created = [];
function mark(n) { created.push(n.id); return n; }
function paint(theme, key) {
  return figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }, 'color', variables[manifest.semantic[theme][key]]);
}
function fill(n, theme, key) { n.fills = [paint(theme, key)]; }
function frame(parent, name, x, y, w, h, theme, bg = 'ui-panel', border = false) {
  const n = mark(figma.createFrame()); n.name = name; parent.appendChild(n); n.x = x; n.y = y; n.resize(w, h); n.clipsContent = false;
  fill(n, theme, bg);
  if (border) { n.strokes = [paint(theme, 'ui-border')]; n.strokeAlign = 'INSIDE'; n.strokeWeight = 1; }
  n.cornerRadius = 8; return n;
}
async function text(parent, value, x, y, width, theme, style = 'Corpo', muted = false) {
  const n = mark(figma.createText()); parent.appendChild(n); n.name = value; n.fontName = { family: 'Inter', style: 'Regular' };
  n.characters = value; await n.setTextStyleIdAsync(manifest.textStyles[style]); fill(n, theme, muted ? 'ui-text-muted' : 'ui-text');
  n.textAutoResize = 'HEIGHT'; n.resize(width, n.height); n.x = x; n.y = y; return n;
}
function inst(parent, kind, theme, x, y, label, width) {
  const t = theme === 'Claro' ? 0 : 1; const n = mark(masters[kind][t].createInstance()); parent.appendChild(n); n.x = x; n.y = y;
  if (label !== undefined) {
    const key = Object.keys(n.componentProperties).find(k => k.startsWith('Rótulo#'));
    if (!key) throw Error(`Rótulo não exposto em ${kind}; inspecionar o componente.`);
    n.setProperties({ [key]: label });
  }
  if (width !== undefined) n.resize(width, 32); return n;
}
function numeric(parent, theme, x, y, value, unit = 'pt') {
  const n = inst(parent, 'numeric', theme, x, y, value);
  if (unit !== 'pt') {
    const u = n.findOne(c => c.type === 'TEXT' && c.characters === 'pt');
    if (!u) throw Error('Camada de unidade deve ser conferida no componente numérico.');
    u.characters = unit;
  }
  return n;
}
async function card(parent, theme, x, y, h, title) {
  const n = frame(parent, title, x, y, 328, h, theme, 'ui-panel', true);
  await text(n, title, 12, 10, 304, theme, 'Controle'); return n;
}
async function toggle(parent, theme, y, label, on = false) {
  await text(parent, label, 12, y + 5, 256, theme, 'Corpo'); inst(parent, on ? 'on' : 'off', theme, 284, y + 7);
}
const board = frame(page, boardName, 0, 1300, 2160, 1000, 'Claro', 'ui-canvas');
await text(board, 'Parágrafo / proposta de composição', 24, 20, 1200, 'Claro', 'Título');
await text(board, 'Design para revisão. Automático é proposta; herança, RTL e supressão de números dependem dos contratos anotados.', 24, 52, 2000, 'Claro');
for (const [idx, theme] of ['Claro', 'Escuro'].entries()) {
  const win = frame(board, `Menu de parágrafo / ${theme}`, 24 + idx * 1064, 96, 1040, 704, theme, 'ui-panel', true);
  await text(win, 'Editar estilo', 24, 18, 600, theme, 'Título');
  await text(win, 'Corpo de texto', 24, 56, 140, theme, 'Controle');
  await text(win, 'Estilo de parágrafo · Base: Normal', 164, 56, 600, theme, 'Corpo', true);
  const tabs = [['Geral', 24, 54], ['Fonte', 84, 54], ['Parágrafo', 146, 90], ['Tabulações', 242, 95], ['Bordas e fundo', 343, 123], ['Numeração', 472, 96], ['Idioma', 574, 70]];
  for (const [label, x, width] of tabs) inst(win, label === 'Parágrafo' ? 'activeTab' : 'tab', theme, x, 88, label, width);
  const align = await card(win, theme, 24, 144, 220, 'Alinhamento e recuos');
  await text(align, 'Alinhamento', 12, 46, 140, theme);
  for (const [i, kind] of ['left', 'center', 'right', 'justify'].entries()) {
    const cell = frame(align, `Alinhamento / ${kind}`, 160 + i * 36, 38, 32, 32, theme, i === 3 ? 'ui-accent-soft' : 'ui-control', true);
    inst(cell, kind, theme, 8, 8);
  }
  for (const [y, label, value] of [[76, 'À esquerda', '0'], [116, 'À direita', '0'], [156, 'Primeira linha', '18']]) {
    await text(align, label, 12, y + 8, 200, theme); numeric(align, theme, 220, y, value);
  }
  await text(align, 'Valor negativo cria recuo suspenso.', 12, 196, 304, theme, 'Campo', true);
  const spacing = await card(win, theme, 24, 380, 236, 'Espaçamento');
  for (const [y, label, value] of [[38, 'Antes', '0'], [78, 'Depois', '6']]) {
    await text(spacing, label, 12, y + 8, 60, theme); inst(spacing, 'select', theme, 80, y, 'Manual', 120); numeric(spacing, theme, 220, y, value);
  }
  inst(spacing, 'select', theme, 12, 122, 'Múltiplos', 188); numeric(spacing, theme, 220, 122, '1,15', '×');
  await toggle(spacing, theme, 164, 'Não espaçar parágrafos\ndo mesmo estilo');
  const flow = await card(win, theme, 368, 144, 210, 'Quebras e fluxo');
  for (const [y, label, on] of [[38, 'Manter com o próximo', false], [78, 'Manter linhas juntas', false], [118, 'Controlar viúvas e órfãs', true], [158, 'Quebra de página antes', false]]) await toggle(flow, theme, y, label, on);
  const structure = await card(win, theme, 368, 370, 92, 'Estrutura');
  await text(structure, 'Nível estrutural', 12, 52, 148, theme); inst(structure, 'select', theme, 172, 44, 'Corpo do texto', 144);
  const next = await card(win, theme, 368, 478, 138, 'Parágrafo seguinte');
  await toggle(next, theme, 38, 'Próximo parágrafo sem recuo\nna primeira linha', true);
  await text(next, 'Regra do editor: vale após este estilo.\nPreserva o recuo original do seguinte.', 12, 88, 304, theme, 'Campo', true);
  const preview = frame(win, 'Prévia ilustrativa / substituir pela prévia do motor na aplicação', 720, 120, 320, 520, theme);
  await text(preview, 'Prévia', 24, 28, 272, theme, 'Controle');
  await text(preview, 'Corpo de texto e parágrafo seguinte', 24, 52, 272, theme, 'Campo', true);
  const paper = frame(preview, 'Amostra ilustrativa', 24, 82, 272, 260, 'Claro', 'ui-panel', true);
  await text(paper, 'Texto de exemplo', 18, 18, 236, 'Claro', 'Título');
  await text(paper, '     Um estilo reúne as escolhas de formatação do parágrafo e mantém a leitura consistente ao longo do documento.\n\nO parágrafo seguinte começa sem recuo quando a regra está ligada.', 18, 52, 236, 'Claro');
  await text(preview, 'Exemplo ilustrativo.\nA prévia final usa o motor do editor.', 24, 356, 272, theme, 'Campo', true);
  await text(preview, 'Resumo das alterações', 24, 414, 272, theme, 'Controle');
  await text(preview, 'Primeira linha: 18 pt\nDepois: 6 pt · Entrelinha: 1,15 ×', 24, 444, 272, theme, 'Corpo', true);
  await text(win, 'Alterações aguardam aplicação', 24, 663, 600, theme, 'Corpo', true);
  inst(win, 'secondary', theme, 664, 656, 'Cancelar', 112); inst(win, 'secondary', theme, 784, 656, 'Aplicar', 112); inst(win, 'primary', theme, 904, 656, 'OK', 112);
}
await text(board, 'Pendências funcionais', 24, 832, 800, 'Claro', 'Título');
await text(board, 'Automático: integrar leitura do flag e escrita explícita true/false. Herança: completar origem/reset de parágrafo; zero e false são próprios. Corpo explícito não equivale a remover OutlineLvl. RTL, números de linha e distribuído permanecem investigativos.', 24, 864, 2070, 'Claro');
await text(board, 'Continuação de QA: conferir instâncias e tokens, dois temas, texto longo, 760 × 640, estado Automático e origens em frames separados. Critérios completos em docs/design-system/paragrafo/README.md.', 24, 930, 2070, 'Claro', 'Campo', true);
figma.currentPage.selection = [board];
figma.viewport.scrollAndZoomIntoView([board]);
const instanceCount = board.findAllWithCriteria({ types: ['INSTANCE'] }).length;
return { frameId: board.id, pageId: page.id, createdNodeIds: created, instanceCount, status: 'Composição criada; inspeção estrutural e visual ainda obrigatória.' };

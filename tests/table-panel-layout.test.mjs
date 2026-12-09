import './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { runInNewContext } from './style-i18n-fixture.mjs';
import { readFile } from 'node:fs/promises';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
describe('table-panel-layout', { skip }, async () => {
const requireUI = createRequire(new URL('../extensions/style-editor/ui/package.json', import.meta.url));
const React = requireUI('react');
const { renderToStaticMarkup } = requireUI('react-dom/server');
const compiled = await requireUI('esbuild').build({
  stdin: { contents: "export {TablePanel} from './TablePanel.jsx'", loader: 'jsx', resolveDir: new URL('../extensions/style-editor/ui/src/', import.meta.url).pathname },
  bundle: true, write: false, platform: 'node', packages: 'external', format: 'cjs', jsx: 'automatic',
  define: { 'import.meta.env.DEV': 'false', 'import.meta.hot': 'false' },
});
function load(shallow = false) {
  const module = { exports: {} };
  runInNewContext(compiled.outputFiles[0].text, { module, exports: module.exports,
    require: name => shallow && name === 'react' ? { ...React, useState: value => [value, () => {}], useId: () => 'margin-mode' } : requireUI(name),
    document: { getElementById: () => null, documentElement: { lang: 'pt-BR' } }, console });
  return module.exports.TablePanel;
}
const TablePanel = load(), shallowPanel = load(true);
const region = { values: { fontFamily: 'Arial', fontSize: 11, tableWidth: { type: 1, value: 80 }, cellMargins: { Top: { value: 2 } } }, own: {}, inherited: {} };
const state = { regions: Object.fromEntries(['wholeTable', 'firstRow'].map(area => [area, region])) };
const props = page => ({ state, page, area: 'firstRow', onChange() {} });
const render = page => renderToStaticMarkup(React.createElement(TablePanel, props(page)));
function walk(node, visit) {
  if (Array.isArray(node)) { node.forEach(child => walk(child, visit)); return; }
  if (!React.isValidElement(node)) return;
  visit(node);
  walk(node.props.children, visit);
}
test('table controls sharing one native property have unique reconciliation identities', () => {
  const islands = new Set();
  for (const page of ['table', 'table-text', 'table-cells', 'table-borders', 'table-rows']) {
    walk(shallowPanel(props(page)), node => {
      if (node.type.name === 'Island' || node.type === 'details') {
        assert.ok(node.key, page + ': island needs a stable identity');
        assert.ok(!islands.has(node.key), page + ': island reused across pages');
        islands.add(node.key);
      }
      if (!Array.isArray(node.props.children)) return;
      const keys = node.props.children.flat(Infinity).filter(React.isValidElement).map(child => child.key).filter(key => key !== null);
      assert.equal(new Set(keys).size, keys.length, page + ': duplicate sibling keys ' + keys.join(', '));
    });
  }
});
test('table number rows render a single visible label and width stays in one property row', () => {
  for (const [page, label] of [['table', 'Recuo à esquerda'], ['table-text', 'Tamanho'], ['table-rows', 'Altura']]) {
    const labels = [...render(page).matchAll(/class="property-row-label"[^>]*>([^<]*)<\/span>/g)].map(match => match[1]);
    assert.equal(labels.filter(value => value === label).length, 1, label);
  }
  let width;
  walk(shallowPanel(props('table')), node => { if (node.props.label === 'Largura preferencial' && node.type.name === 'PropertyRow') width = node; });
  const controls = [];
  walk(width, node => { if (['AppSelect', 'NumericStepper'].includes(node.type.name)) controls.push(node.type.name); });
  assert.deepEqual(controls, ['AppSelect', 'NumericStepper']);
});
test('text format and capitals retain their rows and lower islands without origin menus', () => {
  const html = render('table-text');
  assert.match(html, /class="property-row-label"[^>]*>Formato<\/span>/);
  assert.doesNotMatch(html, /aria-label="Opções de /);
  assert.doesNotMatch(html, /aria-label="Opções de (negrito|itálico|sublinhado|versaletes)"/);
  assert.match(html, /<h3>Parágrafo<\/h3>/);
  assert.match(html, /<summary><svg[^>]+class="[^"]*sd-table-chevron[^"]*"[^>]*>.*?<\/svg>Fluxo do texto<\/summary>/);
  assert.doesNotMatch(html, /aria-label="Herança de /);
});
test('all table pages omit origin and restore controls, including own formatting indicators', () => {
  const declared = { ...region, own: { bold: true, cellMargins: { Top: { value: 2 } } } };
  const input = { regions: { wholeTable: declared, firstRow: declared } };
  for (const page of ['table', 'table-text', 'table-cells', 'table-borders', 'table-rows']) {
    for (const area of ['wholeTable', 'firstRow']) {
      const html = renderToStaticMarkup(React.createElement(TablePanel, { ...props(page), state: input, area }));
      assert.doesNotMatch(html, /Opções de |Herança de |Restaurar|Herdar|sd-property-options|sd-inheritance-mark|sd-table-reset|sd-table-disclosure-reset|formatação própria|•/, page + ': ' + area);
      walk(shallowPanel({ ...props(page), state: input, area }), node => {
        assert.notEqual(node.type.name, 'PropertyOptions');
        if (node.type.name === 'Island') assert.equal(node.props.actions, undefined);
      });
    }
  }
});
test('format and capitals keep the same native edit patches without inheritance actions', () => {
  const changes = [];
  const tree = shallowPanel({ ...props('table-text'), onChange: patch => changes.push(JSON.parse(JSON.stringify(patch))) });
  walk(tree, node => {
    if (node.type.name === 'IconButton' && node.props.label === 'Negrito') node.props.onClick();
    if (node.type.name === 'AppSelect' && node.props.label === 'Maiúsculas da área') node.props.onValueChange('caps');
  });
  assert.deepEqual(changes, [
    { tableChanges: { firstRow: { bold: true } } },
    { tableChanges: { firstRow: { caps: true, smallCaps: false } } },
  ]);
});
test('switching pages replaces the actual scroll container, starting each page at the top', async () => {
  const app = await readFile(new URL('../extensions/style-editor/ui/src/App.jsx', import.meta.url), 'utf8');
  assert.match(app, /<section key=\{active\} className="sd-panel" role="tabpanel"/);
});
test('table spacing uses a checkbox and a visible zero while disabled', () => {
  const html = render('table');
  assert.match(html, /type="checkbox"[^>]*aria-label="Sem espaço"[^>]*checked/);
  let measure;
  walk(shallowPanel(props('table')), node => { if (node.type.name === 'NumericStepper' && node.props.label === 'Espaço entre células') measure = node.props; });
  assert.equal(measure.value, 0);
  assert.equal(measure.disabled, true);
});
test('line spacing shares its property row with its measure', () => {
  const rows = [];
  walk(shallowPanel(props('table-text')), node => { if (node.type.name === 'PropertyRow' && ['Entrelinha', 'Valor da entrelinha'].includes(node.props.label)) rows.push(node); });
  assert.equal(rows.length, 1);
  const controls = [];
  walk(rows[0], node => { if (['AppSelect', 'NumericStepper'].includes(node.type.name)) controls.push(node.type.name); });
  assert.deepEqual(controls, ['AppSelect', 'NumericStepper']);
});
test('cell margins retain exclusive modes and the margin grid without origin controls', () => {
  const html = render('table-cells');
  assert.equal((html.match(/type="radio"/g) || []).length, 2);
  assert.doesNotMatch(html, /aria-label="Opções de margens internas"/);
  for (const label of ['superior', 'inferior', 'esquerda', 'direita']) assert.doesNotMatch(html, new RegExp('aria-label="Opções de ' + label + '"'));
  const noMargins = { regions: { ...state.regions, firstRow: { ...region, values: {} } } };
  const disabled = [];
  walk(shallowPanel({ ...props('table-cells'), state: noMargins }), node => { if (node.type.name === 'NumericStepper' && node.props.label.startsWith('Margem ')) disabled.push(node.props.disabled); });
  assert.deepEqual(disabled, [true, true, true, true]);
});
test('fills use the picker no-fill option and keep the DOCX hazard on that option', () => {
  let picker;
  const input = { regions: { ...state.regions, firstRow: { ...region, inherited: { background: { none: false } } } } };
  walk(shallowPanel({ ...props('table-cells'), state: input }), node => { if (node.type.name === 'NativeColorPicker' && node.props.label === 'Cor de fundo') picker = node.props; });
  assert.equal(typeof picker.onNone, 'function');
  assert.equal(picker.noneDisabled, true);
  assert.match(picker.noneTooltip, /DOCX/);
  assert.doesNotMatch(render('table-cells'), />Sem fundo<\/button>/);
});
test('every table area has a working map target, including columns and corners', () => {
  const chosen = [];
  const propsWithAreas = { ...props('table-cells'), onAreaChange: area => chosen.push(area) };
  let bar;
  walk(shallowPanel(propsWithAreas), node => { if (node.type.name === 'AreaBar') bar = node; });
  walk(bar.type(bar.props), node => { if (node.type === 'button') { assert.ok(node.props.title); assert.equal(typeof node.props['aria-pressed'], 'boolean'); node.props.onClick(); } });
  assert.equal(chosen.length, 30);
  assert.equal(new Set(chosen).size, 13);
  for (const area of ['firstColumn', 'lastColumn', 'bandedColumn', 'bandedColumnEven', 'topLeftCell', 'bottomRightCell']) assert.ok(chosen.includes(area), area);
});

test('table areas use the shared select with accented labels and the same change path',()=>{
 const chosen=[];let bar;
 walk(shallowPanel({...props('table-cells'),onAreaChange:area=>chosen.push(area)}),node=>{if(node.type.name==='AreaBar')bar=node;});
 const controls=[];walk(bar.type(bar.props),node=>{if(node.type.name==='AppSelect')controls.push(node);});
 assert.equal(controls.length,1);assert.equal(controls[0].props.label,'Área em edição');
 assert.equal(controls[0].props.options[1].label,'Linha de cabeçalho');
 assert.equal(controls[0].props.options[3].label,'Faixas de linhas ímpares');
 assert.equal(controls[0].props.options[7].label,'Faixas de colunas ímpares');
 controls[0].props.onValueChange('lastColumn');assert.deepEqual(chosen,['lastColumn']);
 const html=render('table-cells');assert.doesNotMatch(html,/<select/);
 assert.match(html,/class="property-row-label">Área<\/span>/);
 assert.match(html,/role="combobox"[^>]*aria-label="Área em edição"|aria-label="Área em edição"[^>]*role="combobox"/);
});


test('table selects preserve native option ids and save patches', () => {
  const cases = [
    ['table', 'Alinhamento', [[1,'Esquerda'],[2,'Centro'],[0,'Direita']], value => ({tableAlignment:value})],
    ['table-text', 'Alinhamento', [[1,'Esquerda'],[2,'Centro'],[0,'Direita'],[3,'Justificado']], value => ({paraAlignment:value})],
    ['table-cells', 'Vertical', [[0,'Superior'],[1,'Centro'],[2,'Inferior']], value => ({vAlign:value})],
    ['table-borders', 'Traço', [['none','Nenhum'],['single','Simples']], type => ({'border.Bottom':{type}})],
    ['table-rows', 'Regra', [['auto','Automática'],['atLeast','Mínima'],['exact','Exata']], rule => ({rowHeight:{rule,value:18}})],
  ];
  for (const [page,label,options,patch] of cases) {
    const changes = []; let control;
    walk(shallowPanel({...props(page),onChange:change=>changes.push(JSON.parse(JSON.stringify(change)))}), node => {
      if (node.type.name === 'AppSelect' && node.props.label === label) control = node.props;
    });
    assert.ok(control, page + ': shared select');
    assert.deepEqual(JSON.parse(JSON.stringify(control.options.map(({value,label})=>[value,label]))), options);
    for (const [value] of options) control.onValueChange(value);
    assert.deepEqual(changes, options.map(([value])=>({tableChanges:{[page==='table'?'wholeTable':'firstRow']:patch(value)}})));
  }
});
test('row height select disables only automatic for inherited DOCX heights and preserves the measure', () => {
  for (const blocked of [false,true]) {
    const height = {rule:2,value:6.35};
    const input = {regions:{...state.regions,firstRow:{...region,values:{rowHeight:height},inherited:blocked?{rowHeight:height}:{}}}};
    const changes = []; let control;
    walk(shallowPanel({...props('table-rows'),state:input,onChange:change=>changes.push(JSON.parse(JSON.stringify(change)))}), node=>{
      if (node.type.name==='AppSelect' && node.props.label==='Regra') control=node.props;
    });
    assert.ok(control);
    assert.equal(control.value,'exact');
    assert.equal(control.options[0].disabled,blocked);
    assert.ok(control.options.slice(1).every(option=>!option.disabled));
    if (blocked) assert.match(control.triggerTooltip,/DOCX/);
    else assert.equal(control.triggerTooltip,undefined);
    control.onValueChange('atLeast');
    assert.deepEqual(changes,[{tableChanges:{firstRow:{rowHeight:{rule:'atLeast',value:18}}}}]);
  }
  const html=render('table-rows');
  assert.match(html,/Repetir cabeçalho em cada página/);
  assert.doesNotMatch(html,/Repetir como cabeçalho/);
});

test('inherited cell margins disable the default radio with the existing DOCX tooltip',()=>{
 const inherited={cellMargins:{Left:{type:1,value:4}}};
 const state={regions:{wholeTable:region,firstRow:{...region,inherited}}};let radio,label;
 walk(shallowPanel({...props('table-cells'),state}),node=>{
  if(node.type==='input'&&node.props.value==='default')radio=node;
  if(node.type==='label'&&node.props.title)label=node;
 });
 assert.equal(radio.props.disabled,true);assert.match(label.props.title,/Não é preservado ao salvar em DOCX/);
});

});

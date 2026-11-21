import test from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../extensions/style-editor/ui/src/panel-model.js';
import {defaultOrganization, displayStyles, parseOrganization, createGroup, moveStyle, reconcileOrganization, styleKey} from '../extensions/style-editor/ui/src/panel-organization.js';

const styles = [
  {id:'a', name:'Heading 1', type:'paragraph', custom:false},
  {id:'b', name:'Heading 2', type:'paragraph', custom:false},
  {id:'c', name:'Quote', type:'paragraph', custom:true},
  {id:'d', name:'Tabela', type:'paragraph', custom:true},
  {id:'e', name:'Sem uso', type:'paragraph', custom:true},
  {id:'f', name:'Plain Table 4', type:'table', custom:null},
  {id:'g', name:'Oculto', type:'paragraph', custom:true, hidden:true},
];
const usage = {used:['a','d','f'], unknownTypes:[]};
const names = items => items.map(s => s.name);
const shown = result => result.list.length ? result.list : result.groups.flatMap(g => g.styles);

test('pure filters preserve catalog order, exclude unknowns and hidden styles, and never change input', () => {
  const before = JSON.stringify({styles, usage});
  assert.deepEqual(names(model.filterPanelStyles(styles, 'used', usage)), ['Heading 1','Tabela','Plain Table 4']);
  assert.deepEqual(names(model.filterPanelStyles(styles, 'document', usage)), ['Quote','Tabela','Sem uso']);
  assert.deepEqual(names(model.filterPanelStyles(styles, 'all', usage)), names(styles.slice(0,-1)));
  assert.deepEqual(model.filterPanelStyles(styles, 'used', {used:[], unknownTypes:['paragraph']}), []);
  assert.equal(JSON.stringify({styles, usage}), before);
});

test('search runs inside each filter in both views, and empty catalog groups remain drop targets', () => {
  const organization = createGroup(defaultOrganization(), 'Destino vazio');
  for (const view of ['list','groups']) for (const mode of ['all','used','document']) {
    const filter = {mode, usage};
    assert.deepEqual(names(shown(displayStyles(styles, {...organization, view}, 'tabela', filter))), ['Tabela']);
    assert.deepEqual(names(shown(displayStyles(styles, {...organization, view}, 'heading 2', filter))), mode === 'all' ? ['Heading 2'] : []);
    assert.deepEqual(names(shown(displayStyles(styles, {...organization, view}, 'sem uso', filter))), mode === 'used' ? [] : ['Sem uso']);
  }
  const result = displayStyles(styles, organization, '', {mode:'used', usage});
  assert.ok(!result.groups.some(g => g.id === 'quotes'));
  assert.ok(result.groups.some(g => g.name === 'Destino vazio' && g.styles.length === 0));
  for(const mode of [undefined,'all','used','document']) assert.deepEqual(displayStyles(styles, organization, 'inexistente', {mode, usage}).groups, [], 'search hides even truly empty groups');
});

test('all sorts and per-group orders equal the full view restricted to visible ids; switching is read-only', () => {
  let organization = createGroup(defaultOrganization(), 'Destino vazio');
  organization = moveStyle(organization, styles, styleKey(styles[1]), 'headings', styleKey(styles[0]), true);
  organization = {...organization, orders:{...organization.orders, _all:styles.toReversed().map(styleKey), _original:styles.toReversed().map(styleKey)}};
  const before = JSON.stringify(organization);
  for (const view of ['list','groups']) for (const sort of ['az','za','original','manual']) for (const mode of ['used','document','all']) {
    const state = {...organization, view, sort};
    const ids = new Set(model.filterPanelStyles(styles, mode, usage).map(s => s.id));
    assert.deepEqual(names(shown(displayStyles(styles, state, '', {mode, usage}))), names(shown(displayStyles(styles, state, '')).filter(s => ids.has(s.id))));
  }
  assert.equal(JSON.stringify(organization), before);
  assert.equal(reconcileOrganization(organization, styles, styles), organization);
  assert.ok(!Object.hasOwn(organization, 'filter'));
});

test('dragging visible styles with the full catalog retains hidden relative positions in list and groups', () => {
  const catalog = ['A','B','C','D','E'].map((name,i) => ({id:name, name, type:'paragraph', custom:true}));
  for (const view of ['list','groups']) {
    let organization = {...defaultOrganization(), view, sort:'manual', orders:{_all:catalog.map(styleKey), other:catalog.map(styleKey)}};
    const used = {used:['A','E']};
    assert.deepEqual(names(shown(displayStyles(catalog, organization, '', {mode:'used', usage:used}))), ['A','E']);
    organization = moveStyle(organization, catalog, styleKey(catalog[4]), view === 'list' ? '_all' : 'other', styleKey(catalog[0]), true);
    assert.deepEqual(names(shown(displayStyles(catalog, organization, ''))), ['E','A','B','C','D']);
    assert.deepEqual(names(shown(displayStyles(catalog, organization, '', {mode:'used', usage:used}))), ['E','A']);
    assert.deepEqual(organization.orders[view === 'list' ? '_all' : 'other'].filter(k => ![styleKey(catalog[0]),styleKey(catalog[4])].includes(k)), catalog.slice(1,4).map(styleKey));
  }
});

// Relative anchors may be absent from both the filter and the search result.
test('v2 relative moves resolve against the full catalog before usage/custom filters and search', () => {
  const catalog = ['Anchor A', 'Anchor B', 'Visible C', 'Visible D'].map((name, index) => ({
    id: String(index), name, type: 'paragraph', custom: index >= 2,
  }));
  const [a, b, , d] = catalog.map(styleKey);
  for (const view of ['list', 'groups']) {
    const state = parseOrganization(JSON.stringify({ ...defaultOrganization(), version: 2, view, sort: 'original',
      moves: { [view === 'list' ? '_original' : 'other']: [[d, b, a]] },
    }));
    const before = JSON.stringify(state);
    for (const mode of ['used', 'document']) for (const query of ['', 'Visible']) {
      const filter = { mode, usage: { used: ['2', '3'] } };
      assert.deepEqual(names(shown(displayStyles(catalog, state, query, filter))), ['Visible D', 'Visible C']);
      // Removing the successor must still allow the hidden predecessor to anchor the move.
      assert.deepEqual(names(shown(displayStyles(catalog.filter(style => style.id !== '1'), state, query, filter))), ['Visible D', 'Visible C']);
    }
    assert.equal(JSON.stringify(state), before);
  }
});

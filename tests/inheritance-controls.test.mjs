import test from 'node:test';
import assert from 'node:assert/strict';
import { inheritanceChoice, inheritedStep } from '../extensions/style-editor/ui/src/inheritance-controls.js';
import { groupPropertySource, sourceLabel } from '../extensions/style-editor/ui/src/character-inheritance.js';

test('exclusive effects report their actual property source and explain mixed origins when neither is active', () => {
  const first={kind:'base',name:'Base A'},second={kind:'base',name:'Base B'};
  const properties=[{key:'single',label:'Tachado simples',source:first},{key:'double',label:'Tachado duplo',source:second}];
  assert.equal(groupPropertySource(properties,'single'),first);
  assert.equal(groupPropertySource(properties,'double'),second);
  assert.equal(sourceLabel(groupPropertySource(properties,null)),'Tachado simples: Herdado de Base A; Tachado duplo: Herdado de Base B');
  assert.equal(groupPropertySource(properties.map(p=>({...p,source:first})),null),first);
  assert.equal(sourceLabel({kind:'mixed'}),'Origens distintas');
});

test('inheritance names the real contributing owner and never invents a base', () => {
  assert.equal(inheritanceChoice({ kind: 'base', name: 'Normal' }), '“Normal” (base)');
  assert.equal(inheritanceChoice({ kind: 'document' }), 'Padrão do documento');
  assert.equal(inheritanceChoice({ kind: 'paragraph', name: 'Corpo' }), 'Do parágrafo “Corpo”');
  assert.equal(inheritanceChoice({ kind: 'linked', name: 'Lista' }), 'Do estilo vinculado “Lista”');
});

test('stepping inherited values starts at the effective value; only a direct minimum steps back to inheritance', () => {
  const step = args => inheritedStep({ min: .5, max: 1638, step: .5, canInherit: true, ...args });
  assert.equal(step({ value: 12, inherited: true, direction: 1 }), 12.5);
  assert.equal(step({ value: 12, inherited: true, direction: -1 }), 11.5);
  assert.equal(step({ value: .5, inherited: false, direction: -1 }), null);
  assert.equal(step({ value: .5, inherited: true, direction: -1 }), .5);
  assert.equal(step({ value: .25, inherited: true, direction: -1 }), .25);
  assert.equal(step({ value: 2000, inherited: true, direction: 1 }), 2000);
  assert.equal(inheritedStep({ value: -1584, direction: -1, step: .5, min: -1584, max: 1584, canInherit: true, inherited: false }), null);
  assert.equal(inheritedStep({ value: 0, direction: -1, step: .5, min: -1584, max: 1584, canInherit: true, inherited: false }), -.5);
  assert.equal(inheritedStep({ value: 1, direction: -1, step: 1, min: 1, max: 32767, canInherit: true, inherited: false }), null);
  assert.equal(inheritedStep({ value: 0, direction: -1, step: .5, min: 0, max: 20, canInherit: false, inherited: false }), 0);
});

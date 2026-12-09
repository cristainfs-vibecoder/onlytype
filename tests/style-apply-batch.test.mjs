import { translateError } from './style-i18n-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeStyleBatch, assertStyleWritable } from '../extensions/style-editor/ui/src/style-apply-batch.js';
import { runStyleCommand, retryStyleLock } from '../extensions/style-editor/ui/src/panel-organization-storage.js';

const editableDocument = { Document: { CanEdit: () => true }, GetStyle: name => ({ GetName: () => name }) };
const editableApi = { GetDocument: () => editableDocument };
const batch = ['Base', 'Filho', 'Outro'].map(name => ({ name, scope: { styleName: name, styleChanges: { name: name + ' novo' } } }));

test('batch shares one native command and prepares each organization after the preceding write', async () => {
  let historyPoints = 0, organization = 'initial';
  const events = [], api = { GetDocument: () => ({ ...editableDocument, RunStyleCommand(command, callback, locks) {
    assert.deepEqual(locks, { styles: true, organization: true }); historyPoints++; callback(command());
  } }) };
  const prepare = (owner, name) => { assert.equal(owner, api); events.push(['prepare', name, organization]); return { before: organization, after: name }; };
  const write = (owner, scope, apply) => {
    assert.equal(owner, api); assert.equal(apply, true);
    assert.equal(scope.stylePanelOrganization.before, organization);
    organization = scope.stylePanelOrganization.after; events.push(['write', scope.styleName]);
    return { saved: true, name: scope.styleChanges.name };
  };
  const result = await retryStyleLock(() => runStyleCommand(api, (api, batch) => writeStyleBatch(api, batch, write, prepare), batch, { styles: true, organization: true }));
  assert.equal(historyPoints, 1);
  assert.deepEqual(events, [['prepare', 'Base', 'initial'], ['write', 'Base'], ['prepare', 'Filho', 'Base'], ['write', 'Filho'], ['prepare', 'Outro', 'Filho'], ['write', 'Outro']]);
  assert.deepEqual(result.results.map(result => result.appliedName), ['Base novo', 'Filho novo', 'Outro novo']);
  assert.ok(batch.every(entry => !entry.scope.stylePanelOrganization));
});

test('per-style exceptions and returned errors do not interrupt subsequent writes', () => {
  const result = writeStyleBatch(editableApi, batch, (api, scope) => {
    if (scope.styleName === 'Base') throw Error('Exceção');
    if (scope.styleName === 'Filho') return { error: 'Recusado' };
    return JSON.stringify({ saved: true, name: 'Renomeado' });
  }, () => null);
  assert.deepEqual(result.results, [{ name: 'Base', ok: false, error: 'Exceção' }, { name: 'Filho', ok: false, error: 'Recusado' }, { name: 'Outro', ok: true, appliedName: 'Renomeado' }]);
});

test('a later draft on a list written earlier is rebased on the current list definition', () => {
  const seen = [], written = new Set();
  const write = (api, scope) => { seen.push(scope.styleChanges.numbering?.baseline); return { saved: true, name: scope.styleName }; };
  const read = (api, { styleName }) => JSON.stringify({ lists: [{ id: 'L', definition: 'after-' + styleName }] });
  const batch = ['Título 1', 'Título 2'].map(name => ({ name, scope: { styleName: name, styleChanges: { numbering: { id: 'L', baseline: 'before', levelChanges: [] } } } }));
  writeStyleBatch(editableApi, batch, write, () => null, read, written);
  assert.deepEqual(seen, ['before', 'after-Título 2']);
  assert.deepEqual([...written], ['L']);
  // A later Aplicar tudo in the same window also rebases on lists it already wrote.
  writeStyleBatch(editableApi, [batch[0]], write, () => null, read, written);
  assert.equal(seen.at(-1), 'after-Título 1');
});


test('writes reject read-only documents and removed or renamed styles before preparing organization', () => {
  let prepared = 0, written = 0;
  for (const document of [
    { Document: { CanEdit: () => false } },
    { Document: { CanEdit: () => true }, GetStyle: () => null },
    { Document: { CanEdit: () => true }, GetStyle: () => ({ GetName: () => 'Renomeado' }) },
  ]) {
    const api = { GetDocument: () => document };
    const result = writeStyleBatch(api, [batch[0]], () => { written++; }, () => { prepared++; });
    assert.equal(result.results[0].ok, false);
    assert.match(translateError(result.results[0]), document.Document.CanEdit() ? /Estilo não encontrado: Base/ : /não permite editar estilos/);
  }
  assert.equal(prepared, 0); assert.equal(written, 0);
  assert.doesNotThrow(() => assertStyleWritable(editableApi, { styleCreate: { name: 'Novo' } }));
});

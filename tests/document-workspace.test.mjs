import test from 'node:test';
import assert from 'node:assert/strict';
import { DocumentWorkspace, downloadFormats } from '../public/document-workspace.mjs';

test('reopening a file focuses its existing pane without remounting either editor', () => {
  const workspace = new DocumentWorkspace();
  workspace.add('first', { title: 'Contrato.docx' });
  workspace.add('second', { title: 'Custas.xlsx' });
  workspace.splitWith('first');
  assert.deepEqual(workspace.visible, ['second', 'first']);
  assert.equal(workspace.add('second', {}), false);
  assert.equal(workspace.active, 'second');
  assert.deepEqual(workspace.visible, ['second', 'first']);
  assert.equal(workspace.documents.get('second').title, 'Custas.xlsx');
});

test('switching a split pane and closing an unrelated tab preserve the other pane', () => {
  const workspace = new DocumentWorkspace();
  for (const id of ['a', 'b', 'c', 'd']) workspace.add(id, {});
  workspace.splitWith('b');
  workspace.select('a');
  assert.deepEqual(workspace.visible, ['d', 'a']);
  workspace.remove('c');
  assert.deepEqual(workspace.visible, ['d', 'a']);
  workspace.remove('a');
  assert.deepEqual(workspace.visible, ['d']);
  assert.equal(workspace.active, 'd');
});

test('leaving split preserves focus and keeps both documents in the group', () => {
  const workspace = new DocumentWorkspace();
  workspace.add('a', {});
  workspace.add('b', {});
  workspace.splitWith('a');
  workspace.unsplit();
  assert.deepEqual(workspace.visible, ['a']);
  assert.deepEqual([...workspace.documents.keys()], ['a', 'b']);
});

test('export choices follow the active editor format', () => {
  assert.deepEqual(downloadFormats('docx'), ['pdf', 'docx']);
  assert.deepEqual(downloadFormats('dotx'), ['pdf', 'docx']);
  assert.deepEqual(downloadFormats('xlsx'), ['pdf', 'xlsx']);
  assert.deepEqual(downloadFormats('pptx'), ['pdf', 'pptx']);
  assert.deepEqual(downloadFormats('pdf'), ['pdf']);
  assert.deepEqual(downloadFormats('unknown'), []);
});

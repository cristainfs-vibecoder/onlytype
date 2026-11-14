import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('a Finder error survives healthy polling until a successful retry', async () => {
  const source = (await readFile(new URL('../public/document-session.mjs', import.meta.url), 'utf8')).replace('export function', 'function');
  const state = { id: 'original', pending: false, saving: false, error: null, recovery: false };
  let view, polling;
  let failing = true;
  const session = runInNewContext(source + '\ncreateDocumentSession(options);', {
    URL, window: { addEventListener() {} },
    DocsAPI: { DocEditor: class {} },
    setTimeout: callback => { polling = callback; return 1; }, clearTimeout() {},
    options: {
      id: state.id, pane: { firstElementChild: { id: 'editor' }, querySelector: () => null },
      loadEngine() {}, onUpdate: value => { view = value; },
      async api(path) {
        if (path.endsWith('/reveal') && failing) throw Error('O documento foi movido ou removido.');
        return path.includes('/config') ? { state, config: {}, engineOrigin: 'http://localhost' } : state;
      },
    },
  });
  await session.start();
  await session.reveal().catch(() => {});
  assert.equal(!view.message, false);
  assert.equal(view.message, 'O documento foi movido ou removido.');
  polling();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(!view.message, false);
  assert.equal(view.message, 'O documento foi movido ou removido.');
  failing = false;
  await session.reveal().catch(() => {});
  assert.equal(!view.message, true);
  state.error = { message: 'O original foi preservado por conflito.' };
  state.recovery = true;
  polling();
  await new Promise(resolve => setImmediate(resolve));
  await session.reveal().catch(() => {});
  assert.equal(!view.message, false);
  assert.match(view.message, /O original foi preservado por conflito/);
  assert.equal(view.recovery, true);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { patchHeader } from '../extensions/header/patch.mjs';

const preferencesScript = () => {
  const html = patchHeader('<html><head></head><body><script src="require.js"></script></body></html>');
  const match = html.match(/<script id="onlyoffice-local-editor-preferences">([\s\S]*?)<\/script>/);
  assert.ok(match);
  assert.ok(match.index < html.indexOf('require.js'));
  return match[1];
};

test('Word startup applies points and only the chosen quick access commands to existing profiles', () => {
  const values = new Map([
    ['de-settings-unit', '0'],
    ['de-quick-access-print', '1'],
    ['de-quick-access-undo', '0'],
    ['de-quick-access-download', '0'],
    ['de-settings-zoom', '106'],
  ]);
  const localStorage = {
    getItem: name => values.get(name) ?? null,
    setItem: (name, value) => values.set(name, String(value)),
  };
  runInNewContext(preferencesScript(), { localStorage });
  assert.deepEqual(Object.fromEntries(values), {
    'de-settings-unit': '1',
    'de-hidden-leftmenu': '1',
    'de-hidden-rulers': '1',
    'de-quick-access-save': '0',
    'de-quick-access-print': '0',
    'de-quick-access-quick-print': '0',
    'de-quick-access-undo': '1',
    'de-quick-access-redo': '1',
    'de-quick-access-download': '1',
    'de-settings-zoom': '106',
  });
});

test('Word startup hides the left panel and rulers while preserving the saved grid', () => {
  const gridKey = 'onlyoffice-local-document-grid-v1';
  const savedGrid = '{"enabled":true,"horizontal":12,"vertical":8}';
  const values = new Map([['de-hidden-leftmenu', '0'], ['de-hidden-rulers', '0'], [gridKey, savedGrid]]);
  runInNewContext(preferencesScript(), {
    localStorage: {
      getItem: name => values.get(name) ?? null,
      setItem: (name, value) => values.set(name, String(value)),
    },
  });
  assert.equal(values.get('de-hidden-leftmenu'), '1');
  assert.equal(values.get('de-hidden-rulers'), '1');
  assert.equal(values.get(gridKey), savedGrid);
});

test('Word startup can continue if WebKit denies local storage', () => {
  assert.doesNotThrow(() => runInNewContext(preferencesScript(), {
    get localStorage() { throw Error('Storage is unavailable'); },
  }));
});

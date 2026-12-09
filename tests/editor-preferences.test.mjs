import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { patchHeader } from '../extensions/header/patch.mjs';

test('Word startup preserves saved preferences and native defaults without touching storage', () => {
  const html = patchHeader('<html><head></head><body><script src="require.js"></script></body></html>');
  for (const [, script] of html.matchAll(/<script id="[^"]+">([\s\S]*?)<\/script>/g)) {
    const window = {};
    window.parent = window;
    runInNewContext(script, {
      window, document: { addEventListener() {} },
      get localStorage() { throw Error('Startup must not access editor preferences'); },
    });
  }
  assert.doesNotMatch(html, /onlyoffice-local-editor-preferences|de-settings-|de-hidden-|de-quick-access-/);
});

test('Word header keeps native controls and retains focus and PDF TOC scripts', () => {
  const source = '<html><head></head><body><div data-layout-name="header-user"></div></body></html>';
  const html = patchHeader(source);
  assert.doesNotMatch(html, /<style|visibility:|display:/);
  assert.ok(html.includes('<div data-layout-name="header-user"></div>'));
  for (const id of ['onlyoffice-local-document-focus', 'onlyoffice-local-pdf-toc'])
    assert.ok(html.includes('<script id="' + id + '">'));
});

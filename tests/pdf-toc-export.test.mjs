import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { patchHeader } from '../extensions/header/patch.mjs';

test('the native PDF and PDF/A exports update page numbers and wait for pagination', async () => {
  const html = patchHeader('<html><head></head></html>');
  const hook = html.match(/<script id="onlyoffice-local-pdf-toc">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(hook);
  const calls = [];
  const one = {}, two = {};
  const drawing = { m_bIsDocumentCalculating: false };
  let onEndCalculate;
  class Word {
    WordControl = { m_oLogicDocument: { GetAllTablesOfContentsInDoc: () => [one, two] }, m_oDrawingDocument: drawing };
    isLongAction() { return false; }
    asc_UpdateTableOfContents(pageNumbersOnly, field) { calls.push([pageNumbersOnly, field]); }
    asc_DownloadAs(options) { calls.push(options.fileType); }
    asc_registerCallback(event, callback) {
      assert.equal(event, 'asc_onEndCalculate');
      assert.equal(onEndCalculate, undefined);
      onEndCalculate = callback;
    }
    asc_unregisterCallback(event, callback) {
      assert.equal(event, 'asc_onEndCalculate');
      assert.equal(callback, onEndCalculate);
      onEndCalculate = undefined;
    }
  }
  let listener;
  const document = {
    addEventListener(name, handler, capture) {
      assert.equal(name, 'load');
      assert.equal(capture, true);
      listener = handler;
    },
    removeEventListener() { listener = undefined; },
  };
  const Asc = { asc_docs_api: Word, c_oAscFileType: { PDF: 513, PDFA: 521 } };
  runInNewContext(hook, { document, window: { Asc }, URL, queueMicrotask });
  listener({ target: { tagName: 'SCRIPT', src: 'http://localhost:8102/sdkjs/word/sdk-all-min.js' } });
  assert.equal(listener, undefined);
  const editor = new Word();
  editor.asc_DownloadAs({ fileType: 65 });
  editor.asc_DownloadAs({ fileType: 513 });
  editor.asc_DownloadAs({ fileType: 521 });
  editor.isViewMode = true;
  editor.asc_DownloadAs({ fileType: 513 });
  assert.deepEqual(calls, [65, [true, one], [true, two], 513, [true, one], [true, two], 521, 513]);

  calls.length = 0;
  editor.isViewMode = false;
  drawing.m_bIsDocumentCalculating = true;
  editor.asc_DownloadAs({ fileType: 513 });
  editor.asc_DownloadAs({ fileType: 513 });
  assert.deepEqual(calls, [[true, one], [true, two]]);
  onEndCalculate();
  drawing.m_bIsDocumentCalculating = false;
  await Promise.resolve();
  assert.deepEqual(calls, [[true, one], [true, two], 513]);
  assert.equal(onEndCalculate, undefined);
});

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
  const callbacks = new Map(), notifications = [];
  class Word {
    WordControl = { m_oLogicDocument: { GetAllTablesOfContentsInDoc: () => [one, two] }, m_oDrawingDocument: drawing, ReaderModeCurrent: 0 };
    isLongAction() { return false; }
    asc_UpdateTableOfContents(pageNumbersOnly, field) { calls.push([pageNumbersOnly, field]); }
    asc_DownloadAs(options) { calls.push(options.fileType); }
    asc_registerCallback(event, callback) {
      assert.equal(callbacks.has(event), false);
      callbacks.set(event, callback);
    }
    asc_unregisterCallback(event, callback) {
      assert.equal(callback, callbacks.get(event));
      callbacks.delete(event);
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
  const Asc = { asc_docs_api: Word, c_oAscFileType: { PDF: 513, PDFA: 521 }, c_oAscAsyncAction: { DownloadAs: 4 } };
  const parent = { postMessage(data) { notifications.push(data.status); } };
  let timeout;
  runInNewContext(hook, { document, window: { Asc, parent }, URL, queueMicrotask,
    setTimeout(callback) { timeout = callback; return 1; }, clearTimeout() { timeout = undefined; } });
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
  assert.deepEqual(notifications, ['waiting']);
  callbacks.get('asc_onEndCalculate')();
  drawing.m_bIsDocumentCalculating = false;
  await Promise.resolve();
  assert.deepEqual(calls, [[true, one], [true, two], 513]);
  assert.deepEqual(notifications, ['waiting']);
  callbacks.get('asc_onEndAction')(1, 9);
  assert.deepEqual(notifications, ['waiting']);
  callbacks.get('asc_onEndAction')(1, 4);
  await Promise.resolve();
  assert.deepEqual(notifications, ['waiting', 'ready']);
  assert.equal(callbacks.size, 0);

  drawing.m_bIsDocumentCalculating = true;
  editor.asc_DownloadAs({ fileType: 521 });
  timeout();
  assert.deepEqual(notifications, ['waiting', 'ready', 'waiting', 'failed']);
  assert.equal(callbacks.size, 0);

  calls.length = 0;
  editor.WordControl.ReaderModeCurrent = 1;
  editor.asc_DownloadAs({ fileType: 513 });
  assert.deepEqual(calls, [513]);
  assert.equal(callbacks.size, 0);

  calls.length = 0;
  editor.WordControl.ReaderModeCurrent = 0;
  editor.asc_DownloadAs({ fileType: 513 });
  editor.WordControl.ReaderModeCurrent = 1;
  drawing.m_bIsDocumentCalculating = false;
  callbacks.get('asc_onEndCalculate')();
  await Promise.resolve();
  assert.deepEqual(calls, [[true, one], [true, two]]);
  assert.equal(notifications.at(-1), 'failed');
  assert.equal(callbacks.size, 0);

  drawing.m_bIsDocumentCalculating = true;
  editor.WordControl.ReaderModeCurrent = 0;
  editor.asc_DownloadAs({ fileType: 513 });
  drawing.m_bIsDocumentCalculating = false;
  callbacks.get('asc_onEndCalculate')();
  await Promise.resolve();
  assert.equal(typeof timeout, 'function', 'A stalled native PDF export must release the window');
  timeout();
  assert.equal(notifications.at(-1), 'failed');
  assert.equal(callbacks.size, 0);
  editor.asc_DownloadAs({ fileType: 513 });
  assert.equal(calls.at(-1), 513);
});

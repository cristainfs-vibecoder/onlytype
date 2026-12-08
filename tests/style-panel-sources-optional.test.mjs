import { requiresLocalFiles } from './local-files.mjs';
const skip = requiresLocalFiles('extensions/style-editor/ui/node_modules');
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

test('panel filters and v2 ordering run without SDK sources; only native cases skip', { skip }, () => {
  // Simulate a clean checkout even when the developer has the ignored SDK sources.
  const output = execFileSync(process.execPath, ['--test-reporter=tap', '--input-type=module', '--eval', `
    import fs from 'node:fs/promises';
    import {syncBuiltinESMExports} from 'node:module';
    const readFile = fs.readFile;
    fs.readFile = async (path, ...args) => {
      if (String(path).includes('/validation/sources/')) {
        throw Object.assign(new Error('SDK sources intentionally absent'), {code:'ENOENT', path:String(path)});
      }
      return readFile(path, ...args);
    };
    syncBuiltinESMExports();
    await import(${JSON.stringify(new URL('./style-panel-filter.test.mjs', import.meta.url).href)});
    await import(${JSON.stringify(new URL('./style-panel-filter-pure.test.mjs', import.meta.url).href)});
  `], {encoding:'utf8', env:{...process.env, NODE_TEST_CONTEXT:''}});
  assert.match(output, /pure filters preserve catalog order/);
  assert.match(output, /v2 relative moves resolve/);
  assert.match(output, /# SKIP .*validation\/sources\/sdkjs/);
  assert.match(output, /# fail 0/);
});

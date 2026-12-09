import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFile(join(root, path), 'utf8');
const catalogs = await Promise.all(['pt-BR', 'en-US'].map(async lang => [lang, JSON.parse(await read(`locales/${lang}.json`))]));
const literals = source => [...source.matchAll(/['"]([A-Za-z][A-Za-z0-9_.]+)['"]|\{\{([A-Za-z][A-Za-z0-9_.]+)\}\}/g)].map(match => match[1] || match[2]).filter(key => Object.hasOwn(catalogs[1][1], key));
function entries(source) {
  const values = new Map();
  for (const match of source.matchAll(/("(?:\\.|[^"\\])*")\s*:\s*("(?:\\.|[^"\\])*")/g)) {
    const key = JSON.parse(match[1]);
    if (!Object.hasOwn(catalogs[1][1], key)) continue;
    if (!values.has(key)) values.set(key, new Set());
    values.get(key).add(runInNewContext(match[2]));
  }
  return values;
}
async function sources(path) {
  const entries = await readdir(join(root, path), { withFileTypes: true });
  return (await Promise.all(entries.map(entry => {
    const name = join(path, entry.name);
    if (entry.name === 'node_modules' || entry.name === 'plugin' || name === 'extensions/notes/runtime.js') return '';
    return entry.isDirectory() ? sources(name) : /\.(?:js|jsx|mjs|c|cpp|cc|mm|h|swift|patch)$/.test(name) ? read(name) : '';
  }))).join('\n');
}

test('thrown and returned translation keys exist in both catalogs, including SDK patches', async () => {
  const source = await sources('extensions') + await sources('native') + await sources('desktop') + await read('extensions/style-editor/plugin/commands.js') + await read('extensions/style-editor/plugin/panel-commands.js');
  const errors = [...source.matchAll(/(?:\b(?:Error|unidentifiableMark)\s*\(\s*(?:t\s*\(\s*)?|['"]?\berror['"]?\s*:)\s*(['"])((?:engine|errors|notes|grid|templates|menu)\.[A-Za-z0-9_.]+)\1/g)].map(match => match[2]);
  assert.ok(errors.includes('engine.opticalMetrics'));
  for (const key of new Set(errors)) for (const [lang, catalog] of catalogs) assert.ok(Object.hasOwn(catalog, key), `${lang}: ${key}`);
});

test('runtime catalog subsets contain source references and displayable SDK errors', async () => {
  const { bundleRuntime } = await import('../extensions/grid/bundle.mjs');
  const { bundleTemplates } = await import('../desktop/web-layer.mjs');
  const { patchView } = await import('../extensions/style-editor/menu-patch.mjs');
  const sdkKeys = literals(await sources('extensions')).filter(key => key.startsWith('engine.'));
  const surfaces = [
    ['grid', await bundleRuntime(root), await sources('extensions/grid'), sdkKeys],
    ['notes', await read('extensions/notes/runtime.js'), await sources('extensions/notes'), sdkKeys],
    ['menu', patchView('                                editStyleMenuDeleteAll\n'), await read('extensions/style-editor/menu-patch.mjs'), sdkKeys],
    ['templates', await bundleTemplates({}), await read('desktop/templates-ui.js'), []],
  ];
  for (const [name, bundle, source, extra] of surfaces) {
    const values = entries(bundle);
    for (const key of new Set([...literals(source), ...extra])) for (const [lang, catalog] of catalogs) {
      assert.ok(Object.hasOwn(catalog, key), `${name}/${lang}: unknown ${key}`);
      assert.ok(values.get(key)?.has(catalog[key]), `${name}/${lang}: missing ${key}`);
    }
  }
  const config = JSON.parse(await read('extensions/style-editor/plugin/panel/current.json'));
  const bundle = await read(`extensions/style-editor/plugin/panel-ui-${config.revision}.js`);
  const values = entries(bundle);
  const pt = JSON.parse(await read('extensions/style-editor/plugin/translations/pt-BR.json'));
  const pluginSource = await sources('extensions/style-editor/ui/src') + await read('extensions/style-editor/plugin/commands.js') + await read('extensions/style-editor/plugin/panel-commands.js');
  for (const key of new Set([...literals(pluginSource), ...sdkKeys])) {
    assert.ok(Object.hasOwn(pt, key), `plugin/pt-BR: ${key}`);
    assert.ok(values.get(key)?.has(catalogs[1][1][key]), `plugin/en-US: ${key}`);
  }
});

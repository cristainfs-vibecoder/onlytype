import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('the grid accepts the exact approved typographic SDK pair', async () => {
  const { hashes } = await import('../extensions/grid/patch.mjs');
  const manifest = JSON.parse(await readFile(new URL('../extensions/font-features/assets/manifest.json', import.meta.url), 'utf8'));
  assert.ok([hashes.sdkStyleHyphenation, hashes.sdkParagraphComposer, hashes.sdkGlyphPhase, hashes.sdkGlyphPhasePrevious, hashes.sdkLastLineAdjustment, hashes.sdkLastLineTyping, hashes.sdkLastLineFlow, hashes.sdkStyleComposition, hashes.sdkViewportRender, hashes.sdkMacScroll, hashes.sdkMirrorMargins, hashes.sdkLastLineNotes, hashes.sdkLastLineNotesCombined, hashes.sdkComposerWidth, hashes.sdkCoeditingNotesAndStyles, hashes.sdkGlossaryProperties, hashes.sdkTableStyleWidth, hashes.sdkTableStylePages, hashes.sdkTableStyleGrid, hashes.sdkLastLineContent].includes(manifest.sdk['sdk-all.js']));
  assert.equal(hashes.sdkMinStyleHyphenation, manifest.sdk['sdk-all-min.js']);
});

async function fixture(stored) {
  const source = await readFile(new URL('../extensions/grid/grid.js', import.meta.url), 'utf8').catch(error => error.code === 'ENOENT' ? '' : Promise.reject(error));
  const saved = new Map();
  if (stored) saved.set('onlyoffice-local-document-grid-v1', JSON.stringify(stored));
  const window = { localStorage: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) } };
  runInNewContext(source, { window, console });
  assert.ok(window.OnlyofficeLocalGrid, 'The document grid extension is missing');
  return { grid: window.OnlyofficeLocalGrid, saved };
}

function canvas(id = 'id_viewer') {
  const lines = [];
  return { canvas: { id }, lines, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, stroke() {},
    moveTo(x, y) { lines.push([x, y]); }, lineTo(x, y) { lines.at(-1).push(x, y); } };
}

test('grid spacing uses points, respects native margins and follows the supplied zoom geometry', async () => {
  const { grid } = await fixture();
  const page = { Cw: 100, mz: 100, tbf: 10, vbf: 20, ubf: 90, sbf: 80 };
  const context = canvas();
  grid.draw(context, page, 5, 7, 200, 200, { ...grid.defaults, enabled: true, horizontal: 72, vertical: 72 });
  assert.deepEqual(context.lines[0], [25.5, 47, 25.5, 167]);
  assert.deepEqual(context.lines[1], [75.5, 47, 75.5, 167]);
  assert.equal(context.lines.length, 7); // Four vertical and three horizontal lines, one inch apart.
});

test('custom origins, display intervals and vertical visibility change the visual grid only', async () => {
  const { grid } = await fixture();
  const context = canvas();
  grid.draw(context, { Cw: 100, mz: 100 }, 0, 0, 100, 100,
    { ...grid.defaults, enabled: true, useMargins: false, originX: 72, originY: 72, horizontal: 72, vertical: 72, horizontalEvery: 2, showVertical: false });
  assert.deepEqual(context.lines, [[0, 25.5, 100, 25.5], [0, 76.5, 100, 76.5]]);
});

test('vertical and horizontal grid lines can be shown independently, including neither direction', async () => {
  const { grid } = await fixture();
  for (const showVertical of [true, false]) {
    for (const showHorizontal of [true, false]) {
      const context = canvas();
      grid.draw(context, { Cw: 100, mz: 100 }, 0, 0, 100, 100,
        { ...grid.defaults, enabled: true, useMargins: false, horizontal: 72, vertical: 72, showVertical, showHorizontal });
      const vertical = context.lines.filter(([x1, , x2]) => x1 === x2);
      const horizontal = context.lines.filter(([, y1, , y2]) => y1 === y2);
      assert.equal(vertical.length, showVertical ? 4 : 0);
      assert.equal(horizontal.length, showHorizontal ? 4 : 0);
    }
  }
});

test('existing grid preferences retain horizontal lines and the new choice survives reopening', async () => {
  const { grid, saved } = await fixture({ enabled: false, horizontal: 20, showVertical: false });
  class Page { ti() {} }
  const connection = grid.connect({ wa: { Fc: { cl: [new Page()] }, FPf() {} } });
  assert.equal(connection.getOptions().horizontal, 20);
  assert.equal(connection.getOptions().showVertical, false);
  assert.equal(connection.getOptions().showHorizontal, true);
  connection.apply({ ...connection.getOptions(), showHorizontal: false });
  const stored = JSON.parse([...saved.values()][0]);
  const reopened = await fixture(stored);
  const next = reopened.grid.connect({ wa: { Fc: { cl: [new Page()] }, FPf() {} } });
  assert.equal(next.getOptions().showHorizontal, false);
});

test('invalid and excessively dense settings cannot create an unbounded drawing loop', async () => {
  const { grid } = await fixture();
  for (const changes of [{ horizontal: 0 }, { vertical: NaN }, { verticalEvery: 1.5 }, { originX: -1 }, { enabled: 'yes' }]) {
    assert.throws(() => grid.validate({ ...grid.defaults, ...changes }), /inválid/);
  }
  const context = canvas();
  grid.draw(context, { Cw: 100, mz: 100 }, 0, 0, 100, 100,
    { ...grid.defaults, enabled: true, useMargins: false, horizontal: 0.5, vertical: 0.5 });
  assert.ok(context.lines.length <= 68);
});

test('enabling wraps the native screen painter, disabling restores it, and export canvases are excluded', async () => {
  const { grid, saved } = await fixture();
  let nativeCalls = 0;
  class Page { ti() { nativeCalls++; return 'native'; } }
  const native = Page.prototype.ti;
  const page = Object.assign(new Page(), { Cw: 100, mz: 100, tbf: 10, vbf: 20, ubf: 90, sbf: 80 });
  const context = canvas();
  const api = { wa: { Fc: { cl: [page] }, FPf() { page.ti(context, 0, 0, 100, 100, api); } } };
  const connection = grid.connect(api);
  assert.equal(Page.prototype.ti, native);
  connection.apply({ ...grid.defaults, enabled: true });
  assert.notEqual(Page.prototype.ti, native);
  assert.ok(context.lines.length > 0);
  const exported = canvas('export');
  assert.equal(page.ti(exported, 0, 0, 100, 100, api), 'native');
  assert.equal(exported.lines.length, 0);
  connection.apply({ ...grid.defaults, enabled: false });
  assert.equal(Page.prototype.ti, native);
  assert.ok(nativeCalls >= 3);
  assert.equal(JSON.parse([...saved.values()][0]).enabled, false);
});

test('grid uses the verified maintained SDK page painter, geometry and repaint without changing document state', async () => {
  const { grid } = await fixture();
  let calls = 0, repaints = 0;
  class Page { Draw() { calls++; return 'native'; } }
  const original = Page.prototype.Draw;
  const page = Object.assign(new Page(), { width_mm: 100, height_mm: 100, margin_left: 10, margin_top: 20, margin_right: 90, margin_bottom: 80 });
  const screen = canvas();
  const api = { isDarkMode: true, WordControl: { m_oDrawingDocument: { m_arrPages: [page] }, OnRePaintAttack() { repaints++; page.Draw(screen, 5, 7, 200, 200, api); } } };
  const connection = grid.connect(api);
  assert.equal(Page.prototype.Draw, original);
  assert.deepEqual(JSON.parse(JSON.stringify(connection.getPage())), { Cw: 100, mz: 100, tbf: 10, vbf: 20, ubf: 90, sbf: 80 });
  connection.apply({ ...grid.defaults, enabled: true, horizontal: 72, vertical: 72 });
  assert.deepEqual(screen.lines[0], [25.5, 47, 25.5, 167]);
  assert.equal(screen.globalCompositeOperation, 'screen');
  const exported = canvas('export');
  assert.equal(page.Draw(exported, 5, 7, 200, 200, api), 'native');
  assert.equal(exported.lines.length, 0);
  connection.apply({ ...grid.defaults, enabled: false });
  assert.equal(Page.prototype.Draw, original);
  assert.ok(calls >= 3 && repaints >= 2);
});

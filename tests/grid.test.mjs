import pt from '../locales/pt-BR.json' with { type: 'json' };
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('the grid accepts the exact approved typographic SDK pair', async () => {
  const { hashes } = await import('../extensions/grid/patch.mjs');
  const manifest = JSON.parse(await readFile(new URL('../extensions/font-features/assets/manifest.json', import.meta.url), 'utf8'));
  assert.ok([hashes.sdkStyleHyphenation, hashes.sdkParagraphComposer, hashes.sdkLastLineAdjustment, hashes.sdkLastLineTyping, hashes.sdkLastLineFlow, hashes.sdkStyleComposition, hashes.sdkViewportRender, hashes.sdkMacScroll, hashes.sdkMirrorMargins, hashes.sdkLastLineNotes, hashes.sdkLastLineNotesCombined, hashes.sdkComposerWidth, hashes.sdkCoeditingNotesAndStyles, hashes.sdkGlossaryProperties, hashes.sdkTableStyleWidth, hashes.sdkTableStylePages, hashes.sdkTableStyleGrid, hashes.sdkLastLineContent, hashes.sdkDrawingGrid].includes(manifest.sdk['sdk-all.js']));
  assert.equal(manifest.sdk['sdk-all.js'] === hashes.sdkDrawingGrid ? hashes.sdkMinDrawingGrid : hashes.sdkMinStyleHyphenation, manifest.sdk['sdk-all-min.js']);
});

async function fixture(stored, saved = new Map()) {
  const source = await readFile(new URL('../extensions/grid/grid.js', import.meta.url), 'utf8').catch(error => error.code === 'ENOENT' ? '' : Promise.reject(error));
  if (stored) saved.set('onlyoffice-local-document-grid-v1', JSON.stringify(stored));
  const window = { localStorage: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) } };
  runInNewContext(source, { window, console });
  assert.ok(window.OnlyofficeLocalGrid, 'The document grid extension is missing');
  return { grid: window.OnlyofficeLocalGrid, saved };
}

async function documentFixture(value, stored, mode = {}, shared) {
  const { grid, saved } = await fixture(stored, shared);
  class Page { Draw() {} }
  const page = Object.assign(new Page(), { width_mm: 100, height_mm: 100, margin_left: 0, margin_top: 0, margin_right: 100, margin_bottom: 100 });
  const screen = canvas();
  const writes = [], calls = [], listeners = new Map();
  let reads = 0, repaints = 0;
  const api = { ...mode, asc_getDrawingGrid() { reads++; return value; },
    asc_registerCallback(name, callback) { listeners.set(name, callback); },
    asc_unregisterCallback(name, callback) { if (listeners.get(name) === callback) listeners.delete(name); },
    asc_setDrawingGrid(next, view) {
      calls.push(next);
      if (this.isViewMode || (this.canEdit && !this.canEdit())) return;
      const previous = value;
      writes.push(JSON.parse(JSON.stringify(next))); value = next;
      this.undoGrid = () => this.changeGrid(previous, view?.[0], view?.[1]);
      this.redoGrid = () => this.changeGrid(next, view?.[1], view?.[0]);
      this.changeGrid(next, view?.[1], view?.[0]);
    },
    changeGrid(next, preferences, expected) {
      value = next;
      listeners.get('asc_onDrawingGridChange')?.(preferences, expected);
      this.WordControl.OnRePaintAttack();
    },
    WordControl: { m_oDrawingDocument: { m_arrPages: [page] }, OnRePaintAttack() { repaints++; page.Draw(screen, 0, 0, 100, 100, api); } } };
  const visibility = [];
  const connection = grid.connect(api, enabled => visibility.push(enabled));
  return { connection, saved, writes, calls, screen, api, listeners, visibility, reads: () => reads, repaints: () => repaints,
    setDocument(next) { value = next; listeners.get('asc_onDrawingGridChange')?.(); api.WordControl.OnRePaintAttack(); } };
}

test('disabled and unchanged grid settings do not repaint, and a native edit paints once', async () => {
  const { connection, repaints } = await documentFixture({ hSpacing: 240 });
  assert.equal(repaints(), 0);
  connection.apply(connection.getOptions());
  assert.equal(repaints(), 0);
  connection.apply({ ...connection.getOptions(), enabled: true });
  assert.equal(repaints(), 1);
  connection.apply({ ...connection.getOptions(), horizontal: 18 });
  assert.equal(repaints(), 2);
  connection.apply(connection.getOptions());
  assert.equal(repaints(), 2);
  connection.apply({ ...connection.getOptions(), enabled: false });
  assert.equal(repaints(), 3);
});

test('document grid overrides local defaults with twips, Word direction inversion and zero visibility', async () => {
  const { connection, writes } = await documentFixture({ hSpacing: 240, vSpacing: 360, hEvery: 0, vEvery: 127 }, { enabled: true, horizontal: 20, verticalEvery: 3 });
  const options = connection.getOptions();
  assert.equal(options.horizontal, 12);
  assert.equal(options.vertical, 18);
  assert.equal(options.showVertical, false);
  assert.equal(options.showHorizontal, true);
  assert.equal(options.horizontalEvery, 127);
  assert.equal(options.verticalEvery, 3);
  assert.equal(options.enabled, true);
  connection.apply(options);
  assert.equal(writes.length, 0);
});

test('apply converts points and inverted intervals once while preserving file origins', async () => {
  const { connection, writes, saved } = await documentFixture({ hOrigin: 123, vOrigin: -42 });
  connection.apply({ ...connection.getOptions(), horizontal: 12.5, vertical: 21, verticalEvery: 4, horizontalEvery: 7, useMargins: false, originX: 50, originY: 60 });
  assert.deepEqual(writes, [{ hSpacing: 250, vSpacing: 420, hEvery: 4, vEvery: 7, hOrigin: 123, vOrigin: -42 }]);
  connection.apply(connection.getOptions());
  connection.apply({ ...connection.getOptions(), enabled: true, originX: 70 });
  assert.equal(writes.length, 1);
  connection.apply({ ...connection.getOptions(), showHorizontal: false, showVertical: false });
  assert.equal(writes.at(-1).hEvery, 0);
  assert.equal(writes.at(-1).vEvery, 0);
  assert.equal(JSON.parse([...saved.values()][0]).horizontal, 12.5);
});

test('documents without grid use local defaults and never acquire custom origins', async () => {
  const { connection, writes } = await documentFixture(null, { horizontal: 24, useMargins: false, originX: 72 });
  assert.equal(connection.getOptions().horizontal, 24);
  connection.apply({ ...connection.getOptions(), enabled: true });
  assert.equal(writes.length, 0);
  connection.apply({ ...connection.getOptions(), horizontal: 30 });
  assert.deepEqual(writes, [{ hSpacing: 600, vSpacing: 180, hEvery: 1, vEvery: 1 }]);
});

test('invalid file fields fall back independently and valid boundary values remain usable', async () => {
  const { connection } = await documentFixture({ hSpacing: 9, vSpacing: 40001, hEvery: -1, vEvery: 128 }, { horizontal: 25, vertical: 26, verticalEvery: 3, horizontalEvery: 4 });
  assert.equal(connection.getOptions().horizontal, 25);
  assert.equal(connection.getOptions().vertical, 26);
  assert.equal(connection.getOptions().verticalEvery, 3);
  assert.equal(connection.getOptions().horizontalEvery, 4);
  const valid = await documentFixture({ hSpacing: 10, vSpacing: 40000, hEvery: 127, vEvery: 0 });
  assert.equal(valid.connection.getOptions().horizontal, 0.5);
  assert.equal(valid.connection.getOptions().vertical, 2000);
  assert.equal(valid.connection.getOptions().verticalEvery, 127);
  assert.equal(valid.connection.getOptions().showHorizontal, false);
  valid.connection.apply(valid.connection.getOptions());
});

test('apply delegates permissions to the SDK and shows refused values on screen only', async () => {
  for (const mode of [{ isViewMode: true }, { canEdit: () => false }]) {
    const { connection, writes, calls, api, setDocument, saved } = await documentFixture({ hSpacing: 240 }, {}, mode);
    assert.equal(connection.getOptions().horizontal, 12);
    connection.apply({ ...connection.getOptions(), enabled: true, horizontal: 30 });
    api.WordControl.OnRePaintAttack();
    assert.equal(calls.length, 1);
    assert.equal(connection.getOptions().horizontal, 30);
    assert.equal(writes.length, 0);
    assert.equal(JSON.parse([...saved.values()][0]).horizontal, 30);
    setDocument(null);
    assert.equal(connection.getOptions().horizontal, 30);
  }
});

test('toggling lines on a document grid does not turn document values into local defaults', async () => {
  const { connection, saved } = await documentFixture({ hSpacing: 180, hEvery: 0 }, { horizontal: 12, verticalEvery: 1 });
  connection.apply({ ...connection.getOptions(), enabled: true });
  const stored = JSON.parse([...saved.values()][0]);
  assert.equal(stored.enabled, true);
  assert.equal(stored.horizontal, 12);
  assert.equal(stored.showVertical, true);
  assert.equal(connection.getOptions().horizontal, 9);
});

test('remote grid changes overlay document fields and use local preferences when grid is removed', async () => {
  const { connection, setDocument, screen, saved } = await documentFixture(null, { enabled: true, horizontal: 72, vertical: 72 });
  connection.apply({ ...connection.getOptions(), horizontal: 36 });
  screen.lines.length = 0;
  setDocument(null); // Native undo leaves the latest local preferences effective.
  assert.equal(screen.lines[1][0], 12.5);
  assert.equal(connection.getOptions().horizontal, 36);
  setDocument({ hSpacing: 720, vSpacing: 1440, hEvery: 1, vEvery: 0 });
  assert.equal(connection.getOptions().horizontal, 36);
  assert.equal(connection.getOptions().showHorizontal, false);
  assert.equal(JSON.parse([...saved.values()][0]).horizontal, 36);
});

test('one native undo and redo restore the previous and applied view and document grid', async () => {
  for (const initial of [null, { hSpacing: 360 }]) {
    const { connection, api, screen, repaints, writes, visibility } = await documentFixture(initial);
    const before = connection.getOptions();
    connection.apply({ ...before, enabled: true, horizontal: 27, useMargins: false, originX: 18 });
    assert.equal(writes.length, 1);
    assert.equal(repaints(), 1);
    assert.ok(screen.lines.length > 0);

    screen.lines.length = 0;
    api.undoGrid();
    assert.deepEqual(connection.getOptions(), before);
    assert.equal(screen.lines.length, 0);
    assert.equal(repaints(), 2);

    api.redoGrid();
    assert.deepEqual({ ...connection.getOptions() }, { ...before, enabled: true, horizontal: 27, useMargins: false, originX: 18 });
    assert.ok(screen.lines.length > 0);
    assert.equal(repaints(), 3);
    assert.equal(writes.length, 1);
    assert.deepEqual(visibility, [true, false, true]);
  }
});

test('native history does not overwrite an intervening visual-only grid preference', async () => {
  const { connection, api, writes } = await documentFixture(null);
  connection.apply({ ...connection.getOptions(), enabled: true, horizontal: 18, originX: 20 });
  connection.apply({ ...connection.getOptions(), originX: 30 });
  api.undoGrid();
  assert.equal(connection.getOptions().horizontal, 9);
  assert.equal(connection.getOptions().originX, 30);
  api.redoGrid();
  assert.equal(connection.getOptions().horizontal, 18);
  assert.equal(connection.getOptions().originX, 30);
  assert.equal(writes.length, 1);
});

test('native grid history is local to its document and preserves another editor’s defaults', async () => {
  const first = await documentFixture(null);
  first.connection.apply({ ...first.connection.getOptions(), enabled: true, horizontal: 18, originX: 20 });
  const second = await documentFixture(null, undefined, {}, first.saved);
  second.connection.apply({ ...second.connection.getOptions(), originX: 30 });
  first.api.undoGrid();
  assert.equal(first.connection.getOptions().originX, 0);
  assert.equal(second.connection.getOptions().originX, 30);
  assert.equal(JSON.parse([...first.saved.values()][0]).originX, 30);
  first.connection.apply({ ...first.connection.getOptions(), originY: 40 });
  const reopened = await documentFixture(null, undefined, {}, first.saved);
  assert.equal(reopened.connection.getOptions().originX, 30);
  assert.equal(reopened.connection.getOptions().originY, 40);
});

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
    assert.throws(() => grid.validate({ ...grid.defaults, ...changes }), error => ['engine.grid.invalidSettings', 'engine.grid.invalidValue'].some(key => pt[error.message] === pt[key]));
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


test('grid subscribes once, reads only on change events and unregisters on destroy', async () => {
  const { connection, listeners, reads, repaints, api, setDocument } = await documentFixture({ hSpacing: 240 }, { enabled: true });
  assert.deepEqual([...listeners.keys()], ['asc_onDrawingGridChange']);
  assert.equal(reads(), 1);
  connection.getOptions();
  api.WordControl.OnRePaintAttack();
  connection.apply({ ...connection.getOptions(), originX: 20 });
  assert.equal(reads(), 1);
  const before = repaints();
  setDocument({ hSpacing: 480 });
  assert.equal(reads(), 2);
  assert.equal(repaints(), before + 1);
  assert.equal(connection.getOptions().horizontal, 24);
  connection.destroy();
  assert.equal(listeners.size, 0);
  setDocument({ hSpacing: 960 });
  assert.equal(reads(), 2);
  assert.equal(connection.getOptions().horizontal, 24);
});

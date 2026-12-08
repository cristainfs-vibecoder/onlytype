import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const sdk = new URL('../validation/sources/sdkjs/', import.meta.url);
const fix = fileURLToPath(new URL('../extensions/agent-editor/desktop-builder-sdkjs.patch', import.meta.url));

function method(context, source, start, end) {
  const offset = source.indexOf(start) + start.length;
  const finish = source.indexOf(end, offset);
  assert.ok(offset >= start.length && finish > offset, start);
  return vm.runInContext('(' + source.slice(offset, finish + end.indexOf('}') + 1) + ')', context);
}

test('Word Builder commands release the style gallery on light, empty and failed evaluations', async t => {
  const available = await readFile(new URL('common/apiBase.js', sdk), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!available) return t.skip('versioned SDK source unavailable');
  const dir = await mkdtemp(join(tmpdir(), 'onlyoffice-agent-sdk-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'common'));
  await copyFile(new URL('common/plugins.js', sdk), join(dir, 'common/plugins.js'));
  try { execFileSync('git', ['apply', '--reverse', '--check', fix], { cwd: dir, stdio: 'ignore' }); }
  catch { execFileSync('git', ['apply', fix], { cwd: dir }); }
  const plugins = await readFile(join(dir, 'common/plugins.js'), 'utf8');
  const word = await readFile(new URL('word/Editor/Document.js', sdk), 'utf8');
  const document = { TurnOffPanelStyles: 0, ChangedStyles: {} };
  let changed = false, generated = 0, preloads = 0, finalized = 0;
  const context = vm.createContext({
    console: { error() {} },
    Asc: { checkReturnCommand: () => true },
    AscCommon: {
      c_oEditorId: { Word: 1, Presentation: 2, Spreadsheet: 3 },
      History: { Is_LastPointEmpty: () => !changed, RewriteImageUrlsInLastPoint() {} },
      Check_LoadingDataBeforePrepaste(_api, fonts, images, done) {
        assert.deepEqual(fonts, { SyntheticFont: true });assert.ok('synthetic-picture' in images);
        preloads++;done();
      },
      isValidJs: () => true,
      safePluginEval(value) {
        try { return value(); } catch { return undefined; }
      },
    },
  });
  for (const name of ['LockPanelStyles', 'UnlockPanelStyles', 'UpdateStylePanel'])
    document[name] = method(context, word, `CDocument.prototype.${name} = `, '\n};');
  const api = {
    editorId: 1, isPdfEditor: () => false, WordControl: { m_oLogicDocument: document },
    GenerateStyles() { generated++; }, isLogPluginCommands: () => false, isLongAction: () => false,
    runBuilderScript(fn) { fn(); }, onEndBuilderScript(done) { finalized++;done(true); },
    _beforeEvalCommand: method(context, available, 'baseEditorsApi.prototype._beforeEvalCommand = ', '\n\t};'),
    _afterEvalCommand: method(context, available, 'baseEditorsApi.prototype._afterEvalCommand = ', '\n\t};'),
  };
  Object.assign(document, { Api: api, Get_AllImageUrls: () => ['synthetic-picture'],
    Document_Get_AllFontNames: () => ({ SyntheticFont: true }), OnEndLoadScript() {} });
  const call = method(context, plugins, 'callCommandInternal : ', '\n\t\t},');
  const manager = { api, shiftCommand() {} }, depths = [];
  for (const [recalculate, script] of [
    [false, () => 'read'], [false, () => 'read'], [false, () => 'save'],
    [true, () => 'no-op'], [true, () => { throw Error('fixture'); }],
    [true, () => { changed=true;document.ChangedStyles.example=true; }],
  ]) {
    call.call(manager, script, { recalculate });
    depths.push(document.TurnOffPanelStyles);
  }
  assert.deepEqual(depths, [0, 0, 0, 0, 0, 0]);
  assert.equal(generated, 1);
  assert.equal(preloads, 1);
  assert.equal(finalized, 6);
});

test('Desktop agent keeps group finalization but requests full postprocessing only when needed', async () => {
  const source = await readFile(new URL('../desktop/agent-plugin.js', import.meta.url), 'utf8');
  const commands = [
    ['query','read'], ['command','text.delete'], ['command','comment.add'], ['command','comment.update'],
    ['command','comment.reply'], ['command','comment.resolve'], ['command','comment.delete'],
    ['command','text.insert'], ['command','style.apply'], ['command','note.insert'],
  ];
  const jobs = commands.map(([kind,type]) => ({ kind, request:{ type }, epoch:'test', deadline:Infinity }));
  const flags=[], groups=[];
  let dispose;
  const plugin = {
    callCommand(_fn,_close,recalculate,done) { flags.push(recalculate);done({}); },
    executeMethod(name,_args,done) { groups.push(name);done(); },
  };
  const context = {
    AbortController, crypto: { randomUUID: () => 'fixture' },
    Asc: { plugin, scope:{} },
    desktopAgentConfig: { origin:'http://localhost', secret:'fixture' },
    desktopNativeEntry: () => 'nativeEntry', desktopAgentReceipt: () => ({}), nativeEntry() {},
    parent: { Asc:{ editor:{ isDocumentModified: () => true } }, AscDesktopEditor:{ LocalFileGetSourcePath: () => '/fixture.docx' } },
    addEventListener(_name,fn) { dispose=fn; },
    fetch: async url => {
      const route=url.split('/').at(-1);
      if (route==='result' && !jobs.length) dispose();
      return { ok:true, json:async()=>route==='connect'?{ editorId:'editor', epoch:'test' }:route==='poll'?jobs.shift():{} };
    },
  };
  context.window=context;
  vm.runInNewContext(source, context);
  await plugin.init();
  assert.deepEqual(flags, [false,false,false,false,false,false,false,true,true,true]);
  assert.deepEqual(groups, Array.from({length:9},()=>['StartAction','EndAction']).flat());
});

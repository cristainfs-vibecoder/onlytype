import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseTag, compareVersions, extractSdkHeader, featureSummary, selectCoreTag } from '../scripts/upstream.mjs';
import * as upstream from '../scripts/upstream.mjs';

test('release tags contain a semantic version', () => {
  assert.equal(parseTag('v10.0.0'), '10.0.0');
  assert.equal(parseTag('10.0.1'), '10.0.1');
  for (const tag of ['latest', 'v10.0', 'v10.0.0.169', 'v10.0.0-beta', 'v01.0.0'])
    assert.throws(() => parseTag(tag), /version/i);
});

test('versions compare numerically by major, minor and patch', () => {
  for (const [version, expected] of [['10.0.0', 0], ['10.0.1', -1], ['9.4.0', 1], ['10.1.0', -1], ['11.0.0', -1]]) {
    assert.equal(compareVersions('10.0.0', version), expected);
    assert.equal(compareVersions(version, '10.0.0'), -expected || 0);
  }
  assert.equal(compareVersions('10.9.0', '10.10.0'), -1);
  assert.throws(() => compareVersions('broken', '10.0.0'), /version/i);
});

test('SDK header stops at the first closing parenthesis', () => {
  const source = '/*! Copyright ONLYOFFICE\n * Version: 10.0.0 (build:169)\n */\nvar unrelated = "Version: 99.0.0 (build:1)";';
  assert.deepEqual(extractSdkHeader(source), {
    header: 'Version: 10.0.0 (build:169)', version: '10.0.0', build: '169', tag: 'v10.0.0.169',
  });
  assert.throws(() => extractSdkHeader('no header'), /header/i);
  assert.throws(() => extractSdkHeader('Version: 10.0.0 (invalid) (build:169)'), /header/i);
});

test('feature summaries reflect all checks, with failures taking precedence', () => {
  const checks = (...statuses) => statuses.map(status => ({ status }));
  assert.equal(featureSummary(checks('applies', 'unchanged')), 'fits');
  for (const status of ['fails', 'changed', 'missing']) {
    assert.equal(featureSummary(checks('applies', status)), 'needs work');
    assert.equal(featureSummary(checks('unknown', status)), 'needs work');
  }
  assert.equal(featureSummary(checks('unchanged', 'unknown')), 'unknown');
  assert.equal(featureSummary([]), 'unknown');
});

test('core tag must exist and match the SDK build and release, without guessing', () => {
  const tags = ['v10.0.0.168', 'v10.0.0.169', 'v10.0.0.170'];
  assert.equal(selectCoreTag(tags, '10.0.0', 'v10.0.0.169'), 'v10.0.0.169');
  assert.equal(selectCoreTag(tags, '10.0.0', 'v10.0.0.171'), null);
  assert.equal(selectCoreTag(tags, '10.0.1', 'v10.0.0.169'), null);
});

test('rebuild originals retain hashes but do not affect any feature', () => {
  const paths = ['Contents/Resources/editors/sdkjs/word/sdk-all.js',
    'Contents/Resources/editors/sdkjs/word/sdk-all-min.js', 'Contents/Info.plist'];
  const originals = paths.map(path => upstream.originalCheck(path, 'old', 'new'));
  for (const item of originals) {
    assert.equal(item.status, 'rebuild');
    assert.equal(item.expected, 'old');
    assert.equal(item.actual, 'new');
    assert.equal(upstream.originalCheck(item.path, 'old', 'old').status, 'unchanged');
    assert.equal(upstream.originalCheck(item.path, 'old', null).status, 'missing');
  }
  for (const name of ['agent-editor', 'contextual-indent', 'font-features', 'grid', 'header', 'hyphenation',
    'notes', 'paragraph-composer', 'style-editor', 'vertical-scroll', 'viewport-render', 'wheel-zoom', 'desktop']) {
    const patch = { path: name + '/sdk.patch', status: 'applies' };
    const checks = upstream.featureChecks(name, [patch], originals);
    assert.deepEqual(checks, [patch]);
    assert.equal(featureSummary(checks), 'fits');
  }
});

test('other originals keep their feature attribution and changed status', () => {
  const base = 'Contents/Resources/editors/web-apps/apps/';
  for (const [path, name] of [[base + 'documenteditor/main/index.html', 'header'],
    [base + 'documenteditor/main/app/controller/DocumentHolder.js', 'wheel-zoom'],
    [base + 'documenteditor/main/app/controller/ViewTab.js', 'grid'],
    [base + 'documenteditor/main/app/controller/Links.js', 'notes'],
    [base + 'common/main/lib/controller/Plugins.js', 'style-editor'],
    ['Contents/Resources/login/index.html', 'desktop']]) {
    const item = upstream.originalCheck(path, 'old', 'new');
    assert.equal(item.status, 'changed');
    assert.deepEqual(upstream.featureChecks(name, [], [item]), [item]);
    assert.equal(featureSummary(upstream.featureChecks(name, [], [item])), 'needs work');
  }
});

test('patch failure detail names an earlier failure only when one exists', () => {
  const error = { stderr: 'patch rejected\ncontext missing' };
  const applied = { path: 'first.patch', status: 'applies' };
  const first = upstream.patchFailure('second.patch', error, [applied]);
  assert.deepEqual(first, { path: 'second.patch', status: 'fails', detail: error.stderr });
  const later = upstream.patchFailure('fourth.patch', error, [applied, first, { path: 'third.patch', status: 'applies' }]);
  assert.equal(later.status, 'fails');
  assert.match(later.detail, /may follow earlier failure: second\.patch/);
  assert.ok(later.detail.startsWith(error.stderr));
});

test('clone directories separate SDK and core tags within the same work dir', () => {
  assert.equal(upstream.cloneDirectory('/work', 'sdkjs', 'v9.4.0.0'), '/work/sdkjs-v9.4.0.0');
  assert.equal(upstream.cloneDirectory('/work', 'sdkjs', 'v10.0.0.169'), '/work/sdkjs-v10.0.0.169');
  assert.equal(upstream.cloneDirectory('/work', 'core', 'v10.0.0.169'), '/work/core-v10.0.0.169');
});

test('work dir guard refuses unrelated files and accepts new, empty and marked dirs', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'onlytype-upstream-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const unrelated = join(directory, 'unrelated');
  await mkdir(unrelated);
  await writeFile(join(unrelated, 'report.md'), 'keep me');
  await assert.rejects(upstream.prepareWork(unrelated), /non-empty.*\.onlytype-upstream-work/i);
  assert.equal(await readFile(join(unrelated, 'report.md'), 'utf8'), 'keep me');
  assert.deepEqual(await readdir(unrelated), ['report.md']);
  // A directory with the marker name is not a marker file.
  await mkdir(join(unrelated, '.onlytype-upstream-work'));
  await assert.rejects(upstream.prepareWork(unrelated), /non-empty/i);
  for (const name of ['new', 'empty']) {
    const work = join(directory, name);
    if (name === 'empty') await mkdir(work);
    await upstream.prepareWork(work);
    assert.deepEqual(await readdir(work), ['.onlytype-upstream-work']);
    await writeFile(join(work, 'report.md'), 'old report');
    await upstream.prepareWork(work);
    assert.equal(await readFile(join(work, 'report.md'), 'utf8'), 'old report');
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTag, compareVersions, extractSdkHeader, featureSummary, selectCoreTag } from '../scripts/upstream.mjs';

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

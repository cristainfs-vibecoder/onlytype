import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const installer = await readFile(new URL('../desktop/installer-user.mjs', import.meta.url), 'utf8');
const apply = await readFile(new URL('../desktop/apply.mjs', import.meta.url), 'utf8');
const keys = ['SUEnableAutomaticChecks', 'SUAutomaticallyUpdate'];
const policies = {
  installer: installer.split('{ preferences = ')[1].split('\n} } = {})')[0] + '\n}',
  test: 'async () => {' + apply.slice(apply.indexOf('    // Seed Sparkle'), apply.indexOf('\n  }\n  console.log')) + '\n}',
};
for (const [name, source] of Object.entries(policies)) {
  const policy = run => vm.runInNewContext('(' + source + ')', { run, pin: { testBundleId: 'test.id' } });
  test(name + ' seeds only absent Sparkle keys and preserves choices on reinstall', async () => {
    for (const initial of [{}, { SUEnableAutomaticChecks: '1' }, { SUAutomaticallyUpdate: '0' }, { SUEnableAutomaticChecks: '1', SUAutomaticallyUpdate: '1' }]) {
      const values = new Map(Object.entries(initial));
      values.set('asc_user_ui_lang', 'fr');
      values.set('asc_user_ui_theme', 'theme-light');
      const run = async (_command, [action, domain, key, type, value]) => {
        assert.equal(domain, name === 'installer' ? '/fixture/user.plist' : 'test.id');
        if (action === 'read') {
          if (!values.has(key)) throw Object.assign(Error('absent'), { code: 1 });
          return { stdout: values.get(key) };
        }
        assert.equal(action, 'write');
        assert.equal(type, '-bool');
        values.set(key, value === 'true' ? '1' : '0');
      };
      await policy(run)('/fixture/user.plist');
      for (const key of keys) assert.equal(values.get(key), initial[key] ?? '0');
      assert.equal(values.get('asc_user_ui_lang'), 'fr');
      assert.equal(values.get('asc_user_ui_theme'), 'theme-light');
      for (const key of keys) values.set(key, '1');
      await policy(run)('/fixture/user.plist');
      for (const key of keys) assert.equal(values.get(key), '1');
      if (name === 'test') assert.equal(values.get('moveToApplicationsFolderAlertSuppress'), '1');
    }
  });
  test(name + ' propagates defaults read errors other than absent keys', async () => {
    const failure = Object.assign(Error('denied'), { code: 2 });
    await assert.rejects(policy(async () => { throw failure; })('/fixture/user.plist'), error => error === failure);
  });
}

test('test verification accepts user-enabled automatic updates without reading preferences', async () => {
  const source = apply.split("if (mode === 'verify') {")[1].split("  } else if (mode === 'restore')")[0];
  const noop = async () => {};
  await vm.runInNewContext('(async () => {' + source + '})()', {
    digest: value => value, currentInfo: 'isolated', isolatedInfo: 'isolated',
    app: '/fixture/app', backup: '/fixture/backup', nativeBackup: '/fixture/native', agentBackup: '/fixture/agent',
    verifyFiles: noop, verifyNative: noop, verifySignature: noop, optional: async () => null,
    join: (...parts) => parts.join('/'),
    run: async () => { throw Error('Verification must not inspect user preferences'); },
  });
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isolateInfo } from '../desktop/identity.mjs';
import { digest } from '../desktop/files.mjs';

test('identity transformation accepts only the pinned original version and exact identifier', () => {
  const original = Buffer.from('<key>CFBundleIdentifier</key>\n\t<string>official.id</string>\n<key>CFBundleVersion</key><string>564</string>');
  const pin = { bundleId: 'official.id', testBundleId: 'test.id', originals: { 'Contents/Info.plist': digest(original) } };
  assert.match(isolateInfo(original, pin).toString(), /<string>test.id<\/string>/);
  assert.throws(() => isolateInfo(Buffer.from(original.toString().replace('564', '565')), pin), /Unknown/);
  assert.throws(() => isolateInfo(original, { ...pin, bundleId: 'wrong.id' }), /anchor/);
});

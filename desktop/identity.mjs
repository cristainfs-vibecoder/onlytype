import { digest } from './files.mjs';

export function isolateInfo(original, pin) {
  if (digest(original) !== pin.originals['Contents/Info.plist']) throw Error('Unknown original application version or metadata');
  const anchor = `<key>CFBundleIdentifier</key>\n\t<string>${pin.bundleId}</string>`;
  const text = original.toString();
  if (text.split(anchor).length !== 2) throw Error('Unknown bundle identifier anchor');
  return Buffer.from(text.replace(anchor, `<key>CFBundleIdentifier</key>\n\t<string>${pin.testBundleId}</string>`));
}

const components = '/var/www/onlyoffice/documentserver/web-apps/apps/common/main/lib/component';
const expected = [
  ['ComboBoxFonts.js', 'd8c9760c2dfb94e9c9f7940728e1c638a28826cf8093b7284cb6eb4761f2dcc7'],
  ['ComboBox.js', 'b952929bcd822a394df0ebf3122600281787050ec8ad4b5357584be07fa1c820']
];

// nginx can serve the precompressed variant. Check both representations.
export async function nativeFontPickerSupported(docker, container) {
  try {
    const { stdout } = await docker('exec', container, 'sh', '-ec',
      'cd "$1"; shift; for file do sha256sum "$file"; gzip -t "$file.gz"; gzip -cd "$file.gz" | sha256sum; done',
      'native-font-picker', components, ...expected.map(([file]) => file));
    const hashes = stdout.toString().trim().split('\n').map(line => line.split(/\s/)[0]);
    return hashes.length === expected.length * 2 &&
      expected.every(([, hash], i) => hashes[2 * i] === hash && hashes[2 * i + 1] === hash);
  } catch {
    return false;
  }
}

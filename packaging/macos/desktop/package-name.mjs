import { readFile } from 'node:fs/promises';

// The public release name and installer version come from package.json.
export const { version } = JSON.parse(await readFile(new URL('../../../package.json', import.meta.url), 'utf8'));
export const packageName = `OnlyType-${version}-mac-arm64.pkg`;

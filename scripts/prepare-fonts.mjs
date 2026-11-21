import { FontSync } from '../server/fonts.mjs';
import { layout } from '../server/paths.mjs';
import { join } from 'node:path';
const fonts = new FontSync({ root: join(layout.dataRoot, 'mac-fonts') });
await fonts.ensure();
console.log(JSON.stringify({ ready: true }));

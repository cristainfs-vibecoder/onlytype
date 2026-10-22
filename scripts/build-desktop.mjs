import { resolve } from 'node:path';
import { buildDesktop } from './desktop-bundle.mjs';

console.log(await buildDesktop(process.argv[2] ? { output: resolve(process.argv[2]) } : {}));

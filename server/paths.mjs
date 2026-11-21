import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve, join, isAbsolute, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const contains = (parent, child) => { const path = relative(parent, child); return path === '' || path !== '..' && !path.startsWith('../') && !isAbsolute(path); };
export function resolvePaths({ codeRoot, flavor, home = homedir(), dataRoot, cacheRoot, helpersRoot, engineAssetsRoot, volumePrefix, packaged = codeRoot?.endsWith('/Contents/Resources/app') } = {}) {
  if (!['production', 'test'].includes(flavor)) throw Error('Identidade explícita de instância obrigatória.');
  if (flavor === 'production' && !packaged) throw Error('Produção exige uma instalação empacotada.');
  for (const path of [codeRoot, home, dataRoot, cacheRoot, helpersRoot, engineAssetsRoot].filter(p => p !== undefined)) {
    if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0') || path.split('/').includes('..')) throw Error('Raiz absoluta inválida.');
  }
  codeRoot = resolve(codeRoot);
  const name = flavor === 'test' ? 'OnlyOffice Test' : 'OnlyOffice';
  dataRoot = resolve(dataRoot || (packaged ? join(home, 'Library/Application Support', name) : join(codeRoot, 'data')));
  cacheRoot = resolve(cacheRoot || join(home, 'Library/Caches', name));
  if (contains(dataRoot, cacheRoot) || contains(cacheRoot, dataRoot)) throw Error('Dados e cache precisam de raízes separadas.');
  if (packaged && (contains(codeRoot, dataRoot) || contains(codeRoot, cacheRoot))) throw Error('O bundle deve permanecer imutável.');
  if (flavor === 'test' && [dataRoot, cacheRoot].some(p => /^\/Applications\/OnlyOffice\/data(?:\/|$)/i.test(p) || /\/Library\/(Application Support|Caches)\/OnlyOffice(?:\/|$)/i.test(p))) throw Error('Testes não podem usar dados de produção.');
  volumePrefix ||= flavor === 'test' ? 'onlyoffice-desktop-test' : 'onlyoffice';
  if (flavor === 'test' ? !/^onlyoffice-desktop-test(?:-[a-z0-9-]+)?$/.test(volumePrefix) : volumePrefix !== 'onlyoffice') throw Error('Identidade de volumes inválida.');
  const bridgePort = flavor === 'test' ? 4351 : 4319, enginePort = flavor === 'test' ? 8102 : 80;
  return Object.freeze({ volumePrefix, dockerEndpoint: 'unix://' + join(home, '.colima/onlyoffice/docker.sock'), codeRoot, flavor, packaged, dataRoot, cacheRoot,
    environmentFile: join(packaged ? dataRoot : codeRoot, '.env'),
    helpersRoot: resolve(helpersRoot || (packaged ? join(codeRoot, '../../Helpers') : join(codeRoot, 'bin'))),
    engineAssetsRoot: resolve(engineAssetsRoot || (packaged ? join(dirname(codeRoot), 'engine') : join(codeRoot, 'validation/engine-built'))),
    container: flavor === 'test' ? 'onlyoffice-desktop-test' : 'onlyoffice-local', context: 'colima-onlyoffice',
    bridgePort, enginePort, bridgeOrigin: `http://localhost:${bridgePort}`, engineOrigin: `http://localhost:${enginePort}`,
    desktopName: flavor === 'test' ? 'OnlyOffice - Teste' : 'OnlyOffice',
    desktopBundleId: 'local.onlyoffice.desktop' + (flavor === 'test' ? '.test' : ''),
    filesBundleId: 'local.onlyoffice.files' + (flavor === 'test' ? '.test' : ''),
    healthIdentity: flavor === 'test' ? 'onlyoffice-desktop-test-files' : 'onlyoffice-local-files' });
}
const codeRoot = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
let configuration;
try { configuration = JSON.parse(readFileSync(join(codeRoot, 'packaging-layout.json'), 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; configuration = { flavor: 'test', packaged: false }; }
export const layout = resolvePaths({ codeRoot, ...configuration,
  ...(process.env.ONLYOFFICE_FLAVOR ? { flavor: process.env.ONLYOFFICE_FLAVOR } : {}),
  ...(process.env.ONLYOFFICE_DATA ? { dataRoot: process.env.ONLYOFFICE_DATA } : {}),
  ...(process.env.ONLYOFFICE_VOLUME_PREFIX ? { volumePrefix: process.env.ONLYOFFICE_VOLUME_PREFIX } : {}),
  ...(process.env.ONLYOFFICE_CACHE ? { cacheRoot: process.env.ONLYOFFICE_CACHE } : {}) });

// Source checkouts share one test engine; their journals must belong to that instance.
export function assertEngineRoot(paths = layout, { testRoot = process.env.ONLYOFFICE_TEST_ROOT || join(homedir(), 'Developer/Aplicativos/ONLYOFFICE-testes/app') } = {}) {
  const canonical = root => {
    try { return realpathSync(root); } catch (error) { if (error.code !== 'ENOENT') throw error; return resolve(root); }
  };
  if (!paths.packaged && paths.flavor === 'test' && (!isAbsolute(testRoot) || canonical(paths.codeRoot) !== canonical(testRoot))) {
    throw Error('Use a instância única de testes (ONLYOFFICE_TEST_ROOT); este checkout não pode operar o motor compartilhado.');
  }
}

export function readEngineImage(paths = layout) {
  return paths.flavor === 'test' ? 'sha256:6745ad6e9b9fcd87d2437b47fc55e00d59b92e42faa6b42be50f26fc4dad8e88'
    : readFileSync(join(paths.codeRoot, 'image.txt'), 'utf8').trim();
}

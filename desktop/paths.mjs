import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
// root is a deployment root, never an implicit test workspace.
export function desktopPaths({ root = '/', home = homedir() } = {}) {
  root = resolve(root);
  const data = join(root, 'Library/Application Support/ONLYOFFICE Camada');
  return { app: join(root, 'Applications/ONLYOFFICE.app'), data,
    userData: join(home, 'Library/Application Support/ONLYOFFICE Camada'),
    build: join(root, 'build-desktop'), test: join(root, 'desktop-test') };
}

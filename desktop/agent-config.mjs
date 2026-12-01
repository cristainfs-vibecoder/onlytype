import { desktopPaths } from './paths.mjs';
import { isAbsolute } from 'node:path';
export function desktopConfig(env=process.env) {
  const port=Number(env.ONLYOFFICE_DESKTOP_PORT||47617);
  const data=env.ONLYOFFICE_DATA||desktopPaths().userData;
  const app=env.ONLYOFFICE_DESKTOP_APP||desktopPaths().app;
  const idle=Number(env.ONLYOFFICE_DESKTOP_IDLE_MS||300000);
  if(!Number.isInteger(port)||port<1024||port>65535||!isAbsolute(data)||!isAbsolute(app)||!Number.isFinite(idle)||idle<1000)throw Error('Invalid desktop bridge configuration');
  return {port,data,app,idle,builder:env.ONLYOFFICE_BUILDER,filesHelper:env.ONLYOFFICE_FILES_HELPER,origin:`http://127.0.0.1:${port}`};
}

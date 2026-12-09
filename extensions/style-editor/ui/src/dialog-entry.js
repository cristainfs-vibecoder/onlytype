import { whenTranslated } from './shared/i18n/index.js';
const translated = whenTranslated();
Asc.plugin.init = async () => {
  await translated;
  const { init } = await import('./App.jsx');
  await init();
};

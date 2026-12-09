import { whenTranslated } from './shared/i18n/index.js';
const translated = whenTranslated();
let pendingStyle;
Asc.plugin.event_onAdvancedEditStyle = name => { pendingStyle = name; };
Asc.plugin.init = async () => {
  await translated;
  const { init } = await import('./StylePanel.jsx');
  init();
  if (pendingStyle) Asc.plugin.event_onAdvancedEditStyle(pendingStyle);
};

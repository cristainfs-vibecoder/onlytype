import { wordPreferences, seedPreferences as seed } from '../extensions/header/patch.mjs';
export const preferences = { ...wordPreferences, 'de-settings-zoom': '-2' };
export const seedPreferences = storage => seed(storage, preferences);

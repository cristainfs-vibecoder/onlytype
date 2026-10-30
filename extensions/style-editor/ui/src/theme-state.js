// PluginWindow receives its theme before React mounts; it may have no URL fallback.
export const editorThemeType = (theme, fallback) => (theme?.type ?? theme?.Type ?? fallback) === 'light' ? 'light' : 'dark';

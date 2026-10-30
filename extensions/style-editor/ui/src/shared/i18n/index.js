export const getUILanguage = () => 'pt-BR';
export const useUILanguage = getUILanguage;
export const t = (text, values = []) => text.replace(/\{(\d+)\}/g, (match, index) => values[index] ?? match);

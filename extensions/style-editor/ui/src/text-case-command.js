export const textCaseOptions = [
  { value: 'SentenceCase', label: 'Início de frase' },
  { value: 'LowerCase', label: 'minúsculas' },
  { value: 'UpperCase', label: 'MAIÚSCULAS' },
  { value: 'CapitalizeWords', label: 'Iniciais Maiúsculas' },
  { value: 'ToggleCase', label: 'aLTERNAR cAIXA' },
];

// Reuse the installed SDK command and its selection, locks and history.
export function changeSelectedTextCase(host, value) {
  const type = host.Asc?.c_oAscChangeTextCaseType?.[value];
  if (!textCaseOptions.some(option => option.value === value) || !Number.isInteger(type) || typeof host.editor?.asc_ChangeTextCase !== 'function') throw Error('A transformação de texto não está disponível.');
  host.editor.asc_ChangeTextCase(type);
}

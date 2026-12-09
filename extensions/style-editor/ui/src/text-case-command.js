import { t } from './shared/i18n/index.js';
export const textCaseOptions = [
  { value: 'SentenceCase', label: t('editor.case.sentence') },
  { value: 'LowerCase', label: t('editor.case.lower') },
  { value: 'UpperCase', label: t('editor.case.upper') },
  { value: 'CapitalizeWords', label: t('editor.case.title') },
  { value: 'ToggleCase', label: t('editor.case.toggle') },
];

// Reuse the installed SDK command and its selection, locks and history.
export function changeSelectedTextCase(host, value) {
  const type = host.Asc?.c_oAscChangeTextCaseType?.[value];
  if (!textCaseOptions.some(option => option.value === value) || !Number.isInteger(type) || typeof host.editor?.asc_ChangeTextCase !== 'function') throw Error(t('errors.textCaseUnavailable'));
  host.editor.asc_ChangeTextCase(type);
}

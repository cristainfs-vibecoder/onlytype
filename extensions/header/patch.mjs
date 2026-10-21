export const version = '10.0.0-169';
export const hashes = {
  html: 'b33ed101b28245abc6213ee8ffcc47a9889656cf77d36227cf25429155d0ecbe',
  header: '645add8254358f7fe6e11b19e30ca54542d5cc95fa864d0f8c15708f6717a262'
};

export function patchHeader(source) {
  const anchor = '</head>';
  if (source.split(anchor).length !== 2) throw new Error('Cabeçalho incompatível; nenhuma adaptação aproximada foi aplicada.');
  // Preserve the occupied space so the native search control does not move.
  return source.replace(anchor, `<style id="onlyoffice-local-header">
[data-layout-name="header-editMode"],
[data-layout-name="header-user"],
#slot-btn-back { visibility: hidden !important; }
</style>
${anchor}`);
}

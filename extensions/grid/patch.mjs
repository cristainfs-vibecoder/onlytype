export const version = '10.0.0-169';
export const hashes = {
  controller: '0bde609a666d5c47c0da749312664f9a58c70032a97c40f0d727b43d842f8688',
  sdk: '1367619eca9d6348997ab46b67ee18d5389028af78832b12b43b656259e3d25c',
  sdkMin: 'e47811041aa5c3470fc5c0920104ba94e93f47f9658d4547847b2fed0ed3e2a5'
};

export function patchController(source, runtime) {
  function replaceOnce(anchor, replacement) {
    if (source.split(anchor).length !== 2) throw new Error('Interface incompatível; nenhuma adaptação aproximada foi aplicada.');
    source = source.replace(anchor, replacement);
  }
  replaceOnce("    'core',", "    'core',\n    'common/main/lib/component/Window',");
  replaceOnce('    DE.Controllers.ViewTab =', `${runtime}\n    DE.Controllers.ViewTab =`);
  replaceOnce('        onDocumentReady: function() {', '        onDocumentReady: function() {\n            window.OnlyofficeLocalGrid.install(this);');
  return source;
}

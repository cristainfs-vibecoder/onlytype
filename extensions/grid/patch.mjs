export const version = '10.0.0-169';
export const hashes = {
  controller: '0bde609a666d5c47c0da749312664f9a58c70032a97c40f0d727b43d842f8688',
  sdk: '1367619eca9d6348997ab46b67ee18d5389028af78832b12b43b656259e3d25c',
  sdkMin: 'e47811041aa5c3470fc5c0920104ba94e93f47f9658d4547847b2fed0ed3e2a5',
  sdkMaintainedPrevious: 'e3e7f5fe7242bd70aab5d6a7a9987d2d83c30ea6360b12a3f0d13fc8e903bde2',
  sdkMaintained: '507d344cbfccf14671884d0f16c20330e36528a10309b11c5c3a8a32efeeba93',
  sdkMinMaintained: '03701f34c825b771921f7f2b5f7ae374c29128aea3a00ad7739f996c202a11c5'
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

export const version = '10.0.0-169';
export const hashes = {
  controller: '0bde609a666d5c47c0da749312664f9a58c70032a97c40f0d727b43d842f8688',
  sdk: '1367619eca9d6348997ab46b67ee18d5389028af78832b12b43b656259e3d25c',
  sdkMin: 'e47811041aa5c3470fc5c0920104ba94e93f47f9658d4547847b2fed0ed3e2a5',
  sdkMaintainedPrevious: 'e3e7f5fe7242bd70aab5d6a7a9987d2d83c30ea6360b12a3f0d13fc8e903bde2',
  sdkMaintained: '507d344cbfccf14671884d0f16c20330e36528a10309b11c5c3a8a32efeeba93',
  sdkParagraphComposer: 'cb24fd26473e756e8cca9932ee20aa9a9e6c6a2d97a993bd4f1f47d85650ad20',
  sdkMinParagraphComposer: '2207c59e14c66099dd6d079ff38d6ae7f2589a90aa592da4b7697fa51004bd0b',
  sdkStyleHyphenation: '846bdc127d66b511e728c9e39c0cfd9eb067736e3d5b53acfe8712acdfc1844f',
  sdkMinStyleHyphenation: '2207c59e14c66099dd6d079ff38d6ae7f2589a90aa592da4b7697fa51004bd0b',
  sdkContextualSpacing: '473f37d9ae757f3c4785ef02415d536431c3f0a9ef26bfdfbf8b960debc6c360',
  sdkMinContextualSpacing: '2e8b0e214901721379047d3c05648fc42285ee34349bee6dae74beaaa51fab57',
  sdkFontFeaturesPrevious: '68b55c42511b9b6c10fc55a4aec72ce4eedec0c75730d61a864a3876e170d072',
  sdkFontFeatures: '569f70364f7e6592ab6f8b5b1c9189f35a63433175a00612e36ab924b4a7a13a',
  sdkMinFontFeatures: '75139bbdaf16a973dceed28bd4e893cae0dd4e8e99e5daa5b4853deb28f23b82',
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

export const version = '10.0.0-169';
export const hashes = {
  controller: '0bde609a666d5c47c0da749312664f9a58c70032a97c40f0d727b43d842f8688',
  sdk: '1367619eca9d6348997ab46b67ee18d5389028af78832b12b43b656259e3d25c',
  sdkMin: 'e47811041aa5c3470fc5c0920104ba94e93f47f9658d4547847b2fed0ed3e2a5',
  sdkMaintainedPrevious: 'e3e7f5fe7242bd70aab5d6a7a9987d2d83c30ea6360b12a3f0d13fc8e903bde2',
  sdkMaintained: '507d344cbfccf14671884d0f16c20330e36528a10309b11c5c3a8a32efeeba93',
  sdkParagraphComposer: '67e574ae28e5fbc0e9b9427e1ef04f9dad378bd54f9c6c2b1daf91ee16026e5d',
  sdkGlyphPhasePrevious: '71814f19fab8890355b3992f14987b1e4bbafdc3c5d5cc00f154d3d9397687cf',
  sdkGlyphPhase: '425cfb706515ef400710907e885360574cd47fd71bbd6d3f2f6b7088e10ee7ab',
  sdkMinGlyphPhase: '2207c59e14c66099dd6d079ff38d6ae7f2589a90aa592da4b7697fa51004bd0b',
  sdkMinParagraphComposer: '2207c59e14c66099dd6d079ff38d6ae7f2589a90aa592da4b7697fa51004bd0b',
  sdkStyleHyphenation: '846bdc127d66b511e728c9e39c0cfd9eb067736e3d5b53acfe8712acdfc1844f',
  sdkMinStyleHyphenation: '2207c59e14c66099dd6d079ff38d6ae7f2589a90aa592da4b7697fa51004bd0b',
  sdkContextualSpacing: '473f37d9ae757f3c4785ef02415d536431c3f0a9ef26bfdfbf8b960debc6c360',
  sdkMinContextualSpacing: '2e8b0e214901721379047d3c05648fc42285ee34349bee6dae74beaaa51fab57',
  sdkLastLineAdjustment: 'bcf016d5bcc901eabf25fa8ad414b0b43e9f578cbc8b9fda48a85253db53d778',
  sdkLastLineTyping: 'b4b70068035fee9cdac5d26fe53cc53c5d9a5d388984f3b6faa150cf052a329b',
  sdkStyleComposition: 'b86d1b1496da078bc0cbb79db363fec9e1d29b4d339af2ae93ac49438149c4be',
  sdkViewportRender: 'b82865431d3e6753de5a3e14b7866aead9e925b91b75b1ac620d2507ca09a3f9',
  sdkMacScroll: '1ba2c41d93eb9d3682bdc57a6e2b6e54ae291b7e6f812b0947e57b151bf68940',
  sdkMirrorMargins: 'c161002346d978fc18f56708772f1fc576a89f3a8327bbeb3ea290772cc59070',
  sdkLastLineFlow: '640b8907f49d81661e15352bb0c44984db9f2591b97a150df3e4edf843b13b81',
  sdkLastLineNotes: '3c010a91a1fcc361e64d17bb9aee3f16328be8ee8615d181c16dcc01383816fb',
  sdkLastLineNotesCombined: 'd3f1916b29d459652ec59202ffc780aad7473aea02540b0c14f2ad8d9823475b',
  sdkComposerWidth: '3b99a35ec77e092634a25158e1ad35c4f9f554e9ceb86269b841265a776ddc5f',
  sdkCoeditingNotesAndStyles: '9f2004b5373e0d37e9a5042dd2ff47478707aa11717a21e13dd5ff7d876706d5',
  sdkGlossaryProperties: '634fac9193b71d0d8473742c45028a64f7d513177c27cce6daef8440d994675a',
  sdkTableStyleWidth: '965cfc174faa64af321a2a528e8733447050a8b6915125a2535de7d91ca9f6ff',
  sdkTableStylePages: 'da7cce43d09e73ed8e498256d9f8b6c071f224dff965b3c3223784cb48c96049',
  sdkTableStyleGrid: 'c8d3753aad9774d937da354a86ffa13797428095ce830214b5fcf4722be24bcf',
  sdkLastLineContent: '4f2606e5ef4bb86f7ccd83055fcbe427c992a6944dab73cd5cc18973685f6c68',
  sdkDrawingGrid: '04ea6c45b23f5201946ef43a79bca60e4f72bb5b7a62f496763b548526642737',
  sdkMinDrawingGrid: '30eecb41ce63650b5dae973500b2c38b010d4562100d48de23c7578f70f40ba2',
  sdkMinLastLineAdjustment: '2207c59e14c66099dd6d079ff38d6ae7f2589a90aa592da4b7697fa51004bd0b',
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

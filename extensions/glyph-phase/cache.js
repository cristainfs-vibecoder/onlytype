// Native WKWebView can exhaust remote surfaces while copying glyph masks.
var isMacDesktop = AscCommon.AscBrowser.isMacOs &&
    !!window.webkit?.messageHandlers?.desktopReady;

// Bounded raster variants only. Font-owned metrics/shaping caches stay native.
var phaseRasters = new Map(), phaseBytes = 0;
var phaseStats = { hits: 0, misses: 0, rejected: 0, evictions: 0 };
function dropPhase(key) {
    var value = phaseRasters.get(key);
    if (!value) return;
    phaseRasters.delete(key); phaseBytes -= value.bytes;
    if (value.bitmap && value.bitmap.oGlyphData.RasterData) value.bitmap.Free();
}
function clearPhaseFont(font) {
    phaseRasters.forEach(function(value, key) { if (value.font === font) dropPhase(key); });
}
function phaseBitmap(font, base, code, px, py) {
    var key = base; // native base entry already identifies face/size/DPI/matrix/mode/GID.
    var variants = base.phaseKeys || (base.phaseKeys = []);
    var index = py * 4 + px;
    key = variants[index] || (variants[index] = {});
    var value = phaseRasters.get(key);
    if (value) { phaseStats.hits++; return value.bitmap; }
    phaseStats.misses++;
    var raster = font.CacheGlyph(code, true, false, undefined, undefined, undefined, false, px * 16, py * 16);
    if (!raster || !raster.phaseApplied || !raster.oBitmap) { phaseStats.rejected++; return null; }
    var bitmap = raster.oBitmap, bytes = bitmap.nWidth * bitmap.nHeight * 4;
    if (bytes > 8388608) { if (bitmap.oGlyphData.RasterData) bitmap.Free(); return null; }
    while (phaseRasters.size >= 1024 || phaseBytes + bytes > 8388608) {
        dropPhase(phaseRasters.keys().next().value); phaseStats.evictions++;
    }
    phaseRasters.set(key, {font:font, bitmap:bitmap, bytes:bytes}); phaseBytes += bytes;
    return bitmap;
}
AscFonts.GlyphPhaseExperiment = {
    enabled: !isMacDesktop,
    stats: function() { return {hits:phaseStats.hits,misses:phaseStats.misses,rejected:phaseStats.rejected,evictions:phaseStats.evictions,entries:phaseRasters.size,bytes:phaseBytes}; },
    clear: function() { Array.from(phaseRasters.keys()).forEach(dropPhase); }
};

/* Test-only bridge. Reuses the loaded face and FreeType's outline translation.
 * ABI pinned to fonts.wasm SHA256 6b271072...4482 (wasm32; headers from FreeType 2.10.4).
 * No font parser, shaping, allocator or rasterizer is instantiated here. */
#include <ft2build.h>
#include FT_FREETYPE_H
#include FT_OUTLINE_H
int phase_translate(FT_Face face, int units, int glyphs, int dx, int dy) {
    if (!face || face->units_per_EM != units || face->num_glyphs != glyphs ||
        !face->glyph || face->glyph->face != face ||
        face->glyph->format != FT_GLYPH_FORMAT_OUTLINE ||
        dx < 0 || dx > 48 || dy < 0 || dy > 48) return 0;
    FT_Outline_Translate(&face->glyph->outline, dx, -dy);
    return 1;
}

#include <ft2build.h>
#include FT_FREETYPE_H
#include <hb.h>
#include <hb-ft.h>
#include <hb-ot.h>
#include <cstdlib>
#include <cstring>
#include <vector>

// Optional browser shaping uses the same pinned FreeType/HarfBuzz sources as
// the native engine. Glyph painting, text clusters and document layout stay in SDK.
struct OpenTypeFont { FT_Face face; hb_font_t* font; unsigned char* memory; };
static FT_Library library = nullptr;

extern "C" OpenTypeFont* ot_create_font(unsigned char* memory, unsigned int length, int index)
{
    if (!library && FT_Init_FreeType(&library)) return nullptr;
    FT_Face face = nullptr;
    if (FT_New_Memory_Face(library, memory, length, index, &face)) return nullptr;
    FT_Set_Char_Size(face, 0, 576 * 64, 72, 72);
    hb_font_t* font = hb_ft_font_create_referenced(face);
    hb_ft_font_set_funcs(font);
    return new OpenTypeFont { face, font, memory };
}

extern "C" void ot_destroy_font(OpenTypeFont* font)
{
    if (!font) return;
    hb_font_destroy(font->font);
    FT_Done_Face(font->face);
    free(font->memory);
    delete font;
}

static void write32(unsigned char*& target, unsigned int value)
{
    for (int i = 0; i < 4; ++i) *target++ = (value >> (8 * i)) & 255;
}

extern "C" unsigned char* ot_shape(OpenTypeFont* font, const char* text, unsigned int length,
                                  unsigned int flags, unsigned int script, unsigned int direction,
                                  const char* language, const char* settings)
{
    if (!font || !settings || strlen(settings) > 4096) return nullptr;
    std::vector<hb_feature_t> features;
    hb_tag_t tags[] = { HB_TAG('l','i','g','a'), HB_TAG('c','l','i','g'), HB_TAG('h','l','i','g'), HB_TAG('d','l','i','g'), HB_TAG('k','e','r','n') };
    if (script == HB_SCRIPT_ARABIC || script == HB_SCRIPT_SYRIAC) flags |= 1;
    for (unsigned int i = 0; i < 5; ++i)
        features.push_back({ tags[i], (flags >> i) & 1, HB_FEATURE_GLOBAL_START, HB_FEATURE_GLOBAL_END });
    const char* pos = settings;
    while (*pos) {
        const char* end = strchr(pos, ';');
        if (!end) end = pos + strlen(pos);
        hb_feature_t feature;
        if (features.size() >= 133 || !hb_feature_from_string(pos, end - pos, &feature)) return nullptr;
        features.push_back(feature);
        pos = *end ? end + 1 : end;
    }
    hb_buffer_t* buffer = hb_buffer_create();
    hb_buffer_set_direction(buffer, static_cast<hb_direction_t>(direction));
    hb_buffer_set_script(buffer, static_cast<hb_script_t>(script));
    hb_buffer_set_language(buffer, hb_language_from_string(language, -1));
    hb_buffer_set_cluster_level(buffer, HB_BUFFER_CLUSTER_LEVEL_MONOTONE_GRAPHEMES);
    hb_buffer_add_utf8(buffer, text, length, 0, length);
    hb_buffer_guess_segment_properties(buffer);
    hb_shape(font->font, buffer, features.data(), features.size());
    unsigned int count = 0;
    const auto* info = hb_buffer_get_glyph_infos(buffer, &count);
    const auto* positions = hb_buffer_get_glyph_positions(buffer, &count);
    const unsigned int size = 4 + count * 26;
    unsigned char* result = static_cast<unsigned char*>(malloc(size));
    if (!result) { hb_buffer_destroy(buffer); return nullptr; }
    unsigned char* output = result;
    write32(output, size);
    for (unsigned int i = 0; i < count; ++i) {
        *output++ = hb_ot_layout_get_glyph_class(hb_font_get_face(font->font), info[i].codepoint);
        *output++ = hb_glyph_info_get_glyph_flags(&info[i]);
        write32(output, info[i].codepoint); write32(output, info[i].cluster);
        write32(output, positions[i].x_advance); write32(output, positions[i].y_advance);
        write32(output, positions[i].x_offset); write32(output, positions[i].y_offset);
    }
    hb_buffer_destroy(buffer);
    return result;
}

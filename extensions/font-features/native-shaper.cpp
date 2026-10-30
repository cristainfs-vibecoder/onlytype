#include "DesktopEditor/fontengine/TextShaper.h"
#include <hb.h>
#include <hb-ot.h>
#include <dlfcn.h>
#include <cstring>
#include <vector>

// Version-gated extension of the existing exported native shaping entry point.
// The original engine owns FT_Face and hb_font_t. Defaults delegate unchanged.
namespace NSShaper {
typedef void (*OriginalShape)(void*, void*&, char*, unsigned int, unsigned int, unsigned int, void*, CExternalPointer*, bool);
static OriginalShape originalShape()
{
    static auto function = reinterpret_cast<OriginalShape>(dlsym(RTLD_NEXT, "_ZN8NSShaper12HB_ShapeTextEPvRS0_PcjjjS0_PNS_16CExternalPointerEb"));
    return function;
}
static void put32(unsigned char*& data, unsigned int value)
{
    for (int i = 0; i < 4; ++i) *data++ = (value >> (i * 8)) & 255;
}
__attribute__((visibility("default")))
void HB_ShapeText(void* face, void*& font, char* text, unsigned int flags, unsigned int script,
                  unsigned int direction, void* language, CExternalPointer* result, bool js)
{
    const auto original = originalShape();
    if (!original) return;
    if (!(flags & 0x80000000u)) {
        original(face, font, text, flags, script, direction, language, result, js);
        return;
    }
    const char* end = strchr(text, '\n');
    if (!end || end - text > 4096) return;
    std::vector<hb_feature_t> features;
    hb_tag_t tags[] = { HB_TAG('l','i','g','a'), HB_TAG('c','l','i','g'), HB_TAG('h','l','i','g'), HB_TAG('d','l','i','g'), HB_TAG('k','e','r','n') };
    if (script == HB_SCRIPT_ARABIC || script == HB_SCRIPT_SYRIAC) flags |= 1;
    for (unsigned int i = 0; i < 5; ++i)
        features.push_back({ tags[i], (flags >> i) & 1, HB_FEATURE_GLOBAL_START, HB_FEATURE_GLOBAL_END });
    const char* pos = text;
    while (pos < end) {
        const char* next = static_cast<const char*>(memchr(pos, ';', end - pos));
        if (!next) next = end;
        hb_feature_t feature;
        if (features.size() >= 133 || !hb_feature_from_string(pos, next - pos, &feature)) return;
        features.push_back(feature);
        pos = next < end ? next + 1 : end;
    }
    if (!font) {
        CExternalPointer bootstrap;
        char empty[] = "";
        original(face, font, empty, flags & 31u, script, direction, language, &bootstrap, js);
        bootstrap.Free();
        if (!font) return;
    }
    auto nativeFont = static_cast<hb_font_t*>(font);
    hb_buffer_t* buffer = hb_buffer_create();
    hb_buffer_set_direction(buffer, static_cast<hb_direction_t>(direction));
    hb_buffer_set_script(buffer, static_cast<hb_script_t>(script));
    hb_buffer_set_language(buffer, static_cast<hb_language_t>(language));
    hb_buffer_set_cluster_level(buffer, HB_BUFFER_CLUSTER_LEVEL_MONOTONE_GRAPHEMES);
    hb_buffer_add_utf8(buffer, end + 1, -1, 0, -1);
    hb_buffer_guess_segment_properties(buffer);
    hb_shape(nativeFont, buffer, features.data(), features.size());
    unsigned int count = 0;
    const auto* info = hb_buffer_get_glyph_infos(buffer, &count);
    const auto* positions = hb_buffer_get_glyph_positions(buffer, &count);
    result->Alloc(12 + count * 26);
    unsigned char* output = result->Data;
    put32(output, result->Len);
    auto pointer = reinterpret_cast<uintptr_t>(font);
    put32(output, pointer & 0xffffffff); put32(output, pointer >> 32);
    for (unsigned int i = 0; i < count; ++i) {
        *output++ = hb_ot_layout_get_glyph_class(hb_font_get_face(nativeFont), info[i].codepoint);
        *output++ = hb_glyph_info_get_glyph_flags(&info[i]);
        put32(output, info[i].codepoint); put32(output, info[i].cluster);
        put32(output, positions[i].x_advance); put32(output, positions[i].y_advance);
        put32(output, positions[i].x_offset); put32(output, positions[i].y_offset);
    }
    hb_buffer_destroy(buffer);
}
}

#include <ft2build.h>
#include FT_FREETYPE_H
static FT_FaceRec face;
static FT_GlyphSlotRec slot;
static FT_Vector points[2];
void* fixture(int format) {
 face.units_per_EM=1000; face.num_glyphs=500; face.glyph=&slot;
 slot.face=&face; slot.format=format?FT_GLYPH_FORMAT_OUTLINE:FT_GLYPH_FORMAT_BITMAP;
 slot.outline.n_points=2; slot.outline.points=points;
 points[0].x=-32;points[0].y=72;points[1].x=128;points[1].y=200;
 slot.metrics.horiAdvance=512;
 return &face;
}
int point(int index,int axis) { return axis?points[index].y:points[index].x; }
int advance(void) { return slot.metrics.horiAdvance; }

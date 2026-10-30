import test from 'node:test';
import assert from 'node:assert/strict';
import * as draft from '../extensions/style-editor/ui/src/numbering-draft-state.js';

test('resetting marker formatting removes authored Latin values and retains imported typography',()=>{
 assert.equal(typeof draft.inheritMarkerFormatting,'function');
 const reset=draft.inheritMarkerFormatting('aalt=2;ss02=1;cv03=4');
 for(const key of ['RFonts.Ascii','RFonts.HAnsi','FontSize','Bold','Italic','Underline','Strikeout','Caps','SmallCaps','VertAlign','Lang.Val','Ligatures'])assert.equal(reset.textNative[key],null,key);
 for(const key of ['FontSizeCS','RFonts.CS','RFonts.EastAsia','DStrikeout','Spacing','Position'])assert.equal(key in reset.textNative,false,key);
 assert.equal(reset.fontFeatures,'cv03=4;ss02=1');
 assert.equal(reset.textPaint,null);assert.equal(reset.textShading,null);assert.equal(reset.highlight,null);
});
test('a fully explicit empty feature setting can return to the text origin',()=>{
 assert.equal(typeof draft.inheritMarkerFormatting,'function');
 assert.equal(draft.inheritMarkerFormatting('').fontFeatures,null);
});


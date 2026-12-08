import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {nativeParagraphProperties} from './fixtures/style-composition-native.mjs';
import { describe } from 'node:test';
import { requiresLocalFiles } from './local-files.mjs';

const skip = requiresLocalFiles(
  'validation/sources/sdkjs/word/Editor/Styles.js',
  'validation/sources/sdkjs/word/apiBuilder.js',
  'validation/sources/sdkjs/word/Editor/Styles/para-spacing.js');
describe('numbering-none-inheritance', { skip }, async () => {
const styles=readFileSync('validation/sources/sdkjs/word/Editor/Styles.js','utf8'),builder=readFileSync('validation/sources/sdkjs/word/apiBuilder.js','utf8'),command=readFileSync('extensions/style-editor/plugin/commands.js','utf8');
const c={ApiParaPr:function(){}};vm.createContext(c);vm.runInContext(styles.slice(styles.indexOf('function CNumPr('),styles.indexOf('var wrap_Around')),c);
const start=builder.indexOf('ApiParaPr.prototype.SetNumPr ='),end=builder.indexOf('\n\t/**',start);vm.runInContext(builder.slice(start,end),c);

test('Nenhuma suppresses an inherited native list while retaining the parent binding and all other paragraph formatting',()=>{
 const C=nativeParagraphProperties(),base=new C();base.NumPr=new c.CNumPr('parent-list',0);
 let own=new C(),writes=0;own.Spacing.After=7;
 const current=()=>{const pr=base.Copy();pr.Merge(own);return pr;};
 const style={GetType:()=> 'paragraph',GetName:()=> 'Child',Style:{Get_Id:()=> 'child'},ToJSON:()=>'{"styleId":"child"}',GetTextPr:()=>({}),GetParaPr(){const p={ParaPr:own.Copy(),private_OnChange(){},SetNumPr:c.ApiParaPr.prototype.SetNumPr};p.GetNumPr=()=>current().NumPr.IsZero()?undefined:{GetLevelIndex:()=>0,GetNumbering:()=>({Num:{GetId:()=> 'parent-list'}})};return p;},SetParaPr:p=>{own=p.ParaPr.Copy();writes++;}};
 const result=vm.runInNewContext(command+'\nwriteStyle()', {Api:{GetDocument:()=>({GetStyle:()=>style})},AscWord:{NumPr:c.CNumPr},Asc:{scope:{styleName:'Child',styleChanges:{numbering:{remove:true}}}}});
 assert.equal(result.saved,true,result.error);assert.equal(writes,1);assert.equal(current().NumPr.IsZero(),true,'removing own NumPr must not re-enable the parent list');assert.equal(base.NumPr.NumId,'parent-list');assert.equal(own.Spacing.After,7);
});

});

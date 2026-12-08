import vm from 'node:vm';
import {readFileSync} from 'node:fs';

export function nativeParagraphProperties(source = readFileSync('validation/sources/sdkjs/word/Editor/Styles.js','utf8')) {
 const cx={AscWord:{},AscCommon:{},align_Left:0,linerule_Auto:1,
  IsEqualStyleObjects:(a,b)=>a===b || Boolean(a?.Is_Equal?.(b)),
  // Unrelated border/shading defaults; line-composition fields use real CParaPr.
  CDocumentShd:class {},CDocumentBorder:class {}};
 cx.window=cx;vm.createContext(cx);
 vm.runInContext(readFileSync('extensions/paragraph-composer/engine.js','utf8'),cx);
 vm.runInContext(readFileSync('validation/sources/sdkjs/word/Editor/Styles/para-spacing.js','utf8'),cx);
 vm.runInContext(source.slice(source.indexOf('function IsEqualNullableFloatNumbers('),source.indexOf('function CheckUndefinedToNull(')),cx);
 vm.runInContext(source.slice(source.indexOf('function CParaTabs()'),source.indexOf('function CNumPr(')),cx);
 vm.runInContext(source.slice(source.indexOf('function CParaPr()'),source.indexOf('function Copy_Bounds(')),cx);
 return cx.CParaPr;
}

export function compositionFixture() {
 const CParaPr=nativeParagraphProperties(),styles=new Map(),properties=new Map();
 let writes=0,depth=0;
 const cx={AscWord:{},AscCommon:{align_Left:0,align_Justify:3,c_oVariantTypes:{vtLpwstr:31},History:{TurnOff(){depth++;},TurnOn(){depth--;}}}};
 cx.window=cx;vm.createContext(cx);vm.runInContext(readFileSync('extensions/paragraph-composer/engine.js','utf8'),cx);
 const doc={GetStyles:()=>({Style:Object.fromEntries(styles),Get:id=>styles.get(id)}),CustomProperties:{getAllProperties:()=>[...properties].map(([name,value])=>({asc_getName:()=>name,asc_getValue:()=>value})),AddProperty(name,type,value){assertNoHistory();writes++;properties.set(name,value);}}};
 function assertNoHistory(){if(depth!==1)throw Error('Save/import must not create author history');}
 function style(id,type=1){const s={ParaPr:new CParaPr(),Get_Id:()=>id,Get_Type:()=>type};styles.set(id,s);return s;}
 return {CParaPr,cx,doc,style,styles,properties,api:cx.AscWord.ParagraphComposer,writes:()=>writes};
}

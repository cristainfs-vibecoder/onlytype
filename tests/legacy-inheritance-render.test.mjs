import test from 'node:test';import assert from 'node:assert/strict';import{readFile}from'node:fs/promises';import{createRequire}from'node:module';import{runInNewContext}from'node:vm';
const requireUI=createRequire(new URL('../extensions/style-editor/ui/package.json',import.meta.url));const React=requireUI('react'),{renderToStaticMarkup}=requireUI('react-dom/server'),{transformSync}=requireUI('esbuild');
test('numeric inheritance retains the legacy link in reserved contexts and uses a chevron only for character controls',async()=>{
 const source=await readFile(new URL('../extensions/style-editor/ui/src/shared/components/ui.jsx',import.meta.url),'utf8');const from=source.indexOf('<Menu.Trigger className="sd-stepper-inheritance"'),a=source.indexOf('>',from)+1,b=source.indexOf('</Menu.Trigger>',a);assert.ok(from>=0&&b>a);const child=source.slice(a,b);const code=transformSync('result=<>'+child+'</>',{loader:'jsx',jsxFactory:'React.createElement',jsxFragment:'React.Fragment'}).code;
 const render=(presentation,inherited)=>{const ctx={React,property:{presentation},inherited,ChevronDownRegular:()=>React.createElement('i',{'data-icon':'chevron'}),InheritanceMark:()=>React.createElement('i',{'data-icon':'link'})};runInNewContext(code,ctx);return renderToStaticMarkup(ctx.result);};
 assert.match(render('legacy',true),/data-icon="link"/);assert.match(render('legacy',false),/data-icon="chevron"/);assert.match(render('character',true),/data-icon="chevron"/);
 assert.match(render('marker',true),/data-icon="chevron"/);assert.match(render('level',true),/data-icon="chevron"/);
});

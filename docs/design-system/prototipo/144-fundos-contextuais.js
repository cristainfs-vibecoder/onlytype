// Autoria de design no Figma. Estados demonstrativos, sem simular o motor documental.
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));
figma.skipInvisibleInstanceChildren=false;
await figma.loadFontAsync({family:'Inter',style:'Regular'});
const page=figma.currentPage,vs=await figma.variables.getLocalVariablesAsync(),map=new Map(vs.map(v=>[v.name,v]));
const collection=await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:46:880');
const shading=await figma.getNodeByIdAsync('390:17157'),palette=await figma.getNodeByIdAsync('349:1629'),buttons=await figma.getNodeByIdAsync('5:87');
const values=[0,5,10,12,15,20,25,30,35,37,40,45,50,55,60,62,65,70,75,80,85,87,90,95,100];
const roles=[['bg1','Fundo 1','#FFFFFF'],['tx1','Texto 1','#000000'],['bg2','Fundo 2','#E7E6E6'],['tx2','Texto 2','#44546A'],['accent1','Ênfase 1','#4472C4'],['accent2','Ênfase 2','#ED7D31'],['accent3','Ênfase 3','#A5A5A5'],['accent4','Ênfase 4','#FFC000'],['accent5','Ênfase 5','#5B9BD5'],['accent6','Ênfase 6','#70AD47'],['hlink','Hiperlink','#0563C1'],['folHlink','Hiperlink visitado','#954F72'],['dk1','Escuro 1','#000000'],['dk2','Escuro 2','#44546A'],['lt1','Claro 1','#FFFFFF'],['lt2','Claro 2','#E7E6E6']];
function rgb(hex){const n=parseInt(hex.slice(1),16);return{r:(n>>16)/255,g:((n>>8)&255)/255,b:(n&255)/255,a:1};}
function variable(name,type,value){let v=map.get(name);if(!v){v=figma.variables.createVariable(name,collection,type);v.hiddenFromPublishing=true;v.setValueForMode(collection.defaultModeId,value);map.set(name,v);}return v;}
function set(v,value,type=typeof value==='boolean'?'BOOLEAN':'STRING'){return{type:'SET_VARIABLE',variableId:v.id,variableValue:{type,resolvedType:type,value}};}
function alias(v){return{type:'VARIABLE_ALIAS',resolvedType:v.resolvedType,value:{type:'VARIABLE_ALIAS',id:v.id}};}
function eq(v,value){return{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'EQUALS',expressionArguments:[alias(v),{type:'STRING',resolvedType:'STRING',value}]}};}
function when(condition,actions){return{type:'CONDITIONAL',conditionalBlocks:[{condition,actions},{actions:[]}]};}
const close={type:'CLOSE'},nav=id=>({type:'NODE',destinationId:id,navigation:'OVERLAY',transition:null,resetInteractiveComponents:false,resetScrollPosition:false});
async function click(n,actions){await n.setReactionsAsync([{trigger:{type:'ON_CLICK'},actions}]);}
function variant(set,p){return set.children.find(n=>Object.entries(p).every(([k,v])=>n.variantProperties[k]===v));}
function label(n,value){const p=Object.keys(n.componentProperties).find(k=>n.componentProperties[k].type==='TEXT');if(p)n.setProperties({[p]:value});}
const records=[];
function token(name,theme){const v=vs.find(v=>v.name===name&&v.variableCollectionId===(theme==='Claro'?'VariableCollectionId:3:3':'VariableCollectionId:3:37'));let c=Object.values(v.valuesByMode)[0];while(c.type==='VARIABLE_ALIAS')c=Object.values(vs.find(v=>v.id===c.id).valuesByMode)[0];return figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:c.r,g:c.g,b:c.b}},'color',v);}
async function overlay(name,theme){if(page.children.some(n=>n.name===name))throw Error('Já existe: '+name);const o=figma.createFrame();page.appendChild(o);o.name=name;o.resize(1040,704);o.x=170000+(theme==='Escuro'?1200:0);o.y=records.length*900;o.fills=[];const bg=figma.createRectangle();o.appendChild(bg);bg.name='Fechar ao clicar fora';bg.resize(1040,704);bg.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:.001}];await click(bg,[close]);await o.setReactionsAsync([{trigger:{type:'ON_KEY_DOWN',device:'KEYBOARD',keyCodes:[27]},actions:[close]}]);return o;}
for(const context of ['character','marker']){
 const prefix='interface/contextualShading/'+context+'/',v=(k,t='STRING',d='')=>variable(prefix+k,t,d);
 const enabled=v('enabled','BOOLEAN',false),origin=v('origin','STRING','Herdado'),summary=v('summary','STRING','Nenhum'),foreState=v('foreState','STRING','Indisponível');
 const data={base:{label:v('base/label','STRING','Automática'),paint:v('base/paint','COLOR',rgb('#FFFFFF')),theme:v('base/theme')},foreground:{label:v('foreground/label','STRING','Automática'),paint:v('foreground/paint','COLOR',rgb('#333333')),theme:v('foreground/theme')}};
 const density=v('density','STRING','0'),selected=Object.fromEntries(values.map(n=>[n,v('selected/'+n,'BOOLEAN',n===0)]));
 const setSummary=title=>[set(summary,title),set(origin,'Definido neste contexto'),set(map.get('rascunho/dirty'),true),set(map.get('interface/status'),'Alterações pendentes')];
 for(const theme of ['Claro','Escuro']){
  const o=await overlay('Overlay · Fundo '+context+' · '+theme,theme);
  const panel=variant(shading,{Tema:theme,Fundo:'Cor'}).createInstance();o.appendChild(panel);panel.name='Fundo e sombreamento · '+context;panel.x=24;panel.y=152;
  const title=Object.keys(panel.componentProperties).find(k=>k.startsWith('Título#'));panel.setProperties({[title]:context==='character'?'Fundo do caractere':'Fundo do marcador'});
  const finish=variant(buttons,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();o.appendChild(finish);label(finish,'Concluir');finish.resize(96,32);finish.x=520;finish.y=580;await click(finish,[close]);
  const none=panel.findOne(n=>n.name==='Sem fundo');await click(none,[set(enabled,false),set(foreState,'Indisponível'),...setSummary('Nenhum')]);
  const source=panel.findOne(n=>n.name==='Origem do fundo');
  const menu=await overlay('Overlay · Origem fundo '+context+' · '+theme,theme);
  const b=figma.createFrame();menu.appendChild(b);b.name='Origem e restauração';b.x=320;b.y=184;b.resize(296,84);b.fills=[token('ui-floating',theme)];b.strokes=[token('ui-border',theme)];b.cornerRadius=6;
  const t=figma.createText();b.appendChild(t);t.characters='Herdado';t.fontName={family:'Inter',style:'Regular'};t.fontSize=12;t.fills=[token('ui-text',theme)];t.x=12;t.y=8;t.setBoundVariable('characters',origin);
  const reset=variant(buttons,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();b.appendChild(reset);label(reset,'Restaurar herança');reset.resize(272,32);reset.x=12;reset.y=40;await click(reset,[set(enabled,false),set(summary,'Nenhum'),set(origin,'Herdado'),set(foreState,'Indisponível'),set(map.get('rascunho/dirty'),true),close]);await click(source,[nav(menu.id)]);
  for(const value of values){const cell=panel.findOne(n=>n.name==='Densidade · '+value),sel=cell.findOne(n=>n.name==='Seleção da densidade');if(sel)sel.setBoundVariable('visible',selected[value]);const sample=cell.children.find(n=>n.type==='INSTANCE');sample.setProperties({Estado:'Normal'});await sample.setReactionsAsync([]);await click(cell,[set(enabled,true),set(density,String(value)),set(foreState,value===0?'Indisponível':'Normal'),...values.map(n=>set(selected[n],n===value)),...setSummary('Densidade '+value+'%')]);}
  const paletteIds={};
  for(const key of ['base','foreground']){
   const field=panel.findOne(n=>n.name===(key==='base'?'Cor · base':'Cor · foreground')),d=data[key];
   if(key==='foreground')field.setProperties({Estado:{type:'VARIABLE_ALIAS',id:foreState.id}});
   const text=field.findOne(n=>n.type==='TEXT');text.setBoundVariable('characters',d.label);
   const swatch=field.findOne(n=>n.name==='Amostra · valor do documento');if(swatch)swatch.fills=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:1,g:1,b:1}},'color',d.paint)];
   const p=await overlay('Overlay · Paleta fundo '+context+' '+key+' · '+theme,theme);const colors=variant(palette,{Tema:theme,Contexto:'Texto'}).createInstance();p.appendChild(colors);colors.x=key==='base'?24:300;colors.y=240;colors.name='Paleta · '+key;paletteIds[key]=p.id;
   const picks=colors.findAll(n=>n.type==='INSTANCE'&&(n.name.startsWith('Tema · ')||n.name.startsWith('RGB · ')));
   for(const pick of picks){const role=pick.name.startsWith('Tema · ')?roles.find(r=>pick.name.startsWith('Tema · '+r[0]+' · ')):null,title=role?role[1]:pick.name.slice(6),color=role?role[2]:title;await click(pick,[set(enabled,true),set(d.label,title),set(d.paint,rgb(color),'COLOR'),set(d.theme,role?role[0]:''),...setSummary(title),close]);}
   const auto=colors.findOne(n=>n.name==='Automática');if(auto)await click(auto,[set(enabled,true),set(d.label,'Automática'),set(d.theme,'auto'),...setSummary('Automática'),close]);
   // Os exemplos de HEX/luminosidade da biblioteca são ilustrações; a entrada real pertence ao aplicativo.
   const open=[nav(p.id)];await click(field,key==='foreground'?[when(eq(density,'0'),[]),when({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[eq(density,'0')]}},open)]:open);
  }
  const fieldId=context==='character'?(theme==='Claro'?'351:15010':'351:15658'):(theme==='Claro'?'241:12686':'241:13532'),trigger=await figma.getNodeByIdAsync(fieldId);
  await click(trigger,[nav(o.id)]);
  const ft=trigger.findOne(n=>n.type==='TEXT');if(ft)ft.setBoundVariable('characters',summary);
  records.push({context,theme,overlay:o.id,panel:panel.id,field:fieldId,source:menu.id,palettes:paletteIds,size:[1040,704],panelSize:[panel.width,panel.height]});
 }
}
return{records,sharedComponent:'390:17157',newComponentSets:0,prototypeScope:'Demonstra composição e escolhas representativas. Transação nativa, cores calculadas e estado por nível devem ser implementados e testados no aplicativo, não copiados das variáveis do Figma.',appChanged:false};


await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));figma.skipInvisibleInstanceChildren=false;
const vars=await figma.variables.getLocalVariablesAsync(),byName=new Map(vars.map(v=>[v.name,v])),c=await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:46:880');
function v(name,type,value){let x=byName.get(name);if(!x){x=figma.variables.createVariable(name,c,type);x.hiddenFromPublishing=true;x.setValueForMode(c.defaultModeId,value);byName.set(name,x);}return x;}
const enabled=byName.get('rascunho/shadingReview/enabled'),show=byName.get('interface/borderReview/showFill'),mode=Object.keys(show.valuesByMode)[0],old=show.valuesByMode[mode];
const alpha=v('interface/borderReview/densityAvailability','FLOAT',100),buttonText=v('interface/borderReview/noneLabel','STRING','Sem fundo'),colors={};
function data(type,value){return{type,resolvedType:type,value};}function set(variable,type,value){return{type:'SET_VARIABLE',variableId:variable.id,variableValue:data(type,value)};}function eq(variable,value){return{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'EQUALS',expressionArguments:[{type:'VARIABLE_ALIAS',resolvedType:variable.resolvedType,value:{type:'VARIABLE_ALIAS',id:variable.id}},data('BOOLEAN',value)]}};}
const buttonBase={};for(const theme of['Claro','Escuro']){const coll=theme==='Claro'?'VariableCollectionId:3:3':'VariableCollectionId:3:37';function rgba(role){let x=vars.find(v=>v.name===role&&v.variableCollectionId===coll),val=Object.values(x.valuesByMode)[0];while(val.type==='VARIABLE_ALIAS')val=Object.values(vars.find(v=>v.id===val.id).valuesByMode)[0];return val;}buttonBase[theme]={normal:rgba('ui-control'),selected:rgba('ui-accent-soft')};colors[theme]=v('interface/borderReview/nonePaint/'+theme,'COLOR',buttonBase[theme].normal);}
function refresh(){const yes=[set(alpha,'FLOAT',100),set(buttonText,'STRING','Sem fundo')],no=[set(alpha,'FLOAT',45),set(buttonText,'STRING','✓ Sem fundo')];for(const theme of['Claro','Escuro']){yes.push(set(colors[theme],'COLOR',buttonBase[theme].normal));no.push(set(colors[theme],'COLOR',buttonBase[theme].selected));}return[{type:'CONDITIONAL',conditionalBlocks:[{condition:eq(enabled,true),actions:yes},{actions:no}]}];}
function addBeforeClose(actions){return[...(actions||[]).filter(a=>a.type!=='CLOSE'),...refresh(),...(actions||[]).filter(a=>a.type==='CLOSE')];}
show.setValueForMode(mode,true);const out=[];
for(const[editorId,rootId,theme,paletteId,originId]of[['390:17571','59:1169','Claro','105:4709','390:17727'],['390:17955','59:2930','Escuro','105:6414','390:18111']]){
 const editor=await figma.getNodeByIdAsync(editorId);editor.setProperties({Fundo:'Cor'});
 const grid=editor.findOne(n=>n.name==='Densidades nativas');grid.setBoundVariable('opacity',alpha);
 const none=editor.findOne(n=>n.name==='Sem fundo');none.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',buttonText);none.fills=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:1,g:1,b:1}},'color',colors[theme])];
 await none.setReactionsAsync(none.reactions.map(r=>({...r,actions:addBeforeClose(r.actions)})));
 const base=editor.findOne(n=>n.name==='Cor · base'),sample=base.findOne(n=>n.name==='Amostra de cor');if(sample)sample.setBoundVariable('visible',enabled);
 const root=await figma.getNodeByIdAsync(rootId);
 for(const n of root.findAll(n=>n.name==='Subaba · Fundo'||n.name==='Subaba · Bordas'||n.name==='Abrir opções de fundo'))await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:addBeforeClose(r.actions)})));
 for(const id of[paletteId,originId]){const p=await figma.getNodeByIdAsync(id);for(const n of p.findAllWithCriteria({types:['INSTANCE']}).filter(n=>/^#[0-9A-Fa-f]{6}$/.test(n.name)||n.name==='Usar preenchimento herdado'))await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:addBeforeClose(r.actions)})));}
 for(const b of root.children.filter(n=>n.name==='Ação · Cancelar')){function afterCopy(actions){const out=[];for(const a of actions||[]){if(a.type==='CONDITIONAL')out.push({...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:afterCopy(b.actions)}))});else{out.push(a);if(a.type==='SET_VARIABLE'&&a.variableId===enabled.id)out.push(...refresh());}}return out;}await b.setReactionsAsync(b.reactions.map(r=>({...r,actions:afterCopy(r.actions)})));}
 out.push({editor:editorId,parentMode:editor.componentProperties.Fundo,densityState:'opacidade por variável; sem trocar a composição'});
}
show.setValueForMode(mode,old);return{editors:out,libraryVariantsPreserved:true,appChanged:false};


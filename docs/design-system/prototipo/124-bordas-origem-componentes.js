// Autoria somente no Figma; requer o prefixo comum. Não repetir sobre o estado final.

const sides=['Superior','Inferior','Esquerda','Direita','Entre parágrafos'],V=(k,type='STRING',value='')=>variable('interface/borderReview/'+k,type,value);
const own={},origin=V('sideOrigin','STRING','Definido neste estilo'),sideTitle=V('sideTitle','STRING','Borda inferior');
for(const side of sides)for(const scope of['rascunho/','aplicado/']){const v=variable(scope+'border/'+side+'/own','BOOLEAN',side==='Inferior');if(scope==='rascunho/')own[side]=v;}
function refreshOrigin(){const out=[];for(const side of sides)out.push(when(eq(D('borderSide'),side),[set(sideTitle,'Borda '+side.toLowerCase()),set(origin,'Valor herdado'),when(eq(own[side],true),[set(origin,'Definido neste estilo')])]));return out;}
const mutationOwners=new Map();for(const side of sides)for(const key of['stroke','width','space','color'])mutationOwners.set(D('border/'+side+'/'+key).id,own[side]);
function annotate(as){const out=[];for(const a of as||[]){if(a.type==='CONDITIONAL')out.push({...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:annotate(b.actions)}))});else{out.push(a);if(a.type==='SET_VARIABLE'&&a.variableValue.type==='STRING'&&mutationOwners.has(a.variableId))out.push(set(mutationOwners.get(a.variableId),true));}}return out;}
function dests(as,out=new Set()){for(const a of as||[]){if(a.type==='NODE')out.add(a.destinationId);if(a.type==='CONDITIONAL')for(const b of a.conditionalBlocks||[])dests(b.actions,out)}return out;}
function colorSet(v,value){return{type:'SET_VARIABLE',variableId:v.id,variableValue:{type:'COLOR',resolvedType:'COLOR',value}};}
const neutral={r:.2,g:.2,b:.2,a:1};function resetSide(side){const x='border/'+side+'/';return[set(own[side],false),set(D(x+'stroke'),'Nenhum'),set(D(x+'width'),'0,5'),set(D(x+'space'),'0'),set(D(x+'color'),'#333333'),set(D(x+'on'),false),colorSet(D(x+'paint'),neutral),...['Claro','Escuro'].map(t=>colorSet(D(x+'selection'+t),(()=>{const p=paint('ui-control',t);return {...p.color,a:p.opacity??1}})())),set(D('borderStroke'),'Nenhum'),set(D('borderWidth'),'0,5'),set(D('borderSpace'),'0'),set(D('borderColor'),'#333333'),colorSet(byName.get('interface/selectedBorderPaint'),neutral),...refreshOrigin(),...changed()];}
let hooked=0;const recordsOut=[];
for(const[rootId,theme,rightId,leftId,summaryId]of[['59:1169','Claro','390:17558','390:17557','390:17559'],['59:2930','Escuro','390:17942','390:17941','390:17943']]){
 const root=await figma.getNodeByIdAsync(rootId),right=await figma.getNodeByIdAsync(rightId),left=await figma.getNodeByIdAsync(leftId),summary=await figma.getNodeByIdAsync(summaryId),panel=right.parent;
 left.children.find(n=>n.type==='TEXT').characters='Lados';
 right.children.find(n=>n.type==='TEXT').setBoundVariable('characters',sideTitle);
 for(const n of right.children.filter(n=>n.type==='INSTANCE'||n.type==='FRAME'))n.x+=12;
 const targets=panel.findAll(n=>!!n.reactions?.length),menus=new Set();for(const n of targets)for(const id of dests(n.reactions.flatMap(r=>r.actions||[])))menus.add(id);
 const scoped=[...targets];for(const id of menus){const n=await figma.getNodeByIdAsync(id);if(n&&n.type==='FRAME'&&/Overlay|Tooltip|Campo|Entrada/.test(n.name))scoped.push(...n.findAll(n=>!!n.reactions?.length));}
 for(const n of scoped){const reactions=n.reactions.map(r=>({...r,actions:annotate(r.actions||[])}));await n.setReactionsAsync(reactions);hooked++;}
 const more=variant(buttonSet,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();right.appendChild(more);more.name='Origem da borda em edição';more.x=236;more.y=8;more.resize(32,32);label(more,'⋯');
 const menu=await popup(root,theme,false,'Origem da borda',[{label:'Origem',actions:[]},{label:'Usar borda herdada',actions:sides.map(side=>when(eq(D('borderSide'),side),resetSide(side)))}],280,232,336);menu.name='Overlay · Origem da borda por lado · '+theme;menu.x=143600+(theme==='Escuro'?1200:0);menu.y=0;
 const box=menu.children.find(n=>n.name.startsWith('Menu ·'));box.children[0].setProperties({Estado:'Indisponível'});box.children[0].findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',origin);await box.children[0].setReactionsAsync([]);await click(more,[...refreshOrigin(),nav(menu.id)]);
 const ownDrafts=Object.values(own);for(const b of root.children.filter(n=>/Ação · (Aplicar|OK|Cancelar)/.test(n.name))){const cancel=b.name.endsWith('Cancelar'),extra=ownDrafts.map(v=>cancel?copy(v,A(v.name.slice(9))):copy(A(v.name.slice(9)),v));await b.setReactionsAsync(b.reactions.map(r=>({...r,actions:flattenActions([...extra,...(r.actions||[])])})));}
 recordsOut.push({root:rootId,menu:menu.id,originButton:more.id});
}
const ds=await figma.getNodeByIdAsync('3:111');await figma.setCurrentPageAsync(ds);const setNode=await figma.getNodeByIdAsync('390:17157');
for(const m of setNode.children){
 const none=m.variantProperties.Fundo==='Nenhum';
 for(const key of['base','foreground']){const field=m.findOne(n=>n.name==='Cor · '+key);if(key==='foreground')field.setProperties({Estado:'Indisponível'});const sample=field.findOne(n=>n.name==='Amostra de cor');if(sample)sample.fills=[{type:'SOLID',color:key==='base'?{r:1,g:1,b:1}:{r:.2,g:.2,b:.2},opacity:none&&key==='base'?0:1}];}
}
const examples=await figma.getNodeByIdAsync('3:112');await figma.setCurrentPageAsync(examples);const board=figma.createFrame();examples.appendChild(board);board.name='Fundo e sombreamento · exemplos';board.x=0;board.y=Math.max(...examples.children.filter(n=>n.id!==board.id).map(n=>n.y+n.height))+80;board.resize(1280,1008);board.fills=[paint('ui-canvas','Claro')];
const heading=tx(board,'Fundo e sombreamento',1200,'Claro');heading.x=24;heading.y=20;heading.fontName={family:'Inter',style:'Medium'};
for(const[i,m]of setNode.children.entries()){const n=m.createInstance();board.appendChild(n);n.x=24+(i%2)*640;n.y=72+Math.floor(i/2)*464;n.name=m.name;}
return {sideOrigins:recordsOut,hooked,backgroundSet:setNode.id,backgroundVariants:setNode.children.length,examples:board.id,defaultsPreserved:true,appChanged:false};


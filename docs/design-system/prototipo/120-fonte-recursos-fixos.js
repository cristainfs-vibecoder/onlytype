// Autoria histórica somente no Figma. Requer prefixo comum e FONT_CATALOGS.

const rootsInfo=[['59:755','Claro','59:935','59:936','59:941','91:4295','59:948','59:949'],['59:2529','Escuro','59:2709','59:2710','59:2715','91:9006','59:2720','59:2721']];
const C=(k,type='STRING',value='')=>variable('interface/fontResourceCatalog/'+k,type,value);
const catalogSlot=C('slot','STRING','Latina básica'),catalogFamily=C('family','STRING','Minion 3'),catalogBold=C('bold','BOOLEAN',true),catalogItalic=C('italic','BOOLEAN',false),catalogFace=byName.get('interface/resolvedFace');
const slotMap={'Latina básica':'ascii','Latina estendida':'hAnsi','Leste asiático':'eastAsia','Escrita complexa':'cs'};
const featureLabels={liga:'Comuns',clig:'Contextuais',dlig:'Discricionárias',hlig:'Históricas'};
const featureDefaults={liga:true,clig:false,dlig:false,hlig:false},newFeatureVars=[];
for(const tag of Object.keys(featureLabels))for(const scope of['rascunho/','aplicado/'])for(const[field,value]of Object.entries({own:false,origin:'Herdado / padrão',on:featureDefaults[tag],off:!featureDefaults[tag]})){
 const name=scope+'feature/'+tag+'/'+field;if(!byName.has(name))newFeatureVars.push(name);variable(name,typeof value==='boolean'?'BOOLEAN':'STRING',value);
}
const ligOrigin=Object.fromEntries(Object.keys(featureLabels).map(tag=>[tag,C('origin/'+tag,'STRING',featureLabels[tag]+' · herdado / padrão')]));
function and(a,b){return {type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[a,b]}};}
function refreshCatalog(){
 const actions=[];
 for(const[title,key]of Object.entries(slotMap))actions.push(when(eq(catalogSlot,title),[copy(catalogFamily,byName.get('interface/fontScripts/display/'+key))]));
 actions.push(copy(catalogBold,D('bold')),copy(catalogItalic,D('italic')),when(eq(catalogSlot,'Escrita complexa'),[copy(catalogBold,D('fontScripts/boldCS')),copy(catalogItalic,D('fontScripts/italicCS'))]));
 for(const[key,family,italic]of[['MinionRegular','Minion 3',false],['MinionItalic','Minion 3',true],['SourceRegular','Source Serif 4',false],['SourceItalic','Source Serif 4',true],['ZapfEmpty','Zapf Dingbats',null]]){
 const condition=italic===null?eq(catalogFamily,family):and(eq(catalogFamily,family),eq(catalogItalic,italic));actions.push({type:'SET_VARIABLE',variableId:byName.get('interface/catalog/'+key).id,variableValue:condition});
 }
 actions.push(copy(catalogFace,catalogFamily));
 for(const data of FONT_CATALOGS){actions.push(when(and(eq(catalogFamily,data.family),and(eq(catalogBold,data.bold),eq(catalogItalic,data.italic))),[set(catalogFace,data.postscript)]));}
 return actions;
}
function originRefresh(){return Object.keys(featureLabels).flatMap(tag=>[set(ligOrigin[tag],featureLabels[tag]+' · herdado / padrão'),when(eq(D('feature/'+tag+'/own'),true),[set(ligOrigin[tag],featureLabels[tag]+' · definido neste estilo')])]);}
function resetLigatures(){return Object.keys(featureLabels).flatMap(tag=>[set(D('feature/'+tag+'/own'),false),set(D('feature/'+tag+'/origin'),'Herdado / padrão'),set(D('feature/'+tag+'/on'),featureDefaults[tag]),set(D('feature/'+tag+'/off'),!featureDefaults[tag])]);}
function flip(tag){return [when(eq(D('linked'),false),[
 {type:'SET_VARIABLE',variableId:D('feature/'+tag+'/on').id,variableValue:{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[alias(D('feature/'+tag+'/on'))]}}},
 {type:'SET_VARIABLE',variableId:D('feature/'+tag+'/off').id,variableValue:{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[alias(D('feature/'+tag+'/on'))]}}},
 set(D('feature/'+tag+'/own'),true),set(D('feature/'+tag+'/origin'),'Definido neste estilo'),...changed()
 ],[set(status,'A fonte do estilo vinculado é preservada')])];}
const dsPage=await figma.getNodeByIdAsync('3:111');await figma.setCurrentPageAsync(dsPage);
if(dsPage.children.some(n=>n.name==='ONLYOFFICE / Ligaturas'))throw Error('Grupo já criado; inspecionar antes de repetir');
const checkboxSet=await figma.getNodeByIdAsync('229:1179'),masters={};
for(const theme of['Claro','Escuro']){
 const m=figma.createComponent();dsPage.appendChild(m);m.name='Tema='+theme;m.layoutMode='VERTICAL';m.resize(592,136);m.primaryAxisSizingMode='FIXED';m.counterAxisSizingMode='FIXED';m.paddingTop=12;m.paddingBottom=12;m.paddingLeft=12;m.paddingRight=12;m.itemSpacing=8;m.fills=[paint('ui-panel',theme)];m.strokes=[paint('ui-border',theme)];m.cornerRadius=6;
 const header=row(m,'Cabeçalho · ligaturas',568,8);header.primaryAxisSizingMode='FIXED';header.counterAxisSizingMode='FIXED';header.resize(568,32);
 const title=tx(header,'Ligaturas',528,theme);title.fontName={family:'Inter',style:'Medium'};title.layoutSizingHorizontal='FILL';
 const more=variant(buttonSet,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();header.appendChild(more);more.name='Origem das ligaturas';more.resize(32,32);label(more,'⋯');
 const props={};let line=null;
 for(const[tag,title]of Object.entries(featureLabels)){
  if(tag==='liga'||tag==='dlig'){line=row(m,'Linha · '+tag,568,16);line.resize(568,32);line.primaryAxisSizingMode='FIXED';line.counterAxisSizingMode='FIXED';}
  const holder=figma.createFrame();line.appendChild(holder);holder.name='Alternar · '+tag;holder.resize(276,32);holder.fills=[];
  const no=variant(checkboxSet,{Tema:theme,Estado:'Normal',Marcado:'Não'}).createInstance();holder.appendChild(no);no.name='Desligado · '+tag;label(no,title);no.resize(276,32);
  const yes=variant(checkboxSet,{Tema:theme,Estado:'Normal',Marcado:'Sim'}).createInstance();holder.appendChild(yes);yes.name='Ligado · '+tag;yes.x=0;yes.y=0;label(yes,title);yes.resize(276,32);
  props[tag]=m.addComponentProperty(title,'BOOLEAN',featureDefaults[tag]);yes.componentPropertyReferences={visible:props[tag]};
 }
 m.description='Quatro ligaturas em um único grupo. Ler a preferência efetiva da máscara nativa e dos overrides OpenType; não duplicar liga/clig/dlig/hlig no catálogo. O menu ⋯ contém origem e reset do grupo. Efeito depende da fonte, escrita e espaçamento; valores preservados. Atualização somente de design.';
 masters[theme]={node:m,props};
}
const groupSet=figma.combineAsVariants(Object.values(masters).map(x=>x.node),dsPage);groupSet.name='ONLYOFFICE / Ligaturas';groupSet.x=2200;groupSet.y=3096;groupSet.layoutMode='VERTICAL';groupSet.paddingTop=16;groupSet.paddingBottom=16;groupSet.paddingLeft=16;groupSet.paddingRight=16;groupSet.itemSpacing=16;groupSet.primaryAxisSizingMode='AUTO';groupSet.counterAxisSizingMode='AUTO';groupSet.description='Preferências de ligatura comuns/contextuais/discricionárias/históricas, sem duplicar os recursos OpenType. Dois temas; valor, origem e indisponibilidade distintos. Protótipo ilustra estados; a escrita documental pertence à implementação.';
await figma.setCurrentPageAsync(page);
const groupIds=[],removedFeatureRows=[],menus=[],headerIds=[];
for(const[id,theme,labelId,fieldId,oldFaceId,faceId,listId,resetId]of rootsInfo){
 const root=await figma.getNodeByIdAsync(id),caption=await figma.getNodeByIdAsync(labelId),field=await figma.getNodeByIdAsync(fieldId),oldFace=await figma.getNodeByIdAsync(oldFaceId),face=await figma.getNodeByIdAsync(faceId),list=await figma.getNodeByIdAsync(listId);
 caption.characters='Consultar fonte';caption.resize(212,20);field.name='Consultar fonte · catálogo';field.resize(212,32);field.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',catalogSlot);
 oldFace.remove();removed.push(oldFaceId);face.x=252;face.y=208;face.resize(364,32);face.textAutoResize='HEIGHT';face.name='Face resolvida da fonte consultada';
 const faceLabel=tx(root,'Face resolvida',364,theme);faceLabel.x=252;faceLabel.y=184;headerIds.push(faceLabel.id);
 const menu=await popup(root,theme,false,'Consultar fonte · Recursos',Object.keys(slotMap).map(value=>({label:value,actions:[set(catalogSlot,value),...refreshCatalog()]})),24,244,276);menu.name='Overlay · Fonte · Consultar catálogo por escrita · '+theme;menu.x=135000+(theme==='Escuro'?1200:0);menu.y=0;await click(field,[nav(menu.id)]);menus.push(menu.id);
 const originMenu=await popup(root,theme,false,'Origem das ligaturas',[...Object.keys(featureLabels).map(tag=>({label:featureLabels[tag],actions:[]})),{label:'Usar ligaturas herdadas',actions:[when(eq(D('linked'),false),[...resetLigatures(),...changed()])]}],264,300,336);originMenu.name='Overlay · Fonte · Origem das ligaturas · '+theme;originMenu.x=135000+(theme==='Escuro'?1200:0);originMenu.y=800;
 const box=originMenu.children.find(n=>n.name.startsWith('Menu ·'));
 for(const [i,tag]of Object.keys(featureLabels).entries()){const item=box.children[i];item.setProperties({Estado:'Indisponível'});item.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',ligOrigin[tag]);await item.setReactionsAsync([])}
 const reset=box.children[4];reset.setProperties({Estado:{type:'VARIABLE_ALIAS',id:byName.get('interface/colorPalette/fieldState').id}});menus.push(originMenu.id);
 list.y=252;list.resize(592,364);
 for(const content of [...list.children]){
  if(!content.name.startsWith('Catálogo ·'))continue;
  const dup=content.children.filter(n=>/ · (liga|clig|dlig|hlig)$/.test(n.name));for(const n of dup){removedFeatureRows.push(n.id);n.remove();}
  const g=masters[theme].node.createInstance();content.insertChild(0,g);g.name='Ligaturas · preferências do texto';
  for(const tag of Object.keys(featureLabels)){
   const prop=Object.keys(g.componentProperties).find(k=>k===featureLabels[tag]||k.startsWith(featureLabels[tag]+'#'));if(!prop)throw Error('Propriedade ausente: '+tag);g.setProperties({[prop]:{type:'VARIABLE_ALIAS',id:D('feature/'+tag+'/on').id}});
   const holder=g.findOne(n=>n.name==='Alternar · '+tag);await click(holder,flip(tag));for(const cb of holder.children.filter(n=>n.type==='INSTANCE'))cb.setProperties({Estado:{type:'VARIABLE_ALIAS',id:byName.get('interface/colorPalette/fieldState').id}});
  }
  await click(g.findOne(n=>n.name==='Origem das ligaturas'),[...originRefresh(),nav(originMenu.id)]);
  const title=tx(content,'Outros recursos da fonte',568,theme);title.name='Cabeçalho · catálogo de recursos';title.fontName={family:'Inter',style:'Medium'};title.resize(568,32);content.insertChild(1,title);
  content.resize(592,136+32+content.children.filter(n=>n!==g&&n!==title).reduce((sum,n)=>sum+n.height,0));groupIds.push(g.id);
 }
 const globalReset=await figma.getNodeByIdAsync(resetId),resetActions=[];
 for(const[name,v]of byName)if(name.startsWith('rascunho/feature/')){
  const bits=name.split('/'),tag=bits[2],key=bits[3],defaultOn=['liga','kern'].includes(tag);
  if(key==='own')resetActions.push(set(v,false));if(key==='origin')resetActions.push(set(v,'Herdado / padrão'));if(key==='value')resetActions.push(set(v,'Desativado'));if(key==='on')resetActions.push(set(v,defaultOn));if(key==='off')resetActions.push(set(v,!defaultOn));
 }
 globalReset.setProperties({Estado:{type:'VARIABLE_ALIAS',id:byName.get('interface/colorPalette/fieldState').id}});await click(globalReset,[when(eq(D('linked'),false),[...resetActions,...changed()])]);
}
// Refresh when entering the fixed Resources panel. Existing loading/error frames remain documented states.
let navigationPatched=0;
const fixedIds=['47:3','59:1795','59:755','59:2529','59:242','59:2018','59:425','59:2201','59:951','59:2723','59:1169','59:2930','59:1406','59:3157','59:1610','59:3353'];
function destinations(actions,found=[]){for(const a of actions||[]){if(a.type==='NODE')found.push(a.destinationId);if(a.type==='CONDITIONAL')for(const b of a.conditionalBlocks||[])destinations(b.actions,found)}return found;}
for(const id of fixedIds){
 const root=await figma.getNodeByIdAsync(id),targets=root.findAll(n=>!!n.reactions?.length).filter(n=>destinations(n.reactions.flatMap(r=>r.actions||[])).some(id=>['59:755','59:2529','91:4296','91:9007'].includes(id)));
 for(const n of targets){await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:flattenActions([...refreshCatalog(),...(r.actions||[])])})));navigationPatched++;}
}
// Preserve new conceptual ligature states in the existing apply/cancel transactions.
const newDrafts=newFeatureVars.filter(n=>n.startsWith('rascunho/')).map(n=>byName.get(n));let transactions=0;
for(const id of ['47:3','59:1795','59:755','59:2529']){
 const root=await figma.getNodeByIdAsync(id);for(const n of root.children.filter(n=>/Ação · (Aplicar|OK|Cancelar)/.test(n.name))){
 const discard=n.name.endsWith('Cancelar'),actions=newDrafts.map(d=>{const a=byName.get(d.name.replace('rascunho/','aplicado/'));return discard?copy(d,a):copy(a,d)});
 await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:flattenActions([...actions,...(r.actions||[])])})));transactions++;}
}

const loadingStates=[];
for(const [loadingId,errorId,theme,rootId]of[['91:4296','91:5162','Claro','59:755'],['91:9007','91:9873','Escuro','59:2529']]){
 for(const stateId of[loadingId,errorId]){
  const state=await figma.getNodeByIdAsync(stateId),main=await figma.getNodeByIdAsync(rootId);
  for(const n of [...state.children].filter(n=>['Família e face','Minion 3','Negrito','Face efetivamente resolvida'].includes(n.name))){n.remove();}
  for(const name of['Consultar fonte','Consultar fonte · catálogo','Face resolvida','Face resolvida da fonte consultada']){
   const source=main.children.find(n=>n.name===name);if(!source)continue;const clone=source.clone();state.appendChild(clone);clone.x=source.x;clone.y=source.y;
   if(clone.type==='INSTANCE'){clone.setProperties({Estado:'Indisponível'});await clone.setReactionsAsync([]);}
  }
  loadingStates.push(stateId);
 }
 const loading=await figma.getNodeByIdAsync(loadingId);
 await loading.setReactionsAsync(loading.reactions.map(r=>{const oldNav=(r.actions||[]).filter(a=>a.type==='NODE');return r.trigger.type==='AFTER_TIMEOUT'?{...r,actions:flattenActions([...refreshCatalog(),...oldNav])}:r}));
}

return {loadingStates,groupSet:groupSet.id,masters:Object.fromEntries(Object.entries(masters).map(([k,v])=>[k,v.node.id])),groupIds,headerIds,menus,removedFeatureRows,navigationPatched,transactions,newFeatureVars,slotVariable:catalogSlot.id,scope:'Somente fixo 1040×704; duas cores',implementationChanged:false};


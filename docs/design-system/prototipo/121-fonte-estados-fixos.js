// Autoria histórica somente no Figma. Requer prefixo comum, FONT_CATALOGS e o preâmbulo de120 até dsPage. Não repetir sobre masters já evoluídos.

const dsPage=await figma.getNodeByIdAsync('3:111');await figma.setCurrentPageAsync(dsPage);
const affectedSets=['100:788','100:951','28:950','374:16713'],library=[];
const bottom=Math.max(...dsPage.children.filter(n=>!affectedSets.includes(n.id)).map(n=>n.y+n.height))+96;
for(const[si,setId]of affectedSets.entries()){
 const s=await figma.getNodeByIdAsync(setId),original=[...s.children];if(original.some(n=>n.variantProperties?.Estado))throw Error('Estados já existem; inspecionar');
 for(const n of original)n.name=n.name+', Estado=Normal';
 for(const n of original){
  const clone=n.clone();s.appendChild(clone);clone.name=n.name.replace('Estado=Normal','Estado=Indisponível');
  if(setId==='374:16713'){for(const r of clone.children.filter(n=>n.name.startsWith('Linha ·')))r.opacity=.45;}
  else clone.opacity=.45;
  clone.description='Estado indisponível. Valor atual e origem preservados. Sem alteração documental por interação.';
  created.push(clone.id);
 }
 s.layoutMode='NONE';const columns=setId==='374:16713'?2:setId==='28:950'?2:4,stepW=setId==='374:16713'?632:setId==='28:950'?320:152,stepH=setId==='374:16713'?184:setId==='28:950'?200:72;
 for(const[i,n]of s.children.entries()){n.x=16+(i%columns)*stepW;n.y=16+Math.floor(i/columns)*stepH;}
 s.resize(columns*stepW+16,Math.ceil(s.children.length/columns)*stepH+16);
 s.x=si<2?0:si===2?720:1440;s.y=bottom+(si===1?Math.ceil(library[0]?.height||400)+80:0);
 library.push({id:s.id,name:s.name,variants:s.children.length,width:s.width,height:s.height,normalDefault:s.defaultVariant.id});
}
await figma.setCurrentPageAsync(page);
const fieldState=byName.get('interface/colorPalette/fieldState'),stateAlias={type:'VARIABLE_ALIAS',id:fieldState.id},fixedResources=['59:755','59:2529'];
const menuIds=new Set(),valueIds=new Set([...byName].filter(([name])=>/^rascunho\/feature\/.+\/value$/.test(name)||/^aplicado\/feature\/.+\/value$/.test(name)).map(([,v])=>v.id));
function destinations(actions,out=[]){for(const a of actions||[]){if(a.type==='NODE')out.push(a.destinationId);if(a.type==='CONDITIONAL')for(const b of a.conditionalBlocks||[])destinations(b.actions,out)}return out;}
function translate(s){return s.replace(/Character Variant\s*(\d+)/g,'Alternativa de caractere $1').replace(/^Alternate\s+(\d+)$/,'Alternativa $1');}
function rewrite(actions){return(actions||[]).map(a=>{
 const out={...a};
 if(a.type==='CONDITIONAL')out.conditionalBlocks=a.conditionalBlocks.map(b=>({...b,actions:rewrite(b.actions)}));
 if(a.type==='SET_VARIABLE'&&valueIds.has(a.variableId)&&a.variableValue.type==='STRING'){
  const raw=a.variableValue.value;out.variableValue={...a.variableValue,value:raw==='Herdado / padrão'?'Desativado':translate(raw)};
 }return out;
});}
const bound=[],origins=[];
for(const id of ['47:3','59:1795']){
 const root=await figma.getNodeByIdAsync(id),body=root.findOne(n=>n.name==='Rolagem · Fonte');
 const inputIds=[];
 for(const n of body.findAllWithCriteria({types:['INSTANCE']})){
  if(n.name.startsWith('Origem')||n.name.startsWith('Menu de herança'))continue;
  const group=await n.getMainComponentAsync();
  if(n.componentProperties.Estado||affectedSets.includes(group?.parent?.id))inputIds.push(n.id);
 }
 for(const inputId of inputIds){const n=await figma.getNodeByIdAsync(inputId);if(!n)continue;n.setProperties({Estado:stateAlias});bound.push(n.id);}
 const reset=root.children.find(n=>n.name==='Herdar caractere');reset.setProperties({Estado:stateAlias});bound.push(reset.id);
}
for(const rootId of fixedResources){
 const root=await figma.getNodeByIdAsync(rootId),list=root.findOne(n=>n.name==='Catálogo OpenType · rolagem');
 for(const content of list.children){
  const group=content.children.find(n=>n.name==='Ligaturas · preferências do texto');group.setProperties({Estado:stateAlias});bound.push(group.id);
  const title=content.children.find(n=>n.name==='Cabeçalho · catálogo de recursos');
  if(title){const header=figma.createFrame();content.insertChild(1,header);header.name='Cabeçalho · outros recursos';header.resize(592,44);header.fills=[];header.appendChild(title);title.x=12;title.y=12;title.resize(568,20);}
  content.resize(592,content.children.reduce((sum,n)=>sum+n.height,0));
 }
 const controls=list.findAllWithCriteria({types:['INSTANCE']}).filter(n=>n.reactions?.length);
 for(const n of controls){
  if(n.name.startsWith('Origem')){
   const ids=destinations(n.reactions.flatMap(r=>r.actions||[]));const target=ids.find(Boolean);if(target){await click(n,[nav(target)]);menuIds.add(target);origins.push(n.id);}
  }else if(n.componentProperties?.Estado){n.setProperties({Estado:stateAlias});bound.push(n.id);for(const id of destinations(n.reactions.flatMap(r=>r.actions||[])))menuIds.add(id);}
 }
}
// Source menus remain consultable in linked styles; write/reset entries are unavailable and guarded.
let menuWrites=0,translated=0;
for(const id of menuIds){
 const m=await figma.getNodeByIdAsync(id);if(!m)continue;
 for(const t of m.findAllWithCriteria({types:['TEXT']})){
  const next=translate(t.characters);if(next!==t.characters){if(t.fontName!==figma.mixed)await figma.loadFontAsync(t.fontName);t.characters=next;translated++;}
 }
 for(const n of m.findAllWithCriteria({types:['INSTANCE']}).filter(n=>n.reactions?.length)){
  const acts=n.reactions.flatMap(r=>r.actions||[]);
  const raw=JSON.stringify(acts),touchesFeature=[...byName].some(([name,v])=>name.startsWith('rascunho/feature/')&&raw.includes(v.id));
  if(touchesFeature&&n.name==='Herdado / padrão'){const parent=n.parent;n.remove();if(parent.type==='FRAME')parent.resize(parent.width,Math.max(44,parent.height-36));continue;}
  if(touchesFeature){
   await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:flattenActions([when(eq(D('linked'),false),rewrite(r.actions||[]),[close])])})));
   if(n.componentProperties?.Estado)n.setProperties({Estado:stateAlias});menuWrites++;
  }
 }
}
// Value fields show the effective option. Origin remains exclusively in ⋯.
for(const v of byName.values())if(valueIds.has(v.id)){const value=Object.values(v.valuesByMode)[0];if(value==='Herdado / padrão')v.setValueForMode(collection.defaultModeId,'Desativado');}
for(const id of fixedResources){
 const root=await figma.getNodeByIdAsync(id);
 for(const n of root.findAll(n=>!!n.reactions?.length)){await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:rewrite(r.actions||[])})));}
}
// Correct loading transitions and give loading/error the same three-tab header.
const states=[];
for(const[loadingId,errorId,rootId]of[['91:4296','91:5162','59:755'],['91:9007','91:9873','59:2529']]){
 const main=await figma.getNodeByIdAsync(rootId),subnav=main.findOne(n=>n.name==='Abas · Fonte completa'),caption=main.children.find(n=>n.id==='59:935'||n.id==='59:2709');
 caption.name='Consultar fonte';
 for(const stateId of[loadingId,errorId]){
  const state=await figma.getNodeByIdAsync(stateId);
  for(const n of [...state.children].filter(n=>((n.y>=128&&n.y<=180&&n.x<640&&['INSTANCE','FRAME'].includes(n.type))||n.name==='Consultar fonte'))){n.remove();}
  const newNav=subnav.clone();state.appendChild(newNav);newNav.x=subnav.x;newNav.y=subnav.y;
  const cap=caption.clone();state.appendChild(cap);cap.x=caption.x;cap.y=caption.y;
  states.push(state.id);
 }
 const loading=await figma.getNodeByIdAsync(loadingId),failure=byName.get('interface/catalogFailure');
 await loading.setReactionsAsync(loading.reactions.map(r=>r.trigger.type==='AFTER_TIMEOUT'?{...r,actions:flattenActions([...refreshCatalog(),when(eq(failure,true),[{...nav(errorId),navigation:'NAVIGATE'}],[{...nav(rootId),navigation:'NAVIGATE'}])])}:r));
}
return {library,boundCount:bound.length,originsConsultable:origins.length,featureMenus:menuIds.size,menuWritesGuarded:menuWrites,translated,states,implementationChanged:false};


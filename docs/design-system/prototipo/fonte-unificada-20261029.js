// Autoria Figma: substituir os dois quadros existentes. Não altera o aplicativo.
const page = await figma.getNodeByIdAsync('47:2');
await figma.setCurrentPageAsync(page);
const vars = await figma.variables.getLocalVariablesAsync();
const byName = new Map(vars.map(v => [v.name, v]));
const need = name => { const v = byName.get(name); if (!v) throw Error('Variável ausente: ' + name); return v; };
const family = need('rascunho/family'), bold = need('rascunho/bold'), italic = need('rascunho/italic');
const collection = await figma.variables.getVariableCollectionByIdAsync(family.variableCollectionId);
let heightVar = byName.get('interface/fontUnified/resourcesHeight');
if (!heightVar) heightVar = figma.variables.createVariable('interface/fontUnified/resourcesHeight', collection, 'FLOAT');
heightVar.setValueForMode(collection.defaultModeId, 2364);
const alias = v => ({type:'VARIABLE_ALIAS', resolvedType:v.resolvedType, value:{type:'VARIABLE_ALIAS', id:v.id}});
const literal = value => ({type:typeof value==='boolean'?'BOOLEAN':typeof value==='number'?'FLOAT':'STRING', resolvedType:typeof value==='boolean'?'BOOLEAN':typeof value==='number'?'FLOAT':'STRING', value});
const set = (v,value) => ({type:'SET_VARIABLE', variableId:v.id, variableValue:literal(value)});
const copy = (to,from) => ({type:'SET_VARIABLE',variableId:to.id,variableValue:alias(from)});
const eq = (v,value) => ({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'EQUALS',expressionArguments:[alias(v),literal(value)]}});
const and = (...conditions) => conditions.reduce((a,b)=>({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[a,b]}}));
const when = (condition,actions) => ({type:'CONDITIONAL',conditionalBlocks:[{condition,actions},{actions:[]}]});
const faces = [
 ['Minion 3',false,false,'Minion3-Regular'],['Minion 3',true,false,'Minion3-Bold'],
 ['Minion 3',false,true,'Minion3-Italic'],['Minion 3',true,true,'Minion3-BoldItalic'],
 ['Source Serif 4',false,false,'SourceSerif4-Regular'],['Source Serif 4',true,false,'SourceSerif4-Bold'],
 ['Source Serif 4',false,true,'SourceSerif4-Italic'],['Source Serif 4',true,true,'SourceSerif4-BoldItalic'],
 ['Zapf Dingbats',false,false,'ZapfDingbatsITC']
];
const catalogSpecs = [
 ['MinionRegular','Minion 3',false,2364],['MinionItalic','Minion 3',true,2260],
 ['SourceRegular','Source Serif 4',false,1376],['SourceItalic','Source Serif 4',true,1324],
 ['ZapfEmpty','Zapf Dingbats',null,200]
];
function refresh() {
 const actions = [set(need('interface/fontResourceCatalog/slot'),'Latina básica'),
  copy(need('interface/fontResourceCatalog/family'),family),copy(need('interface/fontResourceCatalog/bold'),bold),
  copy(need('interface/fontResourceCatalog/italic'),italic),copy(need('interface/resolvedFace'),family)];
 for (const [key,ff,ii,height] of catalogSpecs) {
  const condition = ii===null?eq(family,ff):and(eq(family,ff),eq(italic,ii));
  actions.push({type:'SET_VARIABLE',variableId:need('interface/catalog/'+key).id,variableValue:condition});
  actions.push(when(condition,[set(heightVar,height)]));
 }
 for (const [ff,bb,ii,face] of faces) actions.push(when(ff==='Zapf Dingbats'?eq(family,ff):and(eq(family,ff),eq(bold,bb),eq(italic,ii)),[set(need('interface/resolvedFace'),face)]));
 return actions;
}
const targets = new Map([['59:755','47:3'],['91:4296','47:3'],['91:5162','47:3'],['59:2529','59:1795'],['91:9007','59:1795'],['91:9873','59:1795']]);
let rewired=0, refreshed=0;
function rewrite(value) {
 if (!value || typeof value!=='object') return value;
 if (Array.isArray(value)) return value.map(rewrite);
 const out = Object.fromEntries(Object.entries(value).map(([k,v])=>[k,rewrite(v)]));
 if (typeof out.destinationId==='string' && targets.has(out.destinationId)) {out.destinationId=targets.get(out.destinationId);rewired++;}
 return out;
}
async function patch(node, addRefresh=false) {
 if (!node?.reactions?.length) return;
 const original=JSON.parse(JSON.stringify(node.reactions));
 const before=rewired;
 const next=rewrite(original);
 if (addRefresh) for (const r of next) {
  if (['ON_CLICK','AFTER_TIMEOUT'].includes(r.trigger?.type)) {
   r.actions=[...(r.actions||[]),...refresh()]; delete r.action; refreshed++;
  }
 }
 if (before!==rewired || addRefresh) await node.setReactionsAsync(next);
}
await figma.loadFontAsync({family:'Inter',style:'Regular'});
await figma.loadFontAsync({family:'Inter',style:'Medium'});
const info=[
 {root:'47:3',resources:'59:755',scroll:'327:15125',basic:'327:15126',scripts:'327:15151',tabs:'327:15127',list:'59:948',face:'91:4295',title:'374:16714',reset:'59:949'},
 {root:'59:1795',resources:'59:2529',scroll:'327:16633',basic:'327:16634',scripts:'327:16659',tabs:'327:16635',list:'59:2720',face:'91:9006',title:'374:17022',reset:'59:2721'}
];
const visitedMasters=new Set(), result=[];
for (const spec of info) {
 const root=await figma.getNodeByIdAsync(spec.root), scroll=await figma.getNodeByIdAsync(spec.scroll), basic=await figma.getNodeByIdAsync(spec.basic);
 if (!root?.parent || !scroll?.parent || !basic?.parent) throw Error('Quadro existente ausente: '+spec.root);
 const scripts=await figma.getNodeByIdAsync(spec.scripts); if (scripts?.parent) scripts.remove();
 const tabs=await figma.getNodeByIdAsync(spec.tabs); if (tabs?.parent) tabs.remove();
 for (const n of [...root.children]) if (n.name==='Separador · subabas laterais') n.remove();
 root.name='Protótipo · Fonte · '+(spec.root==='47:3'?'Claro':'Escuro');
 scroll.name='Rolagem · Fonte e recursos'; scroll.x=24;scroll.y=144;scroll.resize(624,496);scroll.clipsContent=true;scroll.overflowDirection='VERTICAL';
 basic.name='Fonte · Configuração';basic.setBoundVariable('visible',null);basic.visible=true;basic.x=0;basic.y=0;basic.resize(624,312);basic.clipsContent=false;
 for (const n of basic.children) {
  const oldX=n.x, oldY=n.y;
  if (n.name==='Origem · família') n.x=460;
  else if (n.name==='Origem · tamanho') n.x=580;
  else if (n.name==='Origem · tachado') n.x=396;
  else if (n.name==='Origem · caixa') n.x=552;
  else if (n.name==='Menu de herança · Formatação') n.x=128;
  else if (oldX===24) n.x=12;
  else if (oldX===164) n.x=168;
  else if (oldX===200 && n.name==='Seleção · Subscrito') n.x=204;
  else if (oldX===172) n.x=200;
  else if (oldX===248) n.x=276;
  else if (oldX===204) n.x=220;
  else if (oldX===304) n.x=324;
  else if (oldX===384) n.x=428;
  else if (oldX===444) n.x=480;
  else if (oldX===452) n.x=516;
  else if (oldX===528) n.x=592;
  else if (n.name.startsWith('Seleção ·') && oldX<130) n.x=oldX-12;
  const ys=new Map([[88,80],[96,88],[120,112],[122,114],[192,156],[216,176],[240,200],[288,252],[320,272],[328,280],[336,288],[424,304]]);
  if (ys.has(oldY)) n.y=ys.get(oldY);
  if (n.name==='Família' && n.type==='INSTANCE') n.resize(480,32);
  if (['Cor do texto · paleta','Realce · paleta','Fundo do caractere · paleta'].includes(n.name)) n.resize(184,32);
  if (n.type==='RECTANGLE' && n.name.startsWith('Separador')) {n.x=12;n.resize(600,1);}
  if (n.name==='Fundo do caractere' && n.type==='TEXT') n.resize(184,n.height);
  if (n.name==='Valor fora do intervalo permitido.') n.resize(600,n.height);
 }
 const preview=root.children.find(n=>n.name==='Prévia · folha');preview.x=696;preview.y=184;preview.resize(320,420);
 for (const n of preview.children) {
  if (n.type==='TEXT') {n.x=32;n.resize(256,n.height);if(n.name==='Aa')n.y=32;else if(n.name==='0123456789')n.y=344;else n.y=160;}
  else if (n.name==='Fundo de caractere · amostra Aa') {n.x=32;n.y=32;}
 }
 root.children.find(n=>n.name==='Prévia').x=696;
 const divider=root.children.find(n=>n.name==='Separador · prévia');divider.x=672;divider.y=144;divider.resize(1,496);
 const list=await figma.getNodeByIdAsync(spec.list);scroll.appendChild(list);list.name='Recursos OpenType · conteúdo';list.x=0;list.y=360;list.resize(624,2364);list.setBoundVariable('height',heightVar);list.overflowDirection='NONE';list.clipsContent=false;
 for (const catalog of list.children) {
  catalog.resize(624,catalog.height);
  for (const row of catalog.children) {
   const oldWidth=row.width;row.resize(624,row.height);
   if(row.name==='Ligaturas · preferências do texto') {
    const master=await row.getMainComponentAsync();const setNode=master.parent;
    for(const m of setNode.children) if(!visitedMasters.has(m.id)) {
     visitedMasters.add(m.id);m.resize(624,136);
     for(const line of m.children) {
      if(line.type!=='FRAME')continue;line.resize(600,32);
      if(line.name.startsWith('Linha ·')) for(const holder of line.children){holder.resize(292,32);for(const cb of holder.children)if(cb.type==='INSTANCE')cb.resize(292,32);}
     }
    }
   } else if(row.type==='FRAME') {
    const selector=row.children.some(c=>c.type==='INSTANCE' && !c.name.startsWith('Origem') && c.width>80);
    for(const child of row.children) {
     if(child.name.startsWith('Origem')) child.x=584;
     else if(child.type==='INSTANCE' && child.width>80) child.x=408;
     else if(child.type==='FRAME' && child.name.startsWith('Alternar')) child.x=540;
     if(child.type==='TEXT' && child.x<=12) {child.x=12;child.resize(row.name.startsWith('Cabeçalho')?600:selector?384:516,child.height);}
    }
   }
  }
 }
 const title=await figma.getNodeByIdAsync(spec.title);scroll.appendChild(title);title.characters='Recursos da fonte';title.name='Recursos da fonte';title.x=12;title.y=328;title.resize(300,20);
 const face=await figma.getNodeByIdAsync(spec.face);scroll.appendChild(face);face.x=332;face.y=328;face.resize(236,20);face.textAlignHorizontal='RIGHT';
 const reset=await figma.getNodeByIdAsync(spec.reset);scroll.appendChild(reset);reset.name='Restaurar recursos da fonte';reset.x=580;reset.y=320;reset.resize(32,32);
 const label=reset.findOne(n=>n.type==='TEXT');await figma.loadFontAsync(label.fontName);label.characters='↶';
 await patch(reset,true);
 const bar=basic.children.find(n=>n.name==='ONLYOFFICE / Barra de formato');if(bar)for(const control of bar.children)await patch(control,true);
 await patch(root,true);
 result.push({root:root.id,scroll:scroll.id,catalog:list.id,preview:{x:696,y:184,width:320,height:420},contentWidth:624});
}
// Vínculos ao antigo painel Recursos passam para o quadro unificado.
for(const root of [...page.children]) {
 await patch(root);
 if (/^Protótipo ·|^Estado · Recursos/.test(root.name)) {
  const nav=root.children?.find(n=>n.name==='Navegação de abas');
  const font=nav?.children?.find(n=>n.name==='Aba · Fonte');await patch(font,true);
  await patch(root.children?.find(n=>n.name==='Alternar tema'));
 }
}
const launcher=await figma.getNodeByIdAsync('130:6239');for(const n of launcher.findAll(n=>n.reactions?.length))await patch(n,true);
for(const id of ['84:1625','84:3055']) {const menu=await figma.getNodeByIdAsync(id);for(const n of menu.findAll(n=>n.reactions?.length))await patch(n,true);}
const failure=await figma.getNodeByIdAsync('130:6334');if(failure?.parent?.name?.startsWith('Falha de descoberta'))failure.parent.remove();
const removed=[];
for(const n of [...page.children]) if(n.name.startsWith('Overlay · Fonte por escrita ·') || ['374:16715','374:17023','59:755','59:2529','91:4296','91:5162','91:9007','91:9873'].includes(n.id)) {removed.push({id:n.id,name:n.name});n.remove();}
figma.currentPage.selection=[await figma.getNodeByIdAsync('47:3')];figma.viewport.scrollAndZoomIntoView(figma.currentPage.selection);
return {frames:result,heightVariable:heightVar.id,rewired,refreshed,removed,mastersUpdated:[...visitedMasters],scope:'Substituição em dois quadros existentes; sem nova prancha de conceito e sem alteração do aplicativo.'};

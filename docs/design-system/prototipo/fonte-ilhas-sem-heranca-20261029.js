// Evolução dos quadros Fonte existentes; somente Figma.
const page=await figma.getNodeByIdAsync('47:2');await figma.setCurrentPageAsync(page);
await figma.loadFontAsync({family:'Inter',style:'Regular'});await figma.loadFontAsync({family:'Inter',style:'Medium'});
const heightId='VariableID:885:7394', menus=new Set(['374:16745','374:17053']), selectorMenus=new Set(), removed=[], updatedMasters=new Set();
function destinations(v,out){if(!v||typeof v!=='object')return;if(typeof v.destinationId==='string')out.add(v.destinationId);if(Array.isArray(v))v.forEach(x=>destinations(x,out));else Object.values(v).forEach(x=>destinations(x,out));}
function inInstance(n,root){for(let p=n.parent;p&&p!==root;p=p.parent)if(p.type==='INSTANCE')return true;return false;}
function attached(n,root){for(let p=n;p;p=p.parent)if(p===root)return true;return false;}
function formatVisual(n,root){for(let p=n.parent;p&&p!==root;p=p.parent)if(['ONLYOFFICE / Barra de formato','Grupo · posição da fonte'].includes(p.name))return true;return false;}
function strip(v){
 if(!v||typeof v!=='object')return v;
 if(v.type==='SET_VARIABLE'&&v.variableId===heightId)return undefined;
 if(Array.isArray(v))return v.map(strip).filter(x=>x!==undefined);
 const out={};for(const[k,value]of Object.entries(v)){const next=strip(value);if(next!==undefined)out[k]=next;}
 if(out.type==='CONDITIONAL'&&out.conditionalBlocks?.every(b=>!b.actions?.length))return undefined;
 return out;
}
async function stripHeight(n){if(!n?.reactions?.length)return;const original=JSON.parse(JSON.stringify(n.reactions));if(!JSON.stringify(original).includes(heightId))return;const next=strip(original);for(const r of next)if(r.actions)delete r.action;await n.setReactionsAsync(next);}
function styleCard(card,source){card.fills=JSON.parse(JSON.stringify(source.fills));card.strokes=JSON.parse(JSON.stringify(source.strokes));card.strokeWeight=1;card.strokeAlign='INSIDE';card.cornerRadius=6;card.clipsContent=false;}
function card(parent,name,y,h,source){const n=figma.createFrame();parent.appendChild(n);n.name=name;n.layoutMode='NONE';n.x=0;n.y=y;n.resize(624,h);styleCard(n,source);return n;}
const result=[];
for(const spec of [{root:'47:3',scroll:'327:15125',basic:'327:15126',list:'59:948',face:'91:4295'},{root:'59:1795',scroll:'327:16633',basic:'327:16634',list:'59:2720',face:'91:9006'}]){
 const root=await figma.getNodeByIdAsync(spec.root),scroll=await figma.getNodeByIdAsync(spec.scroll),basic=await figma.getNodeByIdAsync(spec.basic),list=await figma.getNodeByIdAsync(spec.list);
 const catalogs=[...list.children],style=catalogs[0].children.find(n=>n.name==='Ligaturas · preferências do texto');
 // Coletar os destinos antes de apagar os botões, inclusive os overrides nas instâncias.
 for(const n of root.findAll(n=>['FRAME','INSTANCE'].includes(n.type)&&/^(Origem|Menu de herança|Herdar caractere|Restaurar recursos)/i.test(n.name))){
  if(formatVisual(n,root))continue;
  destinations(n.reactions,menus);
  if(attached(n,root)&&!inInstance(n,root)){removed.push({id:n.id,name:n.name});n.remove();}
 }
 // Ligaturas: título da ilha, quatro opções, sem menu de origem ou reset.
 const master=await style.getMainComponentAsync();
 for(const m of master.parent.children)if(!updatedMasters.has(m.id)){
  updatedMasters.add(m.id);
  const head=m.children.find(n=>n.name==='Cabeçalho · ligaturas');
  for(const child of [...head.children])if(child.type!=='TEXT'){destinations(child.reactions,menus);child.remove();}
  const title=head.children.find(n=>n.type==='TEXT');await figma.loadFontAsync(title.fontName);title.characters='Recursos da fonte';title.name='Recursos da fonte';title.layoutSizingHorizontal='FIXED';title.resize(300,20);
  head.resize(600,20);m.resize(624,124);
 }
 for(const catalog of catalogs){
  const children=[...catalog.children],ligatures=children.find(n=>n.name==='Ligaturas · preferências do texto');
  const others=figma.createFrame();catalog.appendChild(others);others.name='Outros recursos da fonte';others.layoutMode='VERTICAL';others.primaryAxisSizingMode='FIXED';others.counterAxisSizingMode='FIXED';others.itemSpacing=0;others.paddingBottom=12;others.resize(624,100);styleCard(others,ligatures);
  for(const row of children.filter(n=>n!==ligatures)){
   if(row.type==='FRAME'){
    for(const n of [...row.children]){
     if(n.name.startsWith('Origem')){destinations(n.reactions,menus);removed.push({id:n.id,name:n.name});n.remove();}
     else if(n.type==='INSTANCE'&&n.width>80)destinations(n.reactions,selectorMenus);
    }
    const selector=row.children.some(n=>n.type==='INSTANCE'&&n.width>80);
    for(const n of row.children){
     if(n.type==='INSTANCE'&&n.width>80)n.x=448;
     else if(n.type==='FRAME'&&n.name.startsWith('Alternar'))n.x=580;
     if(n.type==='TEXT'&&n.x<=12){n.x=12;n.resize(row.name.startsWith('Cabeçalho')?600:selector?424:556,n.height);}
    }
   }
   if(row.type==='TEXT'){
    const wrap=figma.createFrame();others.appendChild(wrap);wrap.name='Aviso · Recursos disponíveis';wrap.fills=[];wrap.resize(624,row.height);wrap.appendChild(row);row.x=12;row.y=0;row.resize(600,row.height);
   }else others.appendChild(row);
  }
  others.resize(624,others.children.reduce((h,n)=>h+n.height,0)+12);others.primaryAxisSizingMode='AUTO';
  catalog.layoutMode='VERTICAL';catalog.primaryAxisSizingMode='FIXED';catalog.counterAxisSizingMode='FIXED';catalog.itemSpacing=12;catalog.paddingTop=0;catalog.paddingBottom=0;catalog.paddingLeft=0;catalog.paddingRight=0;
  catalog.resize(624,ligatures.height+12+others.height);catalog.primaryAxisSizingMode='AUTO';ligatures.resize(624,124);
 }
 // Auto-layout nativo: somente o catálogo visível participa da altura.
 list.setBoundVariable('height',null);list.layoutMode='VERTICAL';list.primaryAxisSizingMode='FIXED';list.counterAxisSizingMode='FIXED';list.itemSpacing=0;list.paddingTop=0;list.paddingBottom=0;list.paddingLeft=0;list.paddingRight=0;list.resize(624,1);list.primaryAxisSizingMode='AUTO';list.y=356;list.overflowDirection='NONE';list.clipsContent=false;
 const oldTitle=scroll.children.find(n=>n.name==='Recursos da fonte');if(oldTitle)oldTitle.remove();
 const face=await figma.getNodeByIdAsync(spec.face);face.x=332;face.y=369;face.resize(280,20);
 const existing=[...basic.children];
 const first=card(basic,'Fonte · Família e formato',0,164,style),colors=card(basic,'Fonte · Cores',176,92,style),measures=card(basic,'Fonte · Espaçamento',280,64,style);
 for(const n of existing){
  if(n.name.startsWith('Separador ·')){n.remove();continue;}
  if(n.name==='Valor fora do intervalo permitido.'){n.y=336;basic.appendChild(n);continue;}
  const x=n.x,y=n.y;
  if(/^(Cor$|Realce$|Fundo do caractere$|Cor do texto · paleta$|Realce · paleta$|Fundo do caractere · paleta$)/.test(n.name)){
   colors.appendChild(n);n.x=x;n.y=n.type==='TEXT'?12:36;
  }else if(/Espaçamento|Deslocamento/.test(n.name)){
   measures.appendChild(n);n.x=x;n.y=n.type==='TEXT'?24:n.name.startsWith('Diminuir')?32:16;
  }else{
   first.appendChild(n);n.x=x;n.y=y===8?12:y===88?92:y===112?116:y===114?118:y;
  }
 }
 basic.resize(624,344);
 const status=root.children.find(n=>n.name==='Estado de aplicação');if(status){status.x=24;status.resize(624,20);status.textAlignHorizontal='CENTER';}
 for(const n of basic.findAll(n=>n.reactions?.length)){await stripHeight(n);destinations(n.reactions,selectorMenus);}
 result.push({root:root.id,cards:[first.id,colors.id,measures.id],catalogs:catalogs.length});
}
// Remover os popups exclusivos dos botões de herança apagados.
const removedMenus=[];
for(const id of menus){const m=await figma.getNodeByIdAsync(id);if(m?.parent===page&&/^Overlay|^Paleta/.test(m.name)&&/Origem|Herdar|herança|Restaurar/i.test(m.name)){removedMenus.push({id:m.id,name:m.name});m.remove();}}
// Nos seletores restantes, não oferecer ações de herança.
let menuOptions=0;
for(const id of selectorMenus){
 const root=await figma.getNodeByIdAsync(id);if(root?.parent!==page||!/^Overlay|^Paleta/.test(root.name))continue;
 for(const n of root.findAll(n=>['INSTANCE','FRAME'].includes(n.type)&&/herd|herança|restaurar/i.test(n.name))){
  if(!attached(n,root)||inInstance(n,root))continue;const parent=n.parent;n.remove();menuOptions++;
  if(parent?.type==='FRAME'&&parent.layoutMode==='VERTICAL')parent.primaryAxisSizingMode='AUTO';
 }
 for(const n of root.findAll(n=>n.reactions?.length))await stripHeight(n);
}
// Apagar a antiga projeção manual de altura e suas ações; o auto-layout assume o cálculo.
for(const root of page.children){
 await stripHeight(root);
 if(root.type==='FRAME'&&root.name.startsWith('Protótipo ·')){
  const nav=root.children.find(n=>n.name==='Navegação de abas');const font=nav?.children.find(n=>n.name==='Aba · Fonte');await stripHeight(font);
 }
}
const launcher=await figma.getNodeByIdAsync('130:6239');for(const n of launcher.findAll(n=>n.reactions?.length))await stripHeight(n);
for(const id of ['84:1625','84:3055']){const m=await figma.getNodeByIdAsync(id);for(const n of m.findAll(n=>n.reactions?.length))await stripHeight(n);}
const height=await figma.variables.getVariableByIdAsync(heightId);if(height)height.remove();
figma.currentPage.selection=[await figma.getNodeByIdAsync('47:3')];figma.viewport.scrollAndZoomIntoView(figma.currentPage.selection);
return {frames:result,removedButtons:removed.length,removedMenus:removedMenus.length,removedMenuOptions:menuOptions,examplesRemoved:removed.slice(0,8),mastersUpdated:[...updatedMasters],nativeHeight:'auto-layout',scope:'Cinco ilhas na Fonte; sem botões de herança, sem novas pranchas e sem alterar o aplicativo.'};

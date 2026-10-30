// Integração dos quadros existentes no arquivo principal. Sem código do aplicativo.
const page=await figma.getNodeByIdAsync('47:2');await figma.setCurrentPageAsync(page);
const bodyIds=['47:3','59:1795','59:242','59:2018','59:425','59:2201','59:951','59:2723','59:1169','59:2930','59:1610','59:3353'];
const nums=await Promise.all(['903:12915','903:14285'].map(id=>figma.getNodeByIdAsync(id)));
const tablePage=await figma.getNodeByIdAsync('602:2');
if(page.children.some(n=>n.name==='ONLYOFFICE / Menu de estilos do editor'))throw Error('Integração já iniciada; inspecionar antes de repetir');
const variables=await figma.variables.getLocalVariablesAsync();
const navCollection=variables.find(v=>v.name==='styleMenu'&&v.variableCollectionId==='VariableCollectionId:917:227')?.variableCollectionId;
if(!navCollection)throw Error('Estados locais de Numeração ausentes');
const nav=Object.fromEntries(variables.filter(v=>v.variableCollectionId===navCollection).map(v=>[v.name,v]));
const set=(v,value)=>({type:'SET_VARIABLE',variableId:v.id,variableValue:{type:v.resolvedType,resolvedType:v.resolvedType,value}});
const go=(id,navigation='NAVIGATE',position)=>({type:'NODE',destinationId:id,navigation,transition:null,resetVideoPosition:false,resetScrollPosition:false,resetInteractiveComponents:false,...(position?{overlayRelativePosition:position}:{})});
const click=actions=>[{trigger:{type:'ON_CLICK'},actions}];
const textKey=n=>Object.entries(n.componentProperties||{}).find(([k,p])=>k.startsWith('Rótulo#')&&p.type==='TEXT')?.[0]||Object.entries(n.componentProperties||{}).find(([k,p])=>p.type==='TEXT')?.[0];
const label=n=>{const k=textKey(n);return k?String(n.componentProperties[k].value):'';};
const fontMap=new Map();for(const n of [...nums,...await Promise.all(bodyIds.map(id=>figma.getNodeByIdAsync(id)))])for(const t of n.findAllWithCriteria({types:['TEXT']}))if(t.fontName!==figma.mixed)fontMap.set(JSON.stringify(t.fontName),t.fontName);
await Promise.all([...fontMap.values()].map(f=>figma.loadFontAsync(f)));
// A Tabela existente já está no arquivo principal: mover mantém IDs, estados e componentes.
const tableMoved=[];if(tablePage){for(const n of [...tablePage.children]){page.appendChild(n);tableMoved.push(n.id);}tablePage.flowStartingPoints=[];tablePage.remove();}
const tables=await Promise.all(['605:383','605:1096'].map(id=>figma.getNodeByIdAsync(id)));
const menus=[];
for(let themeIndex=0;themeIndex<2;themeIndex++){
 const theme=themeIndex?'Escuro':'Claro',num=nums[themeIndex],general=themeIndex?'59:2201':'59:425',tableStart=themeIndex?'617:389':'617:373';
 const nativeMenu=num.children.find(n=>n.name==='Menu · estilos · '+theme),nativeItems=[...nativeMenu.children];
 const popup=figma.createComponent();page.appendChild(popup);popup.name='Tema='+theme;
 popup.layoutMode='NONE';popup.resize(244,160);popup.x=175000+themeIndex*300;popup.y=158000;popup.fills=nativeMenu.fills;popup.strokes=nativeMenu.strokes;popup.cornerRadius=6;popup.clipsContent=true;
 const labels=['Corpo de texto','Lista editorial','Lista de títulos','Tabela editorial'];
 function numberedActions(source){
  const actions=JSON.parse(JSON.stringify(source.reactions[0].actions||[source.reactions[0].action]));
  const conditional=actions.find(a=>a.type==='CONDITIONAL');
  if(conditional?.conditionalBlocks[0]?.actions)conditional.conditionalBlocks[0].actions.push(go(num.id));
  return [set(nav.numbering,true),set(nav.general,false),...actions];
 }
 for(let i=0;i<labels.length;i++){
  const row=nativeItems[Math.max(0,Math.min(1,i-1))].clone();popup.appendChild(row);row.name='Escolher estilo · '+labels[i];row.setProperties({[textKey(row)]:labels[i]});row.x=0;row.y=i*40;row.resize(244,40);
  const actions=i===0?[set(nav.styleMenu,false),set(nav.styleGuard,false),go(general)]:i===3?[set(nav.styleMenu,false),set(nav.styleGuard,false),go(tableStart)]:numberedActions(nativeItems[i-1]);
  await row.setReactionsAsync(click(actions));
 }
 menus.push(popup.id);
 // O seletor de Numeração conserva seu aviso de rascunho e ganha os outros contextos.
 nativeMenu.layoutMode='NONE';nativeMenu.resize(244,160);nativeMenu.x=640;nativeMenu.y=56;
 for(let i=0;i<2;i++){nativeItems[i].x=0;nativeItems[i].y=40+i*40;}
 for(const[i,name,dest]of [[0,'Corpo de texto',general],[3,'Tabela editorial',tableStart]]){
  const row=nativeItems[0].clone();nativeMenu.appendChild(row);row.name='Escolher estilo · '+name;row.setProperties({[textKey(row)]:name});row.x=0;row.y=i*40;row.resize(244,40);await row.setReactionsAsync(click([set(nav.styleMenu,false),set(nav.styleGuard,false),go(dest)]));
 }
 const nativeHeader=num.children.find(n=>n.name==='Seletor de estilos · cabeçalho');nativeHeader.x=640;nativeHeader.y=20;nativeHeader.resize(244,32);
 // As telas de parágrafo e tabela reutilizam o seletor nativo, com um menu compartilhado.
 for(const id of [...bodyIds.filter((id,i)=>i%2===themeIndex),tables[themeIndex].id]){
  const root=await figma.getNodeByIdAsync(id),h=nativeHeader.clone();root.appendChild(h);h.name='Seletor de estilos · cabeçalho';h.x=640;h.y=20;h.resize(244,32);h.setProperties({[textKey(h)]:root.id===tables[themeIndex].id?'Tabela editorial':'Corpo de texto'});await h.setReactionsAsync(click([set(nav.styleMenu,true)]));const close=figma.createFrame();root.appendChild(close);close.name='Fechar seletor de estilos';close.resize(1040,704);close.x=0;close.y=0;close.fills=[];close.strokes=[];close.setBoundVariable('visible',nav.styleMenu);await close.setReactionsAsync(click([set(nav.styleMenu,false)]));const instance=popup.createInstance();root.appendChild(instance);instance.name='Menu · Estilos do editor';instance.x=640;instance.y=56;instance.setBoundVariable('visible',nav.styleMenu);
 }
 for(const root of [num,tables[themeIndex],...await Promise.all(bodyIds.filter((id,i)=>i%2===themeIndex).map(id=>figma.getNodeByIdAsync(id)))])for(const n of root.children.filter(n=>n.type==='INSTANCE'))if(label(n)===(themeIndex?'Claro':'Escuro')){n.x=904;n.y=20;n.resize(112,32);}
 // A barra de formatação tinha glifos ainda centrados no segmento antigo de56px.
 const toolbar=num.children.find(n=>n.name==='XFormatToolbar');
 for(const[i,instance]of toolbar.children.filter(n=>n.type==='INSTANCE').entries()){
  const rx=JSON.stringify(instance.reactions),b=instance.detachInstance();b.name=['Negrito do marcador','Itálico do marcador','Sublinhado do marcador'][i];b.x=i*36;b.y=0;b.resize(32,32);b.cornerRadius=6;b.clipsContent=true;
  for(const n of b.children){if(n.name==='Origem · botão'){n.x=0;n.y=0;n.resize(32,32);n.name='Superfície do controle';}else if(n.name==='Origem · ícone'){n.x=6;n.y=6;n.resize(20,20);n.name='Glifo do controle';}}
  if(JSON.stringify(b.reactions)!==rx)throw Error('Ação de formato alterada');
 }
 for(const[i,n]of toolbar.children.filter(n=>n.name.startsWith('Selecionado ·')).entries()){n.x=i*36+1;n.y=1;n.resize(30,30);n.cornerRadius=5;}
 for(const caption of num.children.filter(n=>n.type==='TEXT'&&n.name==='Source Serif 4 · Regular')){caption.x=500;caption.y=344;caption.resize(212,caption.height);caption.textAlignHorizontal='RIGHT';}
}
const menuMasters=await Promise.all(menus.map(id=>figma.getNodeByIdAsync(id)));const menuSet=figma.combineAsVariants(menuMasters,page);menuSet.name='ONLYOFFICE / Menu de estilos do editor';menuSet.description='Seleção dos contextos Corpo de texto, Lista editorial, Lista de títulos e Tabela editorial dentro do mesmo editor. Dois temas; fechamento ao clicar fora; estados e rascunhos preservados.';
// Nenhuma aba do editor abre outro arquivo. As rotas conservam os rascunhos.
let linkedTabs=0,redirected=0;
const sourceExtraRoots=page.children.filter(n=>n.id.startsWith('903:'));
const targets=new Map([['903:15656',{light:'59:425',dark:'59:2201'}],['130:6239',{light:'59:425',dark:'59:2201'}],['605:1473',{light:'59:425',dark:'59:2201'}]]);
const rewrite=o=>{if(!o||typeof o!=='object')return;for(const[k,v]of Object.entries(o)){if(k==='destinationId'&&targets.has(v)){o[k]=targets.get(v).light;}else if(v&&typeof v==='object')rewrite(v);}};
for(const root of [...sourceExtraRoots,...await Promise.all(bodyIds.map(id=>figma.getNodeByIdAsync(id))),...tables,...tableMoved.map(id=>page.children.find(n=>n.id===id)).filter(Boolean)]){
 const dark=/Escuro/.test(root.name),num=nums[dark?1:0];
 for(const n of [root,...root.findAll(()=>true)])if('reactions'in n&&n.reactions.length){
  const before=JSON.stringify(n.reactions);if(!/nN4rn1IfcuDneUfxdqdUQ0|903:15656|130:6239|605:1473/.test(before))continue;
  const rx=JSON.parse(before);let changed=false;
  function update(o){if(!o||typeof o!=='object')return;if(o.type==='URL'&&o.url?.includes('nN4rn1IfcuDneUfxdqdUQ0')){for(const k of Object.keys(o))delete o[k];Object.assign(o,go(num.id));linkedTabs++;changed=true;}if(o.destinationId&&targets.has(o.destinationId)){o.destinationId=dark?targets.get(o.destinationId).dark:targets.get(o.destinationId).light;changed=true;redirected++;}for(const v of Object.values(o))if(v&&typeof v==='object')update(v);}
  update(rx);if(changed){const normalized=rx.map(r=>({trigger:r.trigger,actions:r.actions||[r.action]}));if(before.includes('nN4rn1IfcuDneUfxdqdUQ0'))for(const r of normalized)r.actions=[set(nav.numbering,true),set(nav.general,false),...r.actions];await n.setReactionsAsync(normalized);}
 }
}
// Retirar apenas as duplicatas identificadas no lote recebido com atraso.
const removeNames=n=>n.name==='Começar · Numeração e tabela'||n.name.startsWith('PROPOSTA VISUAL · Numeração')||n.name==='PROPOSTA · Prévia menor da Numeração'||n.name==='ONLYOFFICE / Célula de prévia · Tabela'||n.name.startsWith('Etapa de prévia · Tabela')||n.name.startsWith('Etapa de reinício');
const removed=[];for(const n of [...page.children])if(n.id.startsWith('903:')&&removeNames(n)){removed.push({id:n.id,name:n.name});n.remove();}
const launcher=await figma.getNodeByIdAsync('130:6239');if(launcher){removed.push({id:launcher.id,name:launcher.name});launcher.remove();}
page.flowStartingPoints=[{nodeId:'59:425',name:'Editor de estilos'},{nodeId:'81:1072',name:'Documento e estilos do documento'}];
return {menus,menuSet:menuSet.id,tableMoved,tableRoots:tables.map(n=>n.id),numberingRoots:nums.map(n=>n.id),linkedTabs,redirected,removed,flows:page.flowStartingPoints};

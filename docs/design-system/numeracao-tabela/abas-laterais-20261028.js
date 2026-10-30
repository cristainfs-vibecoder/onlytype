// Autoria no Figma; não é código do aplicativo. Reexecutar apenas após conferir o estado.
const page=await figma.getNodeByIdAsync('15:406');
await figma.setCurrentPageAsync(page);
figma.skipInvisibleInstanceChildren=false;
const roots=await Promise.all(['18:4672','18:6012'].map(id=>figma.getNodeByIdAsync(id)));
const panelSet=await figma.getNodeByIdAsync('18:7567');
if(roots.some(r=>r.width!==1040||r.height!==704)||panelSet.children.length!==42)throw Error('Base de Numeração mudou');
if(page.children.some(n=>n.name==='ONLYOFFICE / Aba lateral · Numeração'))throw Error('Revisão já iniciada; inspecionar antes de repetir');
const fonts=new Map();
for(const r of [panelSet,...roots])for(const t of r.findAllWithCriteria({types:['TEXT']})){
 if(t.fontName!==figma.mixed)fonts.set(JSON.stringify(t.fontName),t.fontName);
}
await Promise.all([...fonts.values()].map(f=>figma.loadFontAsync(f)));
const changed=[],removed=[],created=[],warnings=[];
const first=roots[0].children.find(n=>n.name==='Navegação principal · Numeração').children.find(n=>n.type==='INSTANCE');
const originalAba=(await first.getMainComponentAsync()).parent;
const lateral=originalAba.clone();page.appendChild(lateral);
lateral.name='ONLYOFFICE / Aba lateral · Numeração';
lateral.x=originalAba.x+400;lateral.y=originalAba.y;
lateral.description='Navegação lateral de Numeração, derivada da Aba compartilhada. Itens140×40, intervalo4, rótulo à esquerda e indicador vertical3. Selecionada Sim/Não e Tema Claro/Escuro. Reutiliza cores e tipografia locais; sem alterar a aba horizontal.';
const variants={};
for(const v of lateral.children){
 const p=v.variantProperties,selected=p.Selecionada==='Sim',theme=p.Tema;
 const label=v.children.find(n=>n.name==='Rótulo'),indicator=v.children.find(n=>n.name==='Indicador da aba');
 if(!label||!indicator)throw Error('Estrutura da Aba mudou');
 v.layoutMode='HORIZONTAL';v.primaryAxisSizingMode='FIXED';v.counterAxisSizingMode='FIXED';
 v.itemSpacing=0;v.paddingLeft=0;v.paddingRight=0;v.paddingTop=0;v.paddingBottom=0;
 v.insertChild(0,indicator);indicator.resize(3,40);indicator.layoutSizingHorizontal='FIXED';indicator.layoutSizingVertical='FIXED';
 indicator.opacity=selected?1:0;
 label.layoutMode='HORIZONTAL';label.primaryAxisAlignItems='MIN';label.counterAxisAlignItems='CENTER';
 label.paddingLeft=12;label.paddingRight=8;label.paddingTop=0;label.paddingBottom=0;
 label.resize(137,40);label.layoutSizingHorizontal='FILL';label.layoutSizingVertical='FIXED';
 v.resize(140,40);v.clipsContent=true;
 v.fills=selected?indicator.fills.map(paint=>({...paint,opacity:theme==='Escuro'?.30:.15})):[];
 v.strokes=[];
 v.x=theme==='Claro'?0:156;v.y=selected?0:56;
 variants[theme+'|'+(selected?'Sim':'Não')]=v;
 created.push(v.id);
}
lateral.resize(296,96);created.push(lateral.id);
const instanceLabel=n=>{
 const p=Object.entries(n.componentProperties||{}).find(([k])=>k.startsWith('Rótulo#'));
 return p?String(p[1].value):n.findAllWithCriteria({types:['TEXT']})[0]?.characters||n.name;
};
async function swapTab(n,label,theme,selected){
 const before=n.reactions?.length||0;
 n.swapComponent(variants[theme+'|'+(selected?'Sim':'Não')]);
 const key=Object.keys(n.componentProperties).find(k=>k.startsWith('Rótulo#'));
 n.setProperties({Selecionada:selected?'Sim':'Não',Tema:theme,[key]:label});
 n.resize(140,40);n.fills=variants[theme+'|'+(selected?'Sim':'Não')].fills;n.strokes=[];
 if((n.reactions?.length||0)!==before)throw Error('Conexão perdida em '+n.id);
 changed.push(n.id);
}
const inheritedLabel=s=>/^(Do texto|Padrão do nível|Acompanhar o texto em tudo|Acompanhar recursos do texto|Restaurar(?: .*)?|Herdar(?: .*)?)$/i.test(s.trim());
// Painéis: rótulo à esquerda, controles com borda direita comum e sem legenda de origem.
for(const component of panelSet.children){
 for(const row of component.children.filter(n=>n.name.startsWith('XField::'))){
  row.resize(500,row.height);
  for(const n of [...row.children]){
   if(n.type==='TEXT'){
    const alias=n.boundVariables?.characters;
    const variable=alias?.id?await figma.variables.getVariableByIdAsync(alias.id):null;
    if(variable?.name.startsWith('origin/')||inheritedLabel(n.characters)){removed.push(n.id);n.remove();continue;}
    n.resize(236,n.height);n.textAutoResize='HEIGHT';n.y=Math.max(0,(row.height-n.height)/2);
   }else if(n.name.startsWith('XControl::')){
    const numeric=row.children.some(c=>c.name.startsWith('XNumberMenu::'));
    n.x=numeric?404:252;n.resize(numeric?96:248,32);n.y=6;
   }else if(n.name.startsWith('XNumberMenu::'))n.x=404;
   else if(n.name.startsWith('XStep::'))n.x=480;
  }
  changed.push(row.id);
 }
 const bottom=Math.max(0,...component.children.map(n=>n.y+n.height));
 component.resize(524,Math.max(120,bottom+12));changed.push(component.id);
}
// Prévia compartilhada menor, preservando os exemplos e vínculos de cada nível.
const previewMaster=await roots[0].children.find(n=>n.name==='XPreview').getMainComponentAsync();
for(const n of previewMaster.children){
 if(n.type==='TEXT'){
  if(/^(Primeiro|Segundo|Terceiro) item$/.test(n.name)){n.x=90;n.resize(144,n.height);}
  else{n.x=18;n.resize(216,n.height);}
 }else if(/^(Fundo|Sombreamento) do parágrafo/.test(n.name)){n.x=12;n.resize(228,n.height);}
 else if(n.name.startsWith('Marcador ·')){n.x=18;n.resize(60,n.height);for(const t of n.findAllWithCriteria({types:['TEXT']})){if(t.width>60){t.resize(60,t.height);t.textAutoResize='HEIGHT';}}}
 else if(n.width>252)n.resize(228,n.height);
}
previewMaster.resize(252,408);previewMaster.clipsContent=true;changed.push(previewMaster.id);
for(let ri=0;ri<roots.length;ri++){
 const root=roots[ri],theme=ri?'Escuro':'Claro';
 const originalChildren=[...root.children];
 const nav=root.children.find(n=>n.name==='Subabas · Numeração');
 nav.name='Subabas laterais · Numeração';nav.layoutMode='NONE';nav.resize(140,128);nav.x=24;nav.y=144;nav.fills=[];nav.strokes=[];
 const labels=['Lista e fonte','Sequência e posição','Parágrafo do nível'];
 for(let i=0;i<nav.children.length;i++){
  const n=nav.children[i],group=Math.floor(i/2);
  await swapTab(n,labels[group],theme,i%2===1);n.x=0;n.y=group*44;
 }
 const contextNavs=root.children.filter(n=>n.name.startsWith('XNav::'));
 const faceCaptions=root.children.filter(n=>n.type==='TEXT'&&n.name==='Source Serif 4 · Regular');
 for(const context of contextNavs){
  const buttons=context.children.filter(n=>n.type==='INSTANCE');
  context.layoutMode='NONE';context.resize(140,buttons.length*44-4);context.x=24;context.y=288;context.fills=[];context.strokes=[];context.clipsContent=false;
  for(let i=0;i<buttons.length;i++){
   const n=buttons[i],label=instanceLabel(n),main=await n.getMainComponentAsync();
   await swapTab(n,label,theme,main.name.includes('Primário'));n.x=0;n.y=i*44;
  }
  const divider=figma.createRectangle();context.appendChild(divider);divider.name='Separador · navegação contextual';divider.resize(140,1);divider.x=0;divider.y=-8;
  const line=root.children.find(n=>n.type==='RECTANGLE'&&n.height===1);divider.fills=line.fills;divider.strokes=[];created.push(divider.id);
  if(context.name.includes('resources-')){
   const alias=context.boundVariables?.visible?.id;
   const face=faceCaptions.find(n=>n.boundVariables?.visible?.id===alias);
   if(face){context.appendChild(face);face.setBoundVariable('visible',null);face.visible=true;face.x=188;face.y=-92;face.resize(500,face.height);}
  }
 }
 for(const n of originalChildren){
  if(n.removed||n.parent!==root||n===nav||/^(XPanel::|XNav::|XPager::|XQuery::|XCategory::|XParagraphCategory::|XMenu::|Menu ·|Clicar fora)/.test(n.name)||/Prévia|prévia|XPreview/.test(n.name))continue;
  if(n.y>=180&&n.y<640){n.x+=176;n.y-=48;if(n.width===592)n.resize(524,n.height);changed.push(n.id);}
 }
 const panels=root.children.filter(n=>n.name.startsWith('XPanel::'));
 for(const p of panels){
  const key=p.name.slice(8),master=await p.getMainComponentAsync();p.x=200;p.y=key.startsWith('resources')?224:key.startsWith('paragraph-')?208:144;p.resize(524,master.height);changed.push(p.id);
  const pager=root.children.find(n=>n.name==='XPager::'+key);
  if(pager){
   pager.x=200;pager.y=Math.min(600,p.y+p.height+12);pager.resize(524,32);
   for(const n of [...pager.children]){
    if(n.type==='INSTANCE'&&inheritedLabel(instanceLabel(n))){removed.push(n.id);n.remove();continue;}
    if(n.type==='TEXT'&&/\d+ \/ \d+/.test(n.characters)){n.x=212;n.resize(44,n.height);}
    else if(n.type==='INSTANCE'&&instanceLabel(n)==='Anterior')n.x=264;
    else if(n.type==='INSTANCE'&&instanceLabel(n)==='Próximo')n.x=384;
    else if(n.x>=344)n.x-=68;
   }
   if(key==='tabs-0')for(const[i,b]of pager.children.filter(n=>n.type==='INSTANCE').entries()){b.x=12+i*(500/3+8/3);b.resize((500-16)/3,32);}
  }
 }
 for(const n of root.children){
  if(n.name.startsWith('XQuery::')){n.x=212;n.y=156;n.resize(160,32);}
  if(n.name.startsWith('XCategory::')){n.x=384;n.y=156;n.resize(328,32);}
  if(n.name.startsWith('XParagraphCategory::')){n.x=212;n.y=156;n.resize(500,32);}
 }
 const byName=name=>root.children.find(n=>n.name===name);
 const move=(name,x,y,w)=>{const n=byName(name);if(!n)return;n.x=x;n.y=y;if(w)n.resize(w,n.height);changed.push(n.id);};
 move('Controle · Formato do número',212,252,392);move('Início',616,228,96);move('Controle · Início do nível',616,252,96);
 move('Família',212,376,336);move('Controle · Família do marcador',212,400,336);move('Tamanho',560,376,152);move('Controle · Tamanho do marcador',560,400,152);
 move('Cor',480,448,232);move('Controle · Cor do marcador',480,472,232);
 move('XFormatToolbar',212,472,104);move('XAdvanced',212,536,500);
 const toolbar=byName('XFormatToolbar');if(toolbar)for(const[i,b]of toolbar.children.filter(n=>n.type==='INSTANCE').entries()){b.x=i*36;b.y=0;b.resize(32,32);}
 const fontBox=root.children.find(n=>n.name==='Fonte do marcador'&&n.type==='FRAME');if(fontBox)fontBox.resize(524,244);
 const formatHeading=root.children.find(n=>n.name==='ONLYOFFICE / Cabeçalho de propriedade com opções');
 if(formatHeading){
  const frame=formatHeading.detachInstance();frame.name='Rótulo · Formato';await frame.setReactionsAsync([]);
  for(const n of [...frame.children])if(n.type!=='TEXT')n.remove();
  frame.x=212;frame.y=448;frame.resize(104,20);frame.fills=[];frame.strokes=[];
 }
 for(const n of [...root.children]){
  if(n.type==='TEXT'&&/^(Do texto|Valores próprios)$/.test(n.name)||n.type==='INSTANCE'&&instanceLabel(n)==='Acompanhar o texto em tudo'||n.name==='Menu · Opções de Formato'){
   removed.push(n.id);n.remove();
  }
 }
 for(const menu of root.children.filter(n=>n.name.startsWith('XMenu::')||n.name.startsWith('Menu ·'))){
  for(const choice of [...menu.children])if(choice.type==='INSTANCE'&&inheritedLabel(instanceLabel(choice))){removed.push(choice.id);choice.remove();}
  if(menu.layoutMode==='VERTICAL'){
   const content=menu.paddingTop+menu.paddingBottom+menu.children.reduce((h,n)=>h+n.height,0)+Math.max(0,menu.children.length-1)*menu.itemSpacing;
   if(content<menu.height)menu.resize(menu.width,Math.max(48,content));
  }
 }
 const prev=byName('XPreview');prev.x=764;prev.y=184;prev.resize(252,408);
 const pv=byName('Prévia');pv.x=764;pv.y=152;pv.resize(252,pv.height);
 const horizontal=root.children.find(n=>n.type==='RECTANGLE'&&n.y===176&&n.height===1);if(horizontal)horizontal.y=128;
 // Menus mantêm as mesmas ações; apenas sua posição acompanha o acionador reorganizado.
 const relative=node=>{let x=0,y=0,c=node;while(c&&c!==root){x+=c.x||0;y+=c.y||0;c=c.parent;}return {x,y,w:node.width,h:node.height};};
 for(const menu of root.children.filter(n=>n.name.startsWith('XMenu::')||n.name.startsWith('Menu ·'))){
  let trigger;
  if(menu.name.startsWith('XMenu::')){
   const [,th,key,field]=menu.name.split('::'),panel=byName('XPanel::'+key);
   trigger=panel?.findOne(n=>n.name==='XControl::'+field||n.name==='XNumberMenu::'+field);
   if(field==='@resourceCategory')trigger=byName('XCategory::'+key);
   if(field==='query'&&key.startsWith('resources'))trigger=byName('XQuery::'+key);
   if(field==='@paragraphCategory')trigger=byName('XParagraphCategory::'+key);
   if(key==='main'&&field==='@family')trigger=byName('Controle · Família do marcador');
   if(key==='main'&&field==='@format')trigger=byName('Controle · Formato do número');
  }else trigger=byName(menu.name.replace('Menu · ',''));
  if(!trigger)continue;
  const b=relative(trigger);if(menu.name.startsWith('Menu ·'))menu.resize(Math.min(b.w,524),menu.height);
  const below=632-b.y-b.h-4,above=b.y-4-144,placeBelow=menu.height<=below||below>=above;
  const max=Math.max(48,placeBelow?below:above);if(menu.height>max)menu.resize(menu.width,max);
  menu.x=Math.max(200,Math.min(724-menu.width,b.x+b.w-menu.width));
  menu.y=Math.max(144,Math.min(632-menu.height,placeBelow?b.y+b.h+4:b.y-4-menu.height));
 }
 const over=root.children.filter(n=>n.visible&&n.x+n.width>1040.5&&n.x>=0&&!n.name.startsWith('XMenu::')).map(n=>n.id+':'+n.name);
 if(over.length)warnings.push({root:root.id,over});
}
figma.currentPage.selection=[roots[0]];figma.viewport.scrollAndZoomIntoView([roots[0]]);
return {createdComponentSet:lateral.id,variants:Object.fromEntries(Object.entries(variants).map(([k,v])=>[k,v.id])),changed:changed.length,removedInheritanceUiNodes:removed.length,created:created.length,roots:roots.map(n=>n.id),warnings};

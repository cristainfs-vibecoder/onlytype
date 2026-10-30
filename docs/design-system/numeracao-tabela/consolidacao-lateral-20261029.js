// Autoria Figma: altera os quadros funcionais existentes, preservando ações e herança.
const page=await figma.getNodeByIdAsync('15:406');
await figma.setCurrentPageAsync(page);
figma.skipInvisibleInstanceChildren=false;
const roots=await Promise.all(['18:4672','18:6012'].map(id=>figma.getNodeByIdAsync(id)));
const panelSet=await figma.getNodeByIdAsync('18:7567');
const lateral=await figma.getNodeByIdAsync('107:2849');
if(roots.some(r=>r.width!==1040||r.height!==704)||panelSet.children.length!==42)throw Error('Base inesperada');
if(roots.some(r=>r.children.some(n=>n.name==='Subabas laterais · Numeração')))throw Error('Já aplicado; conferir antes de repetir');
const watched=[...roots,panelSet];
const before=new Map();
for(const r of watched)for(const n of [r,...r.findAll(()=>true)])if('reactions'in n&&n.reactions.length)before.set(n.id,JSON.stringify(n.reactions));
const fonts=new Map();
for(const r of watched)for(const t of r.findAllWithCriteria({types:['TEXT']}))if(t.fontName!==figma.mixed)fonts.set(JSON.stringify(t.fontName),t.fontName);
await Promise.all([...fonts.values()].map(f=>figma.loadFontAsync(f)));
lateral.name='ONLYOFFICE / Aba lateral · Numeração';
lateral.description='Navegação lateral do editor de estilos: Lista e fonte, Sequência e posição, Parágrafo do nível. Tema Claro/Escuro, selecionada Sim/Não, itens 140×40 e intervalo4. Promovida da proposta para os quadros funcionais existentes em29/10/2026.';
const variants=Object.fromEntries(lateral.children.map(v=>[v.variantProperties.Tema+'|'+v.variantProperties.Selecionada,v]));
const labelOf=n=>{const p=Object.entries(n.componentProperties||{}).find(([k])=>k.startsWith('Rótulo#'));return p?String(p[1].value):n.findAllWithCriteria({types:['TEXT']})[0]?.characters||n.name;};
async function swap(n,label,theme,selected){
 const rx=JSON.stringify(n.reactions);n.swapComponent(variants[theme+'|'+(selected?'Sim':'Não')]);
 const key=Object.keys(n.componentProperties).find(k=>k.startsWith('Rótulo#'));
 n.setProperties({Selecionada:selected?'Sim':'Não',Tema:theme,[key]:label});n.resize(140,40);
 if(JSON.stringify(n.reactions)!==rx)throw Error('Ação perdida '+n.id);
}
for(const c of panelSet.children){
 for(const row of c.children.filter(n=>n.name.startsWith('XField::'))){
  row.resize(500,row.height);
  const numeric=row.children.some(n=>n.name.startsWith('XNumberMenu::'));
  for(const n of row.children){
   if(n.type==='TEXT')n.resize(236,n.height);
   else if(n.name.startsWith('XControl::')){n.x=numeric?404:252;n.resize(numeric?96:248,32);}
   else if(n.name.startsWith('XNumberMenu::'))n.x=404;
   else if(n.name.startsWith('XStep::'))n.x=480;
  }
 }
 c.resize(524,c.height);
}
const previewMaster=await roots[0].children.find(n=>n.name==='XPreview').getMainComponentAsync();
for(const n of previewMaster.children){
 if(n.type==='TEXT'){
  if(/^(Primeiro|Segundo|Terceiro) item$/.test(n.name)){n.x=90;n.resize(144,n.height);}
  else{n.x=18;n.resize(216,n.height);}
 }else if(/^(Fundo|Sombreamento) do parágrafo/.test(n.name)){n.x=12;n.resize(228,n.height);}
 else if(n.name.startsWith('Marcador ·')){n.x=18;n.resize(60,n.height);for(const t of n.findAllWithCriteria({types:['TEXT']}))if(t.width>60)t.resize(60,t.height);}
 else if(n.width>252)n.resize(228,n.height);
}
previewMaster.resize(252,408);previewMaster.clipsContent=true;
const menuAnchors=[];
for(let ri=0;ri<roots.length;ri++){
 const root=roots[ri],theme=ri?'Escuro':'Claro',original=[...root.children];
 const nav=root.children.find(n=>n.name==='Subabas · Numeração');
 nav.name='Subabas laterais · Numeração';nav.layoutMode='NONE';nav.resize(140,128);nav.x=24;nav.y=144;nav.fills=[];nav.strokes=[];
 const labels=['Lista e fonte','Sequência e posição','Parágrafo do nível'];
 for(let i=0;i<nav.children.length;i++){const n=nav.children[i];await swap(n,labels[Math.floor(i/2)],theme,i%2===1);n.x=0;n.y=Math.floor(i/2)*44;}
 const captions=root.children.filter(n=>n.type==='TEXT'&&n.name==='Source Serif 4 · Regular');
 for(const context of root.children.filter(n=>n.name.startsWith('XNav::'))){
  const buttons=context.children.filter(n=>n.type==='INSTANCE');
  context.layoutMode='NONE';context.resize(140,buttons.length*44-4);context.x=24;context.y=288;context.fills=[];context.strokes=[];context.clipsContent=false;
  for(let i=0;i<buttons.length;i++){const n=buttons[i],label=labelOf(n),main=await n.getMainComponentAsync();await swap(n,label,theme,main.name.includes('Primário'));n.x=0;n.y=i*44;}
  if(context.name.includes('resources-')){
   const alias=context.boundVariables?.visible?.id,caption=captions.find(n=>n.boundVariables?.visible?.id===alias);
   if(caption){context.appendChild(caption);caption.setBoundVariable('visible',null);caption.visible=true;caption.x=188;caption.y=-80;caption.resize(500,caption.height);}
  }
 }
 for(const n of original){
  if(n.removed||n.parent!==root||n===nav||/^(XPanel::|XNav::|XPager::|XQuery::|XCategory::|XParagraphCategory::|XMenu::|Menu ·|Clicar fora)/.test(n.name)||/Prévia|prévia|XPreview/.test(n.name))continue;
  if(n.y>=180&&n.y<640){n.x+=176;n.y-=48;if(n.width===592)n.resize(524,n.height);}
 }
 const get=name=>root.children.find(n=>n.name===name);
 const move=(name,x,y,w)=>{const n=get(name);if(n){n.x=x;n.y=y;if(w)n.resize(w,n.height);}return n;};
 for(const p of root.children.filter(n=>n.name.startsWith('XPanel::'))){
  const key=p.name.slice(8),master=await p.getMainComponentAsync();p.x=200;p.y=key.startsWith('resources')?224:key.startsWith('paragraph-')?208:144;p.resize(524,master.height);
  const pager=get('XPager::'+key);if(pager){pager.x=200;pager.y=Math.min(600,p.y+p.height+12);pager.resize(524,32);for(const n of pager.children){if(n.type==='TEXT'&&/\d+ \/ \d+/.test(n.characters)){n.x=212;n.resize(44,n.height);}else if(n.type==='INSTANCE'&&labelOf(n)==='Anterior')n.x=264;else if(n.type==='INSTANCE'&&labelOf(n)==='Próximo')n.x=384;else if(n.x>=344)n.x-=68;}if(key==='tabs-0')for(const[i,b]of pager.children.filter(n=>n.type==='INSTANCE').entries()){b.x=12+i*169.33;b.resize(161.33,32);}}
 }
 for(const n of root.children){if(n.name.startsWith('XQuery::')){n.x=212;n.y=156;n.resize(160,32);}if(n.name.startsWith('XCategory::')){n.x=384;n.y=156;n.resize(328,32);}if(n.name.startsWith('XParagraphCategory::')){n.x=212;n.y=156;n.resize(500,32);}}
 move('Controle · Formato do número',212,252,392);move('Início',616,228,96);move('Controle · Início do nível',616,252,96);
 move('Família',212,376,336);move('Controle · Família do marcador',212,400,336);move('Tamanho',560,376,152);move('Controle · Tamanho do marcador',560,400,152);
 move('Cor',532,448,180);move('Controle · Cor do marcador',532,480,180);
 const heading=get('ONLYOFFICE / Cabeçalho de propriedade com opções');if(heading){heading.x=212;heading.y=440;heading.resize(276,32);}
 move('XFormatToolbar',212,480,104);move('Do texto',212,520,248);move('Valores próprios',212,520,248);
 const fontBox=root.children.find(n=>n.name==='Fonte do marcador'&&n.type==='FRAME');if(fontBox)fontBox.resize(524,296);
 const toolbar=get('XFormatToolbar');if(toolbar)for(const[i,b]of toolbar.children.filter(n=>n.type==='INSTANCE').entries()){b.x=i*36;b.y=0;b.resize(32,32);}
 for(const n of root.children.filter(n=>n.type==='INSTANCE'&&!n.name.startsWith('X'))){if(labelOf(n)==='Acompanhar o texto em tudo'){n.x=212;n.y=552;n.resize(240,32);}}
 move('XAdvanced',472,552,240);
 move('XPreview',764,184,252);move('Prévia',764,152,252);
 const line=root.children.find(n=>n.type==='RECTANGLE'&&n.y===176&&n.height===1);if(line)line.y=128;
 const relative=n=>{let x=0,y=0,c=n;while(c&&c!==root){x+=c.x||0;y+=c.y||0;c=c.parent;}return {x,y,w:n.width,h:n.height};};
 for(const menu of root.children.filter(n=>n.name.startsWith('XMenu::')||n.name.startsWith('Menu ·'))){
  let trigger;if(menu.name.startsWith('XMenu::')){const[,th,key,field]=menu.name.split('::'),panel=get('XPanel::'+key);trigger=panel?.findOne(n=>n.name==='XControl::'+field||n.name==='XNumberMenu::'+field);if(field==='@resourceCategory')trigger=get('XCategory::'+key);if(field==='query'&&key.startsWith('resources'))trigger=get('XQuery::'+key);if(field==='@paragraphCategory')trigger=get('XParagraphCategory::'+key);if(key==='main'&&field==='@family')trigger=get('Controle · Família do marcador');if(key==='main'&&field==='@format')trigger=get('Controle · Formato do número');}else trigger=get(menu.name.replace('Menu · ',''));
  if(!trigger)continue;const b=relative(trigger);if(menu.name.startsWith('Menu ·'))menu.resize(Math.min(b.w,524),menu.height);
  const below=632-b.y-b.h-4,above=b.y-148,down=menu.height<=below||below>=above,max=Math.max(48,down?below:above);if(menu.height>max)menu.resize(menu.width,max);
  menu.x=Math.max(200,Math.min(724-menu.width,b.x+b.w-menu.width));menu.y=Math.max(144,Math.min(632-menu.height,down?b.y+b.h+4:b.y-4-menu.height));menuAnchors.push(menu.id);
 }
}
const after=new Map();for(const r of watched)for(const n of [r,...r.findAll(()=>true)])after.set(n.id,n);const missing=[];for(const[id,rx]of before){const n=after.get(id);if(!n||JSON.stringify(n.reactions)!==rx)missing.push(id);}if(missing.length)throw Error('Reações divergentes '+missing.slice(0,12).join(','));
return {roots:roots.map(n=>n.id),panelSet:panelSet.id,panels:panelSet.children.length,lateral:lateral.id,preview:previewMaster.id,reactionsPreserved:before.size,menusAnchored:menuAnchors.length,removedInheritance:0};

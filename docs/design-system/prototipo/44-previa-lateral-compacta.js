// Revisão de composição no Figma; não pertence ao aplicativo.
const page=await figma.getNodeByIdAsync('47:2');
await figma.setCurrentPageAsync(page);
figma.skipInvisibleInstanceChildren=false;
const compact=page.children.filter(n=>n.name.startsWith('Compacto · ')&&n.children?.some(c=>c.name.startsWith('Rolagem compacta')));
const fonts=new Map();
for(const root of compact)for(const tx of root.findAllWithCriteria({types:['TEXT']}))for(const s of tx.getStyledTextSegments(['fontName']))fonts.set(JSON.stringify(s.fontName),s.fontName);
for(const f of fonts.values())await figma.loadFontAsync(f);
const records=[];
function resize(n,w,h=n.height){n.resize(Math.max(1,w),Math.max(1,h));}
function fitText(n,w){n.textAutoResize='HEIGHT';resize(n,w);}
function place(n,x,y,w){if(x!==undefined)n.x=x;if(y!==undefined)n.y=y;if(w!==undefined)resize(n,w);}
function cap(n,w){if(n.width>w)resize(n,w);if(n.type==='FRAME'&&n.layoutMode!=='NONE'){for(const c of n.children){if(c.layoutPositioning==='ABSOLUTE')continue;cap(c,w-(n.paddingLeft||0)-(n.paddingRight||0));}}}
for(const root of compact){
 const source=page.children.find(n=>n.name===root.name.slice('Compacto · '.length));
 const scroll=root.children.find(n=>n.name.startsWith('Rolagem compacta'));
 const sourceSheet=source?.children.find(n=>n.name==='Prévia · folha');
 if(!sourceSheet)continue;
 root.children.find(n=>n.name==='Prévia compacta fixa')?.remove();
 for(const n of root.children.filter(n=>['Prévia · folha','Prévia','Separador · prévia'].includes(n.name)))n.remove();
 scroll.x=0;scroll.y=144;resize(scroll,488,408);scroll.clipsContent=true;
 const sheet=sourceSheet.clone();root.appendChild(sheet);place(sheet,512,184,232);resize(sheet,232,368);sheet.clipsContent=true;
 for(const n of sheet.children){
  if(n.type==='TEXT'){
   if(n.characters==='Aa'){place(n,16,16,200);n.fontSize=56;n.lineHeight={unit:'PIXELS',value:72};}
   else if(n.characters==='0123456789'){place(n,16,316,200);n.fontSize=20;n.lineHeight={unit:'PIXELS',value:28};}
   else {n.x=/Bordas/.test(source.name)?20:16;fitText(n,232-2*n.x);if(!/Parágrafo|Bordas/.test(source.name)){n.y=116;n.fontSize=18;n.lineHeight={unit:'PIXELS',value:26};}}
  }else if(n.name.startsWith('Prévia · nível')){
   resize(n,200);for(const c of n.children){if(c.type==='TEXT'){c.x=Math.min(c.x,72);fitText(c,200-c.x);}}
  }else if(n.type==='RECTANGLE'){
   if(n.width>n.height)resize(n,200,n.height);else if(n.x>200)n.x=216;
  }
 }
 for(const name of ['Prévia','Separador · prévia']){const original=source.children.find(n=>n.name===name);if(!original)continue;const n=original.clone();root.appendChild(n);if(name==='Prévia')place(n,512,152);else{place(n,496,144);resize(n,1,408);}}
 const nodes=[...scroll.children];const initial=new Map(nodes.map(n=>[n.id,{x:n.x,y:n.y,w:n.width,h:n.height}]));
 const tab=source.name.split(' · ')[1];
 if(tab==='Geral')for(const n of nodes){
  const a=initial.get(n.id);if(n.name==='Extensão de rolagem'){n.y=540;continue;}
  if(n.name==='Novo estilo'&&n.type==='INSTANCE')place(n,320,96,144);
  else if(n.name==='Corpo de texto'&&n.type==='INSTANCE')resize(n,280);
  else if(n.name==='Baseado em')place(n,24,352,440);
  else if(n.name==='Normal'&&n.type==='INSTANCE')place(n,24,376,440);
  else if(n.name==='Tipo')place(n,24,272,440);
  else if(n.name==='Parágrafo'&&n.type==='INSTANCE')place(n,24,296,440);
  else if(n.name==='Tipo · valor efetivo')place(n,36,304,396);
  else if(a.y===360)place(n,24,432,440);
  else if(a.y===408)place(n,24,480,440);
  else if(n.width>440)resize(n,440);
  if(n.type==='TEXT'&&n.width>200)fitText(n,Math.min(n.width,440));
 }
 if(tab==='Fonte Básico')for(const n of nodes){
  const a=initial.get(n.id),name=n.name;
  if(name==='Família'&&n.type==='INSTANCE')resize(n,328);
  if(name==='Tamanho'||name==='Origem · tamanho')n.x=name.startsWith('Origem')?432:368;
  if(name==='Origem · família')n.x=320;
  if(name==='Origem · tachado')n.x=416;
  if(name==='Espaçamento')n.x=208;
  if(name==='Deslocamento')n.x=368;
  if(/^(Aumentar|Diminuir) Tamanho/.test(name))n.x=444;
  if(/^(Aumentar|Diminuir) Espaçamento/.test(name))n.x=284;
  if(/^(Aumentar|Diminuir) Deslocamento/.test(name))n.x=444;
  if(name==='Realce'||name==='Realce · paleta')n.x=256;
  if(name==='Cor do texto · paleta'||name==='Realce · paleta')resize(n,168);
  if(name==='Origem · cor')n.x=200;
  if(name==='Origem · realce')n.x=432;
  if(name==='Valor fora do intervalo permitido.')fitText(n,440);
 }
 if(tab==='Fonte Recursos'){
  for(const n of nodes){if(n.name==='Minion 3')resize(n,256);if(n.name==='Negrito')place(n,296,80,168);if(n.type==='TEXT'&&n.width>440)fitText(n,440);}
  const catalog=nodes.find(n=>n.name==='Catálogo OpenType · rolagem');resize(catalog,440);
  for(const cat of catalog.children){resize(cat,440);for(const row of cat.children){if(row.type==='TEXT'){fitText(row,408);continue;}resize(row,440);for(const label of row.children.filter(c=>c.type==='TEXT'))label.textAutoResize='HEIGHT';}}
  const reset=root.children.find(n=>n.name==='↶  Herdar recursos');if(reset)place(reset,16,592,212);
 }
 if(tab==='Parágrafo')for(const n of nodes){
  const a=initial.get(n.id);
  if(a.x>=368){n.x=a.x-344;n.y=a.y+488;if(a.x===646)n.x=414;if(a.x===536)n.x=304;}
  if(n.name.startsWith('Grupo ·'))resize(n,440);
  if(a.x===244||a.x===320)n.x=a.x+112;
  if(a.x===88)n.x=200;
  if((a.x>=200&&a.x<=308)&&/^(Controle ·|Selecionado ·)/.test(n.name))n.x=a.x+112;
  if(n.name==='Espaçamento · mesmo estilo')n.x=414;
  if(n.name==='Valor fora do intervalo permitido.'){place(n,24,992,440);fitText(n,440);}
  if(n.name==='Extensão de rolagem')n.y=1040;
 }
 if(tab==='Tabulações')for(const n of nodes){
  const a=initial.get(n.id);
  if(n.name==='Lista de paradas'){resize(n,192);for(const c of n.children){if(c.width>176)resize(c,176);}}
  if(a.x===328)n.x=232;if(a.x===480)n.x=352;if(a.x===520)n.x=368;if(a.x===596)n.x=444;
  if(/^(Adicionar|Atualizar)/.test(n.name))resize(n,112);
  if(/^Remover/.test(n.name))resize(n,232);
  if(n.name==='Tabulações especiais preservadas')resize(n,440);
  if(n.type==='TEXT'&&n.width>464-n.x)fitText(n,464-n.x);
 }
 if(tab==='Bordas e fundo')for(const n of nodes){
  const a=initial.get(n.id);
  if(a.x===328&&a.y<240)n.x=208;
  if(n.name==='Distância')place(n,368,a.y,96);
  if(a.x===520)n.x=368;if(a.x===404)n.x=284;if(a.x===596)n.x=444;
  if(a.x===328&&a.y>=264)n.x=256;
  if(n.name==='Borda em edição')resize(n,152);
  if(n.name==='Bordas especiais preservadas')resize(n,a.y<200?440:192);
  if(n.type==='TEXT'&&n.width>464-n.x)fitText(n,464-n.x);
 }
 if(tab==='Idioma')for(const n of nodes){
  const a=initial.get(n.id);if(a.x===312)place(n,252,a.y,212);else if(n.name==='Origem do idioma ⋯')resize(n,212);else if(n.width>440)resize(n,440);
 }
 if(tab==='Numeração'){
  for(const n of nodes){if(n.name==='Sem vínculo próprio')resize(n,256);if(n.name==='Criar lista · ações diretas')n.x=360;if(n.name==='Edição dos nove níveis')resize(n,440);if(n.type==='TEXT'&&n.width>440)fitText(n,440);}
  const content=nodes.find(n=>n.name==='Numeração · conteúdo expandido na janela compacta');resize(content,440);
  for(const form of content.children){resize(form,440);for(const section of form.children){
   if(section.type==='TEXT'){resize(section,440);continue;}
   if(section.name==='Grade de símbolos'){resize(section,440);continue;}
   if(section.layoutMode==='VERTICAL'){resize(section,440);for(const child of section.children){
    if(child.type==='TEXT')resize(child,440);
    else if(child.type==='FRAME'&&child.layoutMode==='HORIZONTAL'&&child.name!=='Formato e cor'){
     const cols=child.children.filter(c=>c.layoutPositioning!=='ABSOLUTE');child.itemSpacing=16;
     if(child.name==='Separador e tabulação'){child.layoutMode='VERTICAL';child.primaryAxisSizingMode='AUTO';child.counterAxisSizingMode='FIXED';resize(child,440);for(const col of cols)cap(col,440);}
     else{const widths=child.name==='Formato e início'?[328,96]:child.name==='Família e tamanho'?[272,152]:child.name==='Alinhamento e medidas'?[136,136,136]:[212,212];for(const [i,col]of cols.entries()){resize(col,widths[i]||212);for(const field of (col.children||[]).filter(c=>c.layoutPositioning!=='ABSOLUTE'))cap(field,col.width);}child.counterAxisSizingMode='AUTO';child.primaryAxisSizingMode='AUTO';}
    }else cap(child,440);
   }}else if(section.layoutMode==='HORIZONTAL'&&section.width>440){section.itemSpacing=16;const cols=section.children.filter(c=>c.layoutPositioning!=='ABSOLUTE');for(const c of cols)cap(c,cols.length===2?212:440);}
  }}
 }
 for(const n of nodes)if(n.type==='TEXT'&&n.width>464-n.x)fitText(n,464-n.x);
 records.push({id:root.id,name:root.name,source:source.id,preview:sheet.id,body:{x:scroll.x,y:scroll.y,width:scroll.width,height:scroll.height}});
}
return {screens:records,count:records.length,layout:{viewport:[760,640],body:[0,144,488,408],divider:[496,144,1,408],preview:[512,184,232,368],footerY:592}};

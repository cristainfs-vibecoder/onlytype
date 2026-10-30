// Alternate viewport frames; all controls remain editable linked instances.
const sourceScreens=page.children.filter(n=>n.type==='FRAME'&&(n.name.startsWith('Protótipo · ')||n.name.startsWith('Estado · Recursos')||n.name.startsWith('Documento · ')));
const sourceOverlays=page.children.filter(n=>n.type==='FRAME'&&n.name.startsWith('Overlay · '));
const destinations=new Map(),clones=[],screenRecords=[],themeRows={Claro:0,Escuro:0};
for(const [i,source]of sourceScreens.entries()){
 const t=source.name.endsWith('Escuro')?'Escuro':'Claro',clone=source.clone();page.appendChild(clone);clone.name='Compacto · '+source.name;clone.x=8500+(t==='Escuro'?840:0);clone.y=80+themeRows[t]++*740;clone.resize(760,640);created.push(clone.id);destinations.set(source.id,clone.id);clones.push(clone);screenRecords.push({source:source.id,id:clone.id,name:clone.name});
 const oldChildren=[...clone.children],sheet=oldChildren.find(n=>n.name==='Prévia · folha');
 const mini=panel(clone,'Prévia compacta fixa',16,144,728,64,t);mini.strokes=[paint('ui-border',t)];mini.cornerRadius=4;
 if(sheet){const first=sheet.findAllWithCriteria({types:['TEXT']})[0];if(first){for(const seg of first.getStyledTextSegments(['fontName']))await figma.loadFontAsync(seg.fontName);const tx=first.clone();mini.appendChild(tx);tx.x=12;tx.y=8;tx.textAutoResize='NONE';tx.resize(704,48);created.push(tx.id);}sheet.remove();}
 const scroll=panel(clone,'Conteúdo compacto com rolagem',0,224,760,328,t);scroll.fills=[];scroll.overflowDirection='VERTICAL';
 for(const c of oldChildren){if(c.removed)continue;
  if(c.name==='Prévia'||c.name==='Separador · prévia'){c.remove();continue;}
  if(c.name==='Separador · abas'){c.resize(760,1);continue;}
  if(c.name==='Separador · ações'){c.y=584;c.resize(760,1);continue;}
  if(c.name.startsWith('Ação · ')){c.x={'Ação · Cancelar':392,'Ação · Aplicar':512,'Ação · OK':632}[c.name]??c.x;c.y=592;continue;}
  if(c.name==='Herdar caractere'){c.x=16;c.y=592;continue;}
  if(c.name==='Alternar tema'){c.x=632;continue;}
  if(c.name==='Estado de aplicação'){c.x=16;c.y=560;c.resize(728,20);continue;}
  if(c.type==='TEXT'&&c.y===56){c.resize(600,c.height);continue;}
  if(c.y>=128&&c.y<640){const x=c.x,y=c.y;scroll.appendChild(c);c.x=x;c.y=y-128;}
 }
 // Ensure a scroll extent even when all controls in one group are hidden.
 const extent=figma.createRectangle();scroll.appendChild(extent);extent.name='Extensão de rolagem';extent.x=0;extent.y=510;extent.resize(1,1);extent.fills=[];created.push(extent.id);
}
for(const [i,source]of sourceOverlays.entries()){
 const clone=source.clone();page.appendChild(clone);clone.name='Compacto · '+source.name;clone.x=10500+(source.name.endsWith('Escuro')?840:0);clone.y=80+i*720;clone.resize(760,640);created.push(clone.id);destinations.set(source.id,clone.id);clones.push(clone);
 for(const child of clone.children){if(child.name==='Fechar ao clicar fora'){child.resize(760,640);continue;}if(child.width>728)child.resize(728,child.height);child.x=Math.max(16,Math.min(child.x,744-child.width));child.y=Math.max(16,Math.min(child.y+96,624-child.height));}
}
function remap(actions){return actions.map(a=>a.type==='NODE'&&destinations.has(a.destinationId)?{...a,destinationId:destinations.get(a.destinationId)}:a.type==='CONDITIONAL'?{...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:remap(b.actions||[])}))}:a);}
let rewired=0;for(const root of clones)for(const node of [root,...root.findAll(n=>'reactions'in n&&n.reactions.length)]){const rr=node.reactions;if(!rr?.length)continue;const mapped=rr.map(r=>({...r,actions:remap(r.actions||[])}));if(JSON.stringify(mapped)!==JSON.stringify(rr)){await node.setReactionsAsync(mapped);rewired++;}}
const starts=screenRecords.filter(r=>/Compacto · Protótipo · Geral/.test(r.name));const startIds=new Set(starts.map(r=>r.id));page.flowStartingPoints=[...page.flowStartingPoints.filter(p=>!p.name.startsWith('Janela 760')&&!startIds.has(p.nodeId)), ...starts.map(r=>({nodeId:r.id,name:'Janela 760 × 640 · '+(r.name.endsWith('Escuro')?'Escuro':'Claro')}))];
return {createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),screens:screenRecords,overlayCount:sourceOverlays.length,rewired,viewport:{width:760,height:640,preview:{x:16,y:144,width:728,height:64},body:{x:0,y:224,width:760,height:328},actionsY:592}};

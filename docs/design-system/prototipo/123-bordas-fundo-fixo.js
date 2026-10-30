// Autoria somente no Figma; requer o prefixo comum. Não repetir sem conferir os IDs.

const B=(k,type='STRING',value='')=>variable('interface/borderReview/'+k,type,value),Q=k=>D('shadingReview/'+k);
const defaults={density:'0',opacity:0,foreground:'#333333',foregroundPaint:{r:.2,g:.2,b:.2,a:1},enabled:true,own:false};
for(const scope of['rascunho/','aplicado/'])for(const[k,value]of Object.entries(defaults))variable(scope+'shadingReview/'+k,typeof value==='boolean'?'BOOLEAN':typeof value==='number'?'FLOAT':typeof value==='object'?'COLOR':'STRING',value);
const densityValues=[0,5,10,12,15,20,25,30,35,37,40,45,50,55,60,62,65,70,75,80,85,87,90,95,100];
const densityStates=Object.fromEntries(densityValues.map(n=>[n,B('density/'+n,'STRING',n===0?'Selecionada':'Normal')]));
const showBorder=B('showBorder','BOOLEAN',true),showFill=B('showFill','BOOLEAN',false),borderTabState=B('borderTabState','STRING','Sim'),fillTabState=B('fillTabState','STRING','Não'),fillMode=B('fillMode','STRING','Cor'),foregroundState=B('foregroundState','STRING','Indisponível'),fillOrigin=B('fillOrigin','STRING','Herdado de Normal');
function floatSet(v,value){return{type:'SET_VARIABLE',variableId:v.id,variableValue:{type:'FLOAT',resolvedType:'FLOAT',value}};}
function colorSet(v,value){return{type:'SET_VARIABLE',variableId:v.id,variableValue:{type:'COLOR',resolvedType:'COLOR',value}};}
function rgba(h){return{r:parseInt(h.slice(1,3),16)/255,g:parseInt(h.slice(3,5),16)/255,b:parseInt(h.slice(5,7),16)/255,a:1};}
function all(a,b){return{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[a,b]}};}
function negate(x){return{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[x]}};}
function refreshShd(){const out=[set(fillMode,'Cor'),set(foregroundState,'Normal'),set(fillOrigin,'Herdado de Normal'),when(eq(Q('enabled'),false),[set(fillMode,'Nenhum'),set(foregroundState,'Indisponível')]),when(eq(Q('density'),'0'),[set(foregroundState,'Indisponível')]),when(eq(Q('own'),true),[set(fillOrigin,'Definido neste estilo')])];for(const n of densityValues)out.push(set(densityStates[n],'Normal'),when(eq(Q('density'),String(n)),[set(densityStates[n],'Selecionada')]));return out;}
function chooseDensity(n){return[when(eq(Q('enabled'),true),[set(Q('density'),String(n)),floatSet(Q('opacity'),n/100),set(Q('own'),true),...refreshShd(),...changed()])];}
function show(name){return[set(showBorder,name==='Bordas'),set(showFill,name==='Fundo'),set(borderTabState,name==='Bordas'?'Sim':'Não'),set(fillTabState,name==='Fundo'?'Sim':'Não'),...refreshShd()];}
const resetShd=[set(D('paragraphFill'),'#FFFFFF'),colorSet(D('paragraphFillPaint'),rgba('#FFFFFF')),set(Q('foreground'),'#333333'),colorSet(Q('foregroundPaint'),rgba('#333333')),set(Q('density'),'0'),floatSet(Q('opacity'),0),set(Q('enabled'),true),set(Q('own'),false),...refreshShd(),...changed()];
const colorSetNode=await figma.getNodeByIdAsync('7:94'),swatchSet=await figma.getNodeByIdAsync('349:1324'),tabSet=await figma.getNodeByIdAsync('7:77');
const ds=await figma.getNodeByIdAsync('3:111');await figma.setCurrentPageAsync(ds);if(ds.children.some(n=>n.name==='ONLYOFFICE / Fundo e sombreamento'))throw Error('Componente já criado');
const masters={};
for(const theme of['Claro','Escuro']){
 const m=figma.createComponent();ds.appendChild(m);m.name='Tema='+theme+', Fundo=Cor';m.resize(592,416);m.fills=[paint('ui-panel',theme)];m.strokes=[paint('ui-border',theme)];m.cornerRadius=6;
 const title=tx(m,'Fundo do parágrafo',400,theme);title.x=12;title.y=12;title.fontName={family:'Inter',style:'Medium'};
 const none=variant(buttonSet,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();m.appendChild(none);none.name='Sem fundo';none.resize(96,32);none.x=436;none.y=8;label(none,'Sem fundo');
 const more=variant(buttonSet,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();m.appendChild(more);more.name='Origem do fundo';more.resize(32,32);more.x=548;more.y=8;label(more,'⋯');
 const props={};
 for(const[key,text,x,value]of[['base','Cor de fundo',12,'#FFFFFF'],['foreground','Cor do sombreamento',308,'#333333']]){
  const l=tx(m,text,272,theme);l.x=x;l.y=56;
  const field=variant(colorSetNode,{Tema:theme,Valor:'Personalizada',Estado:'Normal'}).createInstance();m.appendChild(field);field.name='Cor · '+key;field.resize(272,32);field.x=x;field.y=80;
  field.findAllWithCriteria({types:['TEXT']})[0].characters=value;
 }
 const caption=tx(m,'Densidade do sombreamento',568,theme);caption.x=12;caption.y=128;
 const grid=figma.createFrame();m.appendChild(grid);grid.name='Densidades nativas';grid.resize(568,252);grid.x=12;grid.y=152;grid.fills=[];
 for(const[i,value]of densityValues.entries()){
  const cell=figma.createFrame();grid.appendChild(cell);cell.name='Densidade · '+value;cell.resize(104,44);cell.x=(i%5)*116;cell.y=Math.floor(i/5)*52;cell.fills=[];
  const swatch=variant(swatchSet,{Tema:theme,Estado:value===0?'Selecionada':'Normal'}).createInstance();cell.appendChild(swatch);swatch.name='Amostra · '+value;swatch.x=4;swatch.y=4;
  const sample=swatch.findOne(n=>n.type==='RECTANGLE'&&n.width===20&&n.height===20);const grey=1-value/100;if(sample&&'fills'in sample)sample.fills=[{type:'SOLID',color:{r:grey,g:grey,b:grey}}];
  const t=tx(cell,value+'%',48,theme);t.x=48;t.y=12;
 }
 m.description='Preenchimento com duas cores e25 densidades nativas, mostradas como a cor resultante no ONLYOFFICE. Tipos de trama equivalentes conservados se não editados; origem/reset é do objeto Shd inteiro. A instância de protótipo fornece dados; componente sem código do aplicativo.';
 masters[theme]={node:m,props};
}
const fillSet=figma.combineAsVariants(Object.values(masters).map(x=>x.node),ds);fillSet.name='ONLYOFFICE / Fundo e sombreamento';fillSet.x=2880;fillSet.y=Math.max(...ds.children.filter(n=>n.id!==fillSet.id).map(n=>n.y+n.height))+80;
for(const theme of['Claro','Escuro']){const normal=masters[theme].node,none=normal.clone();fillSet.appendChild(none);none.name='Tema='+theme+', Fundo=Nenhum';none.findOne(n=>n.name==='Densidades nativas').opacity=.45;none.findOne(n=>n.name==='Cor · base').findAllWithCriteria({types:['TEXT']})[0].characters='Nenhum';none.findOne(n=>n.name==='Cor · foreground').setProperties({Estado:'Indisponível'});const button=none.findOne(n=>n.name==='Sem fundo');button.fills=[paint('ui-accent-soft',theme)];label(button,'✓ Sem fundo');}
fillSet.layoutMode='NONE';fillSet.children.forEach((n,i)=>{n.x=16+(i%2)*624;n.y=16+Math.floor(i/2)*448});fillSet.resize(1248,896);fillSet.description='Fundo/sombreamento reutilizável. Dois temas×Cor/Nenhum. Compõe Cor, Amostra, Botão e tokens existentes. Não promete desenho de tramas: o caminho Word mistura cores. Compatibilidade e pré-condições documentadas separadamente.';
await figma.setCurrentPageAsync(page);
const screenInfo=[['59:1169','Claro','105:4326','105:4623','105:4703','59:1361','59:1375','120:6424','105:4789','105:4791'],['59:2930','Escuro','105:6058','105:6330','105:6408','59:3120','59:3132','121:5836','105:6494','105:6496']];
const results=[],paletteRecords=[];
function bare(parent,name,x,y,w,h,theme,contour=false){const n=figma.createFrame();parent.appendChild(n);n.name=name;n.x=x;n.y=y;n.resize(w,h);n.fills=contour?[paint('ui-panel',theme)]:[];if(contour){n.strokes=[paint('ui-border',theme)];n.cornerRadius=6;}return n;}
function dest(as){for(const a of as||[]){if(a.type==='NODE')return a.destinationId;if(a.type==='CONDITIONAL')for(const b of a.conditionalBlocks||[]){const id=dest(b.actions);if(id)return id;}}}
for(const[rootId,theme,chooserId,borderColorId,baseColorId,widthId,spaceId,strokeId,blockL,blockR]of screenInfo){
 const root=await figma.getNodeByIdAsync(rootId);if(root.width!==1040||root.height!==704)throw Error('Somente fixo');
 const chooser=await figma.getNodeByIdAsync(chooserId),borderColor=await figma.getNodeByIdAsync(borderColorId),baseColor=await figma.getNodeByIdAsync(baseColorId),basePaletteId=dest(baseColor.reactions.flatMap(r=>r.actions||[])),basePalette=await figma.getNodeByIdAsync(basePaletteId);
 // Update only the existing paragraph-fill RGB choices; theme adoption is a separate authored stage.
 for(const chip of basePalette.findAllWithCriteria({types:['INSTANCE']}).filter(n=>/^#[A-Fa-f0-9]{6}$/.test(n.name))){await chip.setReactionsAsync(chip.reactions.map(r=>({...r,actions:flattenActions([when(eq(Q('enabled'),false),[set(Q('density'),'0'),floatSet(Q('opacity'),0)]),...(r.actions||[]).filter(a=>a.type!=='CLOSE'),set(Q('enabled'),true),set(Q('own'),true),...refreshShd(),...(r.actions||[]).filter(a=>a.type==='CLOSE')])})));}
 const fgPalette=basePalette.clone();page.appendChild(fgPalette);fgPalette.name='Overlay · Cor do sombreamento · '+theme;fgPalette.x=141000+(theme==='Escuro'?1200:0);fgPalette.y=800;
 for(const chip of fgPalette.findAllWithCriteria({types:['INSTANCE']}).filter(n=>/^#[A-Fa-f0-9]{6}$/.test(n.name))){await click(chip,[when(all(eq(Q('enabled'),true),negate(eq(Q('density'),'0'))),[set(Q('foreground'),chip.name),colorSet(Q('foregroundPaint'),rgba(chip.name)),set(Q('own'),true),...changed(),close])]);}
 paletteRecords.push({root:rootId,base:basePalette.id,foreground:fgPalette.id});
 const viewport=bare(root,'Rolagem · Bordas e fundo',0,184,640,448,theme);viewport.clipsContent=true;viewport.overflowDirection='VERTICAL';
 const borders=bare(viewport,'Painel · Bordas',0,0,640,416,theme);borders.setBoundVariable('visible',showBorder);
 const left=bare(borders,'Grupo · Lados',24,0,296,388,theme,true),right=bare(borders,'Grupo · Propriedades da borda',336,0,280,244,theme,true),summary=bare(borders,'Grupo · Fundo resumido',336,256,280,116,theme,true);
 let t=tx(left,'Bordas',232,theme);t.x=12;t.y=12;t.fontName={family:'Inter',style:'Medium'};
 const title=tx(right,'Inferior',208,theme);title.x=12;title.y=12;title.fontName={family:'Inter',style:'Medium'};title.setBoundVariable('characters',D('borderSide'));
 // Keep the approved five-side component, selection marks and original actions.
 left.appendChild(chooser);chooser.x=12;chooser.y=40;
 for(const n of [...root.children].filter(n=>n.type==='TEXT'&&n.characters==='✓')){const oldX=n.x,oldY=n.y;left.appendChild(n);n.x=oldX-12;n.y=oldY-168;}
 const oldNames=['Bordas do parágrafo','Borda em edição','Identificação do lado em edição','Traço','Espessura','Distância','Cor da borda','Fundo do parágrafo','Separador · seleção e parâmetros','Separador · fundo'];
 for(const n of [...root.children].filter(n=>oldNames.includes(n.name)&&['TEXT','RECTANGLE'].includes(n.type)))n.remove();
 const rows=[['Traço',40,await figma.getNodeByIdAsync(strokeId),188],['Espessura',88,await figma.getNodeByIdAsync(widthId),160],['Distância',136,await figma.getNodeByIdAsync(spaceId),160],['Cor',184,borderColor,120]];
 for(const[text,y,control,x]of rows){const l=tx(right,text,108,theme);l.x=12;l.y=y+8;right.appendChild(control);control.x=x;control.y=y;if(control===borderColor)control.resize(136,32);}
 for(const n of [...root.children].filter(n=>n.type==='FRAME'&&/^(Aumentar|Diminuir) /.test(n.name))){const isWidth=n.y<350,isDown=n.name.startsWith('Diminuir');right.appendChild(n);n.x=236;n.y=(isWidth?88:136)+(isDown?16:0);}
 // Existing guards for imported special borders remain scoped to border controls, not background.
 for(const[id,x,w,h]of[[blockL,36,272,336],[blockR,348,256,184]]){const n=await figma.getNodeByIdAsync(id);borders.appendChild(n);n.x=x;n.y=40;n.resize(w,h);}
 for(const n of [...root.children].filter(n=>n.name==='As bordas especiais deste estilo serão preservadas.'))n.remove();
 t=tx(summary,'Fundo',200,theme);t.x=12;t.y=12;t.fontName={family:'Inter',style:'Medium'};summary.appendChild(baseColor);baseColor.x=12;baseColor.y=40;baseColor.resize(256,32);
 const open=variant(buttonSet,{Tema:theme,Tipo:'Discreto',Estado:'Normal'}).createInstance();summary.appendChild(open);open.name='Abrir opções de fundo';open.resize(256,32);open.x=12;open.y=76;label(open,'Opções de fundo');await click(open,show('Fundo'));
 const background=bare(viewport,'Painel · Fundo',24,0,592,416,theme);background.setBoundVariable('visible',showFill);
 const editor=masters[theme].node.createInstance();background.appendChild(editor);editor.name='Fundo e sombreamento · editor';editor.setProperties({Fundo:{type:'VARIABLE_ALIAS',id:fillMode.id}});
 for(const[key,v]of[['Cor · base',D('paragraphFill')],['Cor · foreground',Q('foreground')]]){editor.findOne(n=>n.name===key).findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',v);}
 for(const[controlName,color]of[['Cor · base',D('paragraphFillPaint')],['Cor · foreground',Q('foregroundPaint')]]){const field=editor.findOne(n=>n.name===controlName);const sample=field.findOne(n=>n.name==='Amostra de cor');if(sample)sample.fills=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}},'color',color)];if(controlName==='Cor · base')await click(field,[nav(basePaletteId)]);else{field.setProperties({Estado:{type:'VARIABLE_ALIAS',id:foregroundState.id}});await click(field,[when(all(eq(Q('enabled'),true),negate(eq(Q('density'),'0'))),[nav(fgPalette.id)])]);}}
 for(const value of densityValues){const cell=editor.findOne(n=>n.name==='Densidade · '+value),swatch=cell.findOne(n=>n.name==='Amostra · '+value);swatch.setProperties({Estado:{type:'VARIABLE_ALIAS',id:densityStates[value].id}});await click(cell,chooseDensity(value));}
 await click(editor.findOne(n=>n.name==='Sem fundo'),[set(D('paragraphFill'),'Nenhum'),set(Q('enabled'),false),set(Q('own'),true),...refreshShd(),...changed()]);
 const origin=await popup(root,theme,false,'Origem do fundo',[{label:'Origem do preenchimento',actions:[]},{label:'Usar preenchimento herdado',actions:resetShd}],240,232,336);origin.name='Overlay · Origem do fundo · '+theme;origin.x=141000+(theme==='Escuro'?1200:0);origin.y=1600;
 const box=origin.children.find(n=>n.name.startsWith('Menu ·'));box.children[0].setProperties({Estado:'Indisponível'});box.children[0].findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',fillOrigin);await box.children[0].setReactionsAsync([]);await click(editor.findOne(n=>n.name==='Origem do fundo'),[...refreshShd(),nav(origin.id)]);
 const sub=bare(root,'Abas · Bordas e fundo',24,136,200,40,theme);for(const[name,x,stateVar]of[['Bordas',0,borderTabState],['Fundo',104,fillTabState]]){const tab=variant(tabSet,{Tema:theme,Selecionada:'Não'}).createInstance();sub.appendChild(tab);tab.name='Subaba · '+name;tab.resize(96,40);tab.x=x;label(tab,name);tab.setProperties({Selecionada:{type:'VARIABLE_ALIAS',id:stateVar.id}});await click(tab,show(name));}
 const sheet=root.findOne(n=>n.name==='Prévia · folha');sheet.fills=[{type:'SOLID',color:{r:1,g:1,b:1}}];for(const[name,color,opacity]of[['Fundo · base',D('paragraphFillPaint'),null],['Fundo · mistura',Q('foregroundPaint'),Q('opacity')]]){const n=figma.createRectangle();sheet.insertChild(name==='Fundo · base'?0:1,n);n.name=name;n.x=16;n.y=20;n.resize(320,320);n.fills=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:1,g:1,b:1}},'color',color)];n.setBoundVariable('visible',Q('enabled'));if(opacity)n.setBoundVariable('opacity',opacity);}
 const allNew=[...byName].filter(([name])=>name.startsWith('rascunho/shadingReview/')).map(([,v])=>v);
 for(const button of root.children.filter(n=>/Ação · (Aplicar|OK|Cancelar)/.test(n.name))){const cancel=button.name.endsWith('Cancelar'),extra=allNew.map(d=>cancel?copy(d,A(d.name.slice(9))):copy(A(d.name.slice(9)),d));await button.setReactionsAsync(button.reactions.map(r=>({...r,actions:flattenActions([...extra,...(r.actions||[]),...refreshShd()])})));}
 results.push({root:rootId,viewport:viewport.id,borders:borders.id,left:left.id,right:right.id,summary:summary.id,background:background.id,editor:editor.id,subnav:sub.id,origin:origin.id});
}
return {componentSet:fillSet.id,masters:Object.fromEntries(Object.entries(masters).map(([t,x])=>[t,x.node.id])),screens:results,palettes:paletteRecords,densities:densityValues,scope:'1040×704;claro/escuro;prévia lateral',pending:'Paleta de tema, origem por lado e percursos finais serão conferidos no próximo estágio.',appChanged:false};


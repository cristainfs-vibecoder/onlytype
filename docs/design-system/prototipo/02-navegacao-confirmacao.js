const theme = THEME;
const screenMap=new Map(page.children.filter(n=>n.name.startsWith('Protótipo · ')&&n.name.endsWith(' · '+theme)).map(n=>[n.name.slice(12,-(' · '+theme).length),n]));
const showFont=variable('interface/showFont','BOOLEAN',true),showParagraph=variable('interface/showParagraph','BOOLEAN',true),showNumbering=variable('interface/showNumbering','BOOLEAN',true),showCharacterInheritance=variable('interface/showCharacterInheritance','BOOLEAN',false);
const identity=variable('interface/identity','STRING','Corpo de texto · Estilo de parágrafo · Base: Normal');
const otherTheme=theme==='Claro'?'Escuro':'Claro';
const allScreens=page.children.filter(n=>n.name.startsWith('Protótipo · ')&&n.name.endsWith(' · '+theme));
let closed=page.children.find(n=>n.name==='Documento · '+theme);
if(!closed){closed=panel(page,'Documento · '+theme,2400+(theme==='Escuro'?1160:0),80,1040,704,theme);text(closed,'Documento',32,24,600,'title',theme);text(closed,'Corpo de texto',32,96,400,'title',theme);text(closed,'As alterações confirmadas permanecem na simulação.',32,136,700,'body',theme);const reopen=button(closed,'Editar estilo…',32,208,240,theme,true);await react(reopen,[nav(screenMap.get('Geral').id)]);}
for(const root of allScreens){
  const tab=root.name.slice(12,-(' · '+theme).length),mainTab=tab.startsWith('Fonte')?'Fonte':tab;
  for(const c of [...root.children])if(c.name.startsWith('Aba ·')||c.name==='Navegação de abas')c.remove();
  const row=figma.createAutoLayout('HORIZONTAL',{name:'Navegação de abas',itemSpacing:4});root.appendChild(row);row.x=24;row.y=88;row.fills=[];row.clipsContent=false;created.push(row.id);
  for(const [label,width,dest,visible] of [['Geral',64,'Geral',null],['Fonte',64,'Fonte Básico',showFont],['Parágrafo',96,'Parágrafo',showParagraph],['Tabulações',100,'Tabulações',showParagraph],['Bordas e fundo',132,'Bordas e fundo',showParagraph],['Numeração',108,'Numeração',showNumbering],['Idioma',76,'Idioma',showFont]]){
    const n=instance(row,'tab','Aba · '+label,0,0,width,theme,{Selecionada:mainTab===label?'Sim':'Não'});labelProperty(n,label);n.paddingLeft=8;n.paddingRight=8;n.primaryAxisAlignItems='CENTER';n.counterAxisAlignItems='CENTER';if(visible)n.setBoundVariable('visible',visible);await react(n,screenMap.get(dest).id===root.id?[copy(status,status)]:[nav(screenMap.get(dest).id)]);
  }
  const idtx=root.children.find(c=>c.type==='TEXT'&&c.y===56);if(idtx){bindText(idtx,identity);idtx.resize(800,idtx.height);}
  const stamp=text(root,'Sem alterações',260,662,388,'body',theme);stamp.name='Estado de aplicação';bindText(stamp,status);
  const themeButton=button(root,otherTheme,904,20,112,theme);themeButton.name='Alternar tema';const counterpart=page.children.find(n=>n.name==='Protótipo · '+tab+' · '+otherTheme);await react(themeButton,[nav(counterpart.id)]);
  const ownReset=root.children.find(c=>c.name==='Herdar caractere');if(ownReset)ownReset.setBoundVariable('visible',showCharacterInheritance);
  const sheet=root.children.find(c=>c.name==='Prévia · folha');if(sheet){const sample=sheet.findAllWithCriteria({types:['TEXT']}).find(t=>t.characters.includes('tipografia'));if(sample)bindText(sample,draft('preview','STRING','Uma boa tipografia organiza a leitura e torna o texto mais fluido.'));}
  const applyActions=[],cancelActions=[];
  for(const [name,v] of byName){if(!name.startsWith('rascunho/')||name==='rascunho/dirty')continue;const applied=byName.get(name.replace('rascunho/','aplicado/'));if(applied){applyActions.push(copy(applied,v));cancelActions.push(copy(v,applied));}}
  applyActions.push(set(dirty,false),set(status,'Alterações aplicadas'));
  cancelActions.push(set(dirty,false),set(status,'Sem alterações'),nav(closed.id));
  const nameError=byName.get('interface/nameError'),numberError=byName.get('interface/numericError');
  const invalid={type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'OR',expressionArguments:[alias(nameError),alias(numberError)]}};
  const apply=root.children.find(c=>c.name==='Ação · Aplicar'),ok=root.children.find(c=>c.name==='Ação · OK'),cancel=root.children.find(c=>c.name==='Ação · Cancelar');
  await react(apply,[{type:'CONDITIONAL',conditionalBlocks:[{condition:invalid,actions:[set(status,'Corrija o campo indicado')]},{condition:alias(dirty),actions:applyActions},{actions:[]}]}]);
  await react(ok,[when(invalid,[set(status,'Corrija o campo indicado')],[...applyActions,nav(closed.id)])]);
  await react(cancel,cancelActions);
  for(const sub of root.children.filter(c=>c.name.startsWith('Subaba ·'))){const dest=sub.name.endsWith('Básico')?'Fonte Básico':'Fonte Recursos';await react(sub,screenMap.get(dest).id===root.id?[copy(status,status)]:[nav(screenMap.get(dest).id)]);}
  mutated.push(root.id);frames[tab+'|'+theme]=root.id;
}
const start=screenMap.get('Geral');page.flowStartingPoints=[...page.flowStartingPoints.filter(f=>f.name!=='Editor de estilos · '+theme),{nodeId:start.id,name:'Editor de estilos · '+theme}];
return {...snapshot(),closed:closed.id,start:start.id};

const type=draft('type','STRING','Parágrafo');
const styleName=draft('name','STRING','Corpo de texto');
const base=draft('base','STRING','Normal');
draft('linked','BOOLEAN',false);
draft('family','STRING','Minion 3');
draft('bold','BOOLEAN',true);
draft('italic','BOOLEAN',false);
draft('underline','BOOLEAN',false);
draft('vertAlign','STRING','baseline');
draft('size','STRING','12');
draft('tracking','STRING','0');
draft('position','STRING','0');
draft('color','STRING','Automática');
draft('highlight','STRING','Nenhum');
draft('case','STRING','Normal');
draft('strike','STRING','Nenhum');
draft('language','STRING','Português (Brasil)');
draft('languageOrigin','STRING','Herdado de Normal');
for(const k of ['bold','italic','underline','vertAlign','family','size','color','highlight','case','strike','tracking','position']) draft('origin/'+k,'STRING',k==='italic'?'Definido neste estilo':'Herdado de Normal');
const nameError=variable('interface/nameError','BOOLEAN',false);
const numericError=variable('interface/numericError','BOOLEAN',false);
const preview=draft('preview','STRING','Uma boa tipografia organiza a leitura e torna o texto mais fluido.');
for(const theme of ['Claro','Escuro']) {
  let basic=page.children.find(n=>n.name==='Protótipo · Fonte Básico · '+theme);
  if(!basic){basic=sources[theme].clone();page.appendChild(basic);basic.name='Protótipo · Fonte Básico · '+theme;basic.x=80+(theme==='Escuro'?1160:0);basic.y=880;mark(basic);}else{basic.y=880;mutated.push(basic.id);}
  frames['Fonte Básico|'+theme]=basic.id;
  let para=page.children.find(n=>n.name==='Protótipo · Parágrafo · '+theme);
  if(!para){const src=await figma.getNodeByIdAsync(theme==='Claro'?'16:345':'16:726');para=src.clone();page.appendChild(para);para.name='Protótipo · Parágrafo · '+theme;para.x=80+(theme==='Escuro'?1160:0);para.y=2480;mark(para);}
  frames['Parágrafo|'+theme]=para.id;
  const general=shell(theme,'Geral',0);
  text(general,'Identificação',24,160,300,'title',theme);
  text(general,'Estilo',24,200,260,'label',theme);
  const catalog=select(general,'Corpo de texto',24,224,400,theme);binding(catalog,'catalog','Corpo de texto');
  const fresh=button(general,'Novo estilo',440,224,176,theme);controls.push({nodeId:fresh.id,key:'newStyle',kind:'action'});
  text(general,'Nome',24,280,260,'label',theme);
  const name=instance(general,'input','Nome do estilo',24,304,592,theme,{Estado:'Normal'});labelProperty(name,'Corpo de texto');bindText(name,styleName);controls.push({nodeId:name.id,key:'name',kind:'input'});
  const err=text(general,'Já existe um estilo com esse nome.',24,344,592,'body',theme);err.fills=[paint('ui-danger',theme)];err.setBoundVariable('visible',nameError);
  text(general,'Tipo',24,384,260,'label',theme);const ty=select(general,'Parágrafo',24,408,232,theme);bindText(ty,type);controls.push({nodeId:ty.id,key:'type',kind:'select'});
  text(general,'Baseado em',280,384,300,'label',theme);const ba=select(general,'Normal',280,408,336,theme);bindText(ba,base);controls.push({nodeId:ba.id,key:'base',kind:'select'});
  const linked=button(general,'Estilo vinculado',24,488,192,theme);controls.push({nodeId:linked.id,key:'linkedExample',kind:'example'});
  const genTip=button(general,'Opções de criação ⋯',232,488,224,theme);controls.push({nodeId:genTip.id,key:'creationMenu',kind:'menu'});

  const resources=shell(theme,'Fonte Recursos',2);
  for(const [label,x,w,active] of [['Básico',24,100,false],['Recursos da fonte',124,180,true]]) {const t=instance(resources,'tab','Subaba · '+label,x,128,w,theme,{Selecionada:active?'Sim':'Não'});labelProperty(t,label);}
  text(resources,'Família e face',24,184,340,'label',theme);
  const rf=select(resources,'Minion 3',24,208,376,theme);bindText(rf,draft('family','STRING','Minion 3'));controls.push({nodeId:rf.id,key:'family',kind:'select'});
  const face=select(resources,'Negrito',416,208,200,theme);binding(face,'face','Negrito');controls.push({nodeId:face.id,key:'face',kind:'select'});
  const list=panel(resources,'Catálogo OpenType · rolagem',24,264,592,352,theme);list.overflowDirection='VERTICAL';
  controls.push({nodeId:list.id,key:'featureCatalog',kind:'scroll'});
  const inherit=button(resources,'↶  Herdar recursos',24,656,212,theme);controls.push({nodeId:inherit.id,key:'inheritFeatures',kind:'action'});

  const tabs=shell(theme,'Tabulações',4);
  text(tabs,'Paradas de tabulação',24,160,400,'title',theme);
  const tablist=panel(tabs,'Lista de paradas',24,200,280,320,theme);tablist.strokes=[paint('ui-border',theme)];tablist.cornerRadius=6;
  const noSel=text(tablist,'Selecione uma parada',12,16,256,'body',theme);noSel.setBoundVariable('visible',variable('interface/noTabSelection','BOOLEAN',true));
  const tabData=[['36 pt · Esquerda',false],['72 pt · Centro',false],['108 pt · Direita',false]];
  for(let i=0;i<3;i++){const row=button(tablist,tabData[i][0],8,48+i*48,264,theme);row.setBoundVariable('visible',draft('tab/'+i+'/exists','BOOLEAN',tabData[i][1]));controls.push({nodeId:row.id,key:'tab/'+i,kind:'tabRow'});}
  text(tabs,'Posição',328,200,260,'label',theme);const pos=numeric(tabs,'36',520,224,theme);binding(pos,'tabPosition','36');
  text(tabs,'Alinhamento',328,280,260,'label',theme);const align=select(tabs,'Esquerda',328,304,288,theme);binding(align,'tabAlignment','Esquerda');
  const add=button(tabs,'Adicionar',328,368,136,theme,true),update=button(tabs,'Atualizar',480,368,136,theme),remove=button(tabs,'Remover',328,416,288,theme);
  for(const [n,key] of [[add,'tabAdd'],[update,'tabUpdate'],[remove,'tabRemove']])controls.push({nodeId:n.id,key,kind:'action'});
  const preserved=button(tabs,'Paradas especiais…',24,552,280,theme);controls.push({nodeId:preserved.id,key:'specialTabs',kind:'example'});

  const borders=shell(theme,'Bordas e fundo',5);
  text(borders,'Bordas do parágrafo',24,160,400,'title',theme);
  const sides=['Superior','Inferior','Esquerda','Direita','Entre parágrafos'];
  for(let i=0;i<sides.length;i++){const n=button(borders,sides[i],24+(i%3)*200,200+Math.floor(i/3)*40,i===4?192:184,theme);controls.push({nodeId:n.id,key:'borderSide/'+sides[i],kind:'exclusive'});}
  text(borders,'Traço',24,304,260,'label',theme);const stroke=select(borders,'Contínuo',24,328,272,theme);binding(stroke,'borderStroke','Contínuo');
  text(borders,'Espessura',328,304,150,'label',theme);const thick=numeric(borders,'0,5',328,328,theme);binding(thick,'borderWidth','0,5');
  text(borders,'Distância',488,304,130,'label',theme);const distance=numeric(borders,'0',520,328,theme);binding(distance,'borderSpace','0');
  text(borders,'Cor da borda',24,392,272,'label',theme);const bc=select(borders,'#333333',24,416,272,theme);binding(bc,'borderColor','#333333');
  text(borders,'Fundo do parágrafo',328,392,288,'label',theme);const bg=select(borders,'#FFFFFF',328,416,288,theme);binding(bg,'paragraphFill','#FFFFFF');
  const borderPreserved=button(borders,'Bordas especiais…',24,496,272,theme);controls.push({nodeId:borderPreserved.id,key:'specialBorders',kind:'example'});

  const numbering=shell(theme,'Numeração',6);
  text(numbering,'Lista do estilo',24,160,400,'title',theme);
  text(numbering,'Nova lista',24,200,260,'label',theme);const nt=select(numbering,'Numeração simples',24,224,376,theme);binding(nt,'listKind','Numeração simples');
  const createList=button(numbering,'Criar lista',416,224,200,theme,true);controls.push({nodeId:createList.id,key:'listCreate',kind:'action'});
  text(numbering,'Lista vinculada',24,288,360,'label',theme);const linkedList=select(numbering,'Sem vínculo próprio',24,312,592,theme);binding(linkedList,'list','Sem vínculo próprio');
  text(numbering,'Nível do estilo',24,376,360,'label',theme);const level=select(numbering,'1',24,400,176,theme);binding(level,'listLevel','1');
  const configure=button(numbering,'Configurar numeração…',224,400,392,theme);controls.push({nodeId:configure.id,key:'nativeNumbering',kind:'action'});
  const prepared=text(numbering,'Configuração preparada',24,464,592,'body',theme);prepared.setBoundVariable('visible',draft('listPrepared','BOOLEAN',false));

  const language=shell(theme,'Idioma',7);
  text(language,'Idioma do texto',24,160,400,'title',theme);
  text(language,'Latino',24,216,400,'label',theme);const lang=select(language,'Português (Brasil)',24,240,592,theme);binding(lang,'language','Português (Brasil)');
  const langOrigin=button(language,'Origem do idioma ⋯',24,304,272,theme);controls.push({nodeId:langOrigin.id,key:'languageOrigin',kind:'menu'});
  const langInherit=button(language,'↶  Herdar idioma',312,304,304,theme);controls.push({nodeId:langInherit.id,key:'inheritLanguage',kind:'action'});
  const imported=button(language,'Idioma importado…',24,392,272,theme);controls.push({nodeId:imported.id,key:'importedLanguage',kind:'example'});
}
return snapshot();

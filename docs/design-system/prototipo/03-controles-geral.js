const theme=THEME;
const roots=page.children.filter(n=>n.name.startsWith('Protótipo · ')&&n.name.endsWith(' · '+theme));
const rootFor=name=>roots.find(n=>n.name==='Protótipo · '+name+' · '+theme);
const D=key=>byName.get('rascunho/'+key);
const ui=(key,type,value)=>variable('interface/'+key,type,value);
const close={type:'CLOSE'};
async function overlay(name,x,y,w,options) {
  let root=page.children.find(n=>n.name==='Overlay · '+name+' · '+theme);
  if(root)return root;
  root=panel(page,'Overlay · '+name+' · '+theme,5000+(theme==='Escuro'?1160:0),80+page.children.filter(n=>n.name.startsWith('Overlay ·')&&n.name.endsWith(theme)).length*760,1040,704,theme);root.fills=[];
  const backdrop=figma.createRectangle();root.appendChild(backdrop);backdrop.name='Fechar ao clicar fora';backdrop.resize(1040,704);backdrop.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:0.02}];created.push(backdrop.id);await react(backdrop,[close]);
  const box=figma.createAutoLayout('VERTICAL',{name:'Menu · '+name,itemSpacing:0,paddingTop:4,paddingBottom:4,paddingLeft:4,paddingRight:4});root.appendChild(box);box.x=x;box.y=y;box.resize(w,Math.min(440,options.length*36+8));box.primaryAxisSizingMode='FIXED';box.counterAxisSizingMode='FIXED';box.fills=[paint('ui-floating',theme)];box.strokes=[paint('ui-border',theme)];box.cornerRadius=6;box.clipsContent=true;box.overflowDirection='VERTICAL';created.push(box.id);
  for(const opt of options){const n=instance(box,'menu',opt.label,0,0,w-8,theme,{Estado:opt.disabled?'Indisponível':'Normal'});labelProperty(n,opt.label);n.resize(w-8,36);const ic=n.findAllWithCriteria({types:['INSTANCE']}).find(i=>i.name==='ONLYOFFICE / Ícone');if(ic)ic.visible=false;if(!opt.disabled)await react(n,[...(opt.actions||[]),...(opt.close===false?[]:[close])]);controls.push({nodeId:n.id,key:name+'/'+opt.label,kind:opt.disabled?'disabledOption':'option'});}
  await root.setReactionsAsync([{trigger:{type:'ON_KEY_DOWN',device:'KEYBOARD',keyCodes:[27]},actions:[close]}]);mutated.push(root.id);return root;
}
async function dropdown(node,name,key,values,x,y,w=280,extra=()=>[]) {
  const v=D(key);const items=values.map(o=>typeof o==='string'?{label:o,value:o}:o);
  const m=await overlay(name,x,y,w,items.map(o=>({label:o.label,disabled:o.disabled,actions:[set(v,o.value),...changed(),...extra(o)]})));
  await react(node,[nav(m.id,'OVERLAY')]);return m;
}
const linked=D('linked'),nameError=byName.get('interface/nameError');
const specialTabs=ui('specialTabs','BOOLEAN',false),specialBorders=ui('specialBorders','BOOLEAN',false);
const showFont=ui('showFont','BOOLEAN',true),showParagraph=ui('showParagraph','BOOLEAN',true),showNumbering=ui('showNumbering','BOOLEAN',true),showInheritance=ui('showCharacterInheritance','BOOLEAN',false);
function typeActions(t){return [set(D('type'),t),set(showFont,t!=='Numeração'),set(showParagraph,t==='Parágrafo'),set(showNumbering,t==='Parágrafo'||t==='Numeração'),set(showInheritance,t==='Caractere'),set(ui('identity','STRING',''),t==='Parágrafo'?'Novo estilo · Parágrafo':'Novo estilo · '+t)];}
const general=rootFor('Geral');
for(const c of [...general.children])if(['Estilo vinculado','Opções de criação ⋯'].includes(c.name)){c.remove();}
const badge=text(general,'Vinculado',24,488,250,'label',theme);badge.setBoundVariable('visible',linked);
const nameNode=general.children.find(n=>n.name==='Nome do estilo');
const nameMenu=await overlay('Editar nome',24,340,592,[
 {label:'Corpo editorial',actions:[set(D('name'),'Corpo editorial'),set(nameError,false),...changed(),set(ui('identity','STRING',''),'Corpo editorial · Rascunho')]},
 {label:'Corpo de texto com notas e referências editoriais',actions:[set(D('name'),'Corpo de texto com notas e referências editoriais'),set(nameError,false),...changed()]},
 {label:'Normal',actions:[set(D('name'),'Normal'),set(nameError,true),...changed()]},
 {label:'Limpar nome',actions:[set(D('name'),''),set(nameError,true),...changed()]}
]);await react(nameNode,[nav(nameMenu.id,'OVERLAY')]);
const typeNode=general.children.find(n=>n.type==='INSTANCE'&&n.componentProperties&&n.findAllWithCriteria({types:['TEXT']}).some(t=>t.boundVariables.characters?.id===D('type').id));
const typesMenu=await overlay('Tipo',24,444,232,['Caractere','Parágrafo','Tabela','Numeração'].map(t=>({label:t,actions:[...typeActions(t),set(D('name'),''),set(D('base'),'Sem estilo base'),set(linked,false),set(nameError,true),...changed()]})));
await react(typeNode,[nav(typesMenu.id,'OVERLAY')]);
const baseNode=general.children.find(n=>n.type==='INSTANCE'&&n.findAllWithCriteria({types:['TEXT']}).some(t=>t.boundVariables.characters?.id===D('base').id));
const baseMenu=await overlay('Baseado em',280,444,336,[{label:'Normal',actions:[set(D('base'),'Normal'),...changed()]},{label:'Texto editorial',actions:[set(D('base'),'Texto editorial'),...changed()]},{label:'Sem estilo base',actions:[set(D('base'),'Sem estilo base'),...changed()]},{label:'Corpo de texto — ciclo de herança',disabled:true}]);
await react(baseNode,[when(alias(linked),[set(status,'A base do estilo vinculado é preservada')],[nav(baseMenu.id,'OVERLAY')])]);
const catalogNode=general.children.find(n=>n.type==='INSTANCE'&&n.findAllWithCriteria({types:['TEXT']}).some(t=>t.boundVariables.characters?.id===D('catalog').id));
const catalogChoices=[['Corpo de texto','Parágrafo',false,false,false],['Ênfase','Caractere',false,false,false],['Título vinculado','Parágrafo',true,false,false],['Tabela editorial','Tabela',false,false,false],['Lista editorial','Numeração',false,false,false],['Estilo importado especial','Parágrafo',false,true,true]];
const catalogMenu=await overlay('Estilos do documento',24,260,400,catalogChoices.map(([name,t,l,st,sb])=>({label:name,actions:[set(D('name'),name),set(D('catalog'),name),...typeActions(t),set(linked,l),set(showInheritance,t==='Caractere'&&!l),set(nameError,false),set(specialTabs,st),set(specialBorders,sb),set(D('base'),t==='Caractere'?'Texto padrão':'Normal'),set(ui('identity','STRING',''),name+' · Estilo de '+t.toLocaleLowerCase('pt-BR')),set(status,'Sem alterações')]})));
await react(catalogNode,[when(alias(dirty),[set(status,'Aplique ou cancele as alterações antes de trocar de estilo')],[nav(catalogMenu.id,'OVERLAY')])]);
const newStyle=general.children.find(n=>n.name==='Novo estilo');await react(newStyle,[when(alias(dirty),[set(status,'Aplique ou cancele as alterações antes de criar outro estilo')],[...typeActions('Caractere'),set(D('name'),''),set(D('base'),'Sem estilo base'),set(linked,false),set(nameError,true),...changed()])]);
for(const [name,key,msg] of [['Tabulações','specialTabs','As tabulações especiais deste estilo serão preservadas.'],['Bordas e fundo','specialBorders','As bordas especiais deste estilo serão preservadas.']]){
 const root=rootFor(name);for(const n of [...root.children])if(n.name==='Paradas especiais…'||n.name==='Bordas especiais…')n.remove();const notice=text(root,msg,24,552,592,'body',theme);notice.setBoundVariable('visible',ui(key,'BOOLEAN',false));
}
const language=rootFor('Idioma');
const langNode=language.children.find(n=>n.type==='INSTANCE'&&n.findAllWithCriteria({types:['TEXT']}).some(t=>t.boundVariables.characters?.id===D('language').id));
await dropdown(langNode,'Idioma latino','language',['Português (Brasil)','Português (Portugal)','English (United States)','English (United Kingdom)','Español','Français','Deutsch'],24,276,592,()=>[set(D('languageOrigin'),'Definido neste estilo')]);
const langInherit=language.children.find(n=>n.name==='↶  Herdar idioma');langInherit.setBoundVariable('visible',showInheritance);await react(langInherit,[set(D('language'),'Português (Brasil)'),set(D('languageOrigin'),'Herdado de Texto padrão'),...changed()]);
const originMenu=await overlay('Origem do idioma',24,340,400,[{label:'Idioma do texto: latino',disabled:true},{label:'Herdado de Texto padrão',disabled:true},{label:'Herdar idioma',actions:[when(alias(showInheritance),[set(D('language'),'Português (Brasil)'),set(D('languageOrigin'),'Herdado de Texto padrão'),...changed()],[set(status,'Herança individual indisponível neste tipo de estilo')])]}]);
await react(language.children.find(n=>n.name==='Origem do idioma ⋯'),[nav(originMenu.id,'OVERLAY')]);
const importedNode=language.children.find(n=>n.name==='Idioma importado…');if(importedNode)importedNode.remove();
return {...snapshot(),overlays:page.children.filter(n=>n.name.startsWith('Overlay ·')&&n.name.endsWith(theme)).map(n=>({id:n.id,name:n.name}))};

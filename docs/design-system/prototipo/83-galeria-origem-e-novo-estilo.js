// Autoria somente no Figma. Reorganiza controles existentes; não altera o aplicativo.
const page=await figma.getNodeByIdAsync('47:2');await figma.setCurrentPageAsync(page);figma.skipInvisibleInstanceChildren=false;
const vars=await figma.variables.getLocalVariablesAsync(),byName=new Map(vars.map(v=>[v.name,v]));
const collection=await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:46:880');
await figma.loadFontAsync({family:'Inter',style:'Regular'});await figma.loadFontAsync({family:'Inter',style:'Medium'});
const created=[],mutated=[],removed=[],records=[];
function mark(n){created.push(n.id);if(n.children)created.push(...n.findAll(()=>true).map(t=>t.id));return n;}
function variable(name,type,value){let v=byName.get(name);if(!v){v=figma.variables.createVariable(name,collection,type);v.scopes=type==='STRING'?['TEXT_CONTENT']:['ALL_SCOPES'];v.hiddenFromPublishing=true;v.setValueForMode(collection.defaultModeId,value);byName.set(name,v);created.push(v.id);}return v;}
const D=k=>byName.get('rascunho/'+k),A=k=>byName.get('aplicado/'+k),U=(k,type='STRING',value='')=>variable('interface/numbering/'+k,type,value);
function datum(value){const type=typeof value==='boolean'?'BOOLEAN':'STRING';return {type,resolvedType:type,value};}
function alias(v){return {type:'VARIABLE_ALIAS',resolvedType:v.resolvedType,value:{type:'VARIABLE_ALIAS',id:v.id}};}
function set(v,value){return {type:'SET_VARIABLE',variableId:v.id,variableValue:datum(value)};}
function copy(to,from){return {type:'SET_VARIABLE',variableId:to.id,variableValue:alias(from)};}
function eq(v,value){return {type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'EQUALS',expressionArguments:[alias(v),datum(value)]}};}
function when(condition,actions,no=[]){return {type:'CONDITIONAL',conditionalBlocks:[{condition,actions},{actions:no}]};}
const dirty=D('dirty'),status=byName.get('interface/status'),inspect=byName.get('interface/numbering/inspect');
const selectedStyle=U('linkedStyle','STRING','Corpo de texto'),linkLabel=U('linkedStyleLabel','STRING','Estilo do nível 1'),conflict=U('bindingConflict','BOOLEAN',false),conflictText=U('bindingConflictText','STRING',''),pendingStyle=U('pendingStyle'),pendingLevel=U('pendingLevel');
const ownerDefaults=['Corpo de texto',...Array.from({length:8},(_,i)=>'Título '+(i+2))];
for(let i=1;i<=9;i++)for(const scope of ['rascunho/','aplicado/'])variable(scope+'numbering/level'+i+'/linkedStyle','STRING',ownerDefaults[i-1]);
function currentLink(i){return [copy(selectedStyle,D('numbering/level'+i+'/linkedStyle')),set(linkLabel,'Estilo do nível '+i),set(conflict,false)];}
function changed(){return [set(dirty,true),set(status,'Alterações pendentes')];}
function paint(name,theme){const v=vars.find(v=>v.name===name&&v.variableCollectionId===(theme==='Claro'?'VariableCollectionId:3:3':'VariableCollectionId:3:37'));let value=Object.values(v.valuesByMode)[0];while(value?.type==='VARIABLE_ALIAS')value=Object.values(vars.find(q=>q.id===value.id).valuesByMode)[0];return figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:value.r,g:value.g,b:value.b},opacity:value.a??1},'color',v);}
const selectSet=await figma.getNodeByIdAsync('5:226'),buttonSet=await figma.getNodeByIdAsync('5:87'),menuSet=await figma.getNodeByIdAsync('7:121'),numSet=await figma.getNodeByIdAsync('5:137'),sectionSet=await figma.getNodeByIdAsync('7:209'),bindingSet=await figma.getNodeByIdAsync('218:1776'),accordionSet=await figma.getNodeByIdAsync('218:1803');
function variant(set,p){return set.children.find(n=>Object.entries(p).every(([k,v])=>n.variantProperties[k]===v));}
function label(n,value){const key=Object.keys(n.componentProperties).find(k=>n.componentProperties[k].type==='TEXT');if(key)n.setProperties({[key]:value});}
function tx(parent,text,w,theme){const n=figma.createText();parent.appendChild(n);n.name=text;n.characters=text;n.fontName={family:'Inter',style:'Regular'};n.fontSize=12;n.lineHeight={unit:'PIXELS',value:20};n.fills=[paint('ui-text',theme)];n.textAutoResize='HEIGHT';n.resize(w,20);created.push(n.id);return n;}
function stack(parent,name,w){const n=figma.createAutoLayout('VERTICAL');parent.appendChild(n);n.name=name;n.fills=[];n.resize(w,32);n.primaryAxisSizingMode='AUTO';n.counterAxisSizingMode='FIXED';n.itemSpacing=12;created.push(n.id);return n;}
function row(parent,name,w,gap=12){const n=figma.createAutoLayout('HORIZONTAL');parent.appendChild(n);n.name=name;n.fills=[];n.resize(w,32);n.primaryAxisSizingMode='AUTO';n.counterAxisSizingMode='FIXED';n.itemSpacing=gap;n.counterAxisAlignItems='CENTER';created.push(n.id);return n;}
function card(parent,name,w,theme){const n=stack(parent,'Grupo · '+name,w);n.paddingTop=40;n.paddingBottom=12;n.paddingLeft=12;n.paddingRight=12;const bg=variant(sectionSet,{Tema:theme,Conteúdo:'Livre'}).createInstance();n.appendChild(bg);bg.layoutPositioning='ABSOLUTE';bg.x=0;bg.y=0;bg.resize(w,164);bg.constraints={horizontal:'STRETCH',vertical:'STRETCH'};label(bg,name);bg.name='Contorno · '+name;mark(bg);return n;}
function cardSize(n){const bg=n.children.find(c=>c.name.startsWith('Contorno ·'));bg.resize(n.width,n.height);}
function field(wrapper,w,newLabel){const children=[...wrapper.children],title=children.find(n=>n.type==='TEXT');wrapper.layoutMode='VERTICAL';wrapper.itemSpacing=4;wrapper.primaryAxisSizingMode='FIXED';wrapper.counterAxisSizingMode='FIXED';wrapper.paddingLeft=0;wrapper.paddingRight=0;wrapper.paddingTop=0;wrapper.paddingBottom=0;wrapper.resize(w,56);if(title){if(newLabel)title.characters=newLabel;title.fontSize=12;title.resize(w,20);}const slot=figma.createFrame();wrapper.appendChild(slot);slot.name='Campo · '+wrapper.name;slot.fills=[];slot.resize(w,32);created.push(slot.id);for(const c of children){if(c===title)continue;slot.appendChild(c);c.layoutPositioning='AUTO';c.x=c.name.startsWith('Aumentar')||c.name.startsWith('Diminuir')?76:0;c.y=c.name.startsWith('Diminuir')?16:0;if(c.type==='INSTANCE')c.resize(w,32);mutated.push(c.id);}mutated.push(wrapper.id);return wrapper;}
let conditionSerial=0;
function flattenActions(actions,guard=null){
 const out=[];const combine=(a,b)=>a?{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[a,b]}}:b;
 const negate=a=>({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[a]}});
 function refs(v,set=new Set()){if(v?.type==='VARIABLE_ALIAS')set.add(v.value.id);if(v?.type==='EXPRESSION')for(const x of v.value.expressionArguments||[])refs(x,set);return set;}
 function writes(a,set=new Set()){for(const x of a||[]){if(x.type==='SET_VARIABLE')set.add(x.variableId);if(x.type==='CONDITIONAL')for(const b of x.conditionalBlocks)writes(b.actions,set);}return set;}
 for(const action of actions||[]){if(action.type==='CONDITIONAL'){
   const nested=action.conditionalBlocks.some(b=>(b.actions||[]).some(a=>a.type==='CONDITIONAL'));
   if(!guard&&!nested){out.push(action);continue;}
   let condition=action.conditionalBlocks[0].condition;
   const changed=writes(action.conditionalBlocks.flatMap(b=>b.actions||[]));
   if([...refs(condition)].some(id=>changed.has(id))){const snap=U('v2Condition/'+(++conditionSerial),'BOOLEAN',false);const save={type:'SET_VARIABLE',variableId:snap.id,variableValue:condition};out.push(guard?when(guard,[save]):save);condition=alias(snap);}
   for(let i=0;i<action.conditionalBlocks.length;i++)out.push(...flattenActions(action.conditionalBlocks[i].actions,combine(guard,i===0?condition:negate(condition))));
 }else out.push(guard?when(guard,[action]):action);}return out;
}
function click(n,actions){actions=flattenActions(actions);mutated.push(n.id);return n.setReactionsAsync([{trigger:{type:'ON_CLICK'},actions}]);}
function nav(id){return {type:'NODE',destinationId:id,navigation:'OVERLAY',transition:null,resetInteractiveComponents:false,resetScrollPosition:false};}
const close={type:'CLOSE'};
async function popup(root,theme,compact,name,options,x,y,w=300){const overlay=figma.createFrame();page.appendChild(overlay);overlay.name='Overlay · Numeração v2 · '+name+' · '+(compact?'Compacto · ':'')+theme;overlay.x=22000+(compact?1200:0)+(theme==='Escuro'?2400:0);overlay.y=16000+records.length*1000;overlay.resize(root.width,root.height);overlay.fills=[];const backdrop=figma.createRectangle();overlay.appendChild(backdrop);backdrop.name='Fechar ao clicar fora';backdrop.resize(root.width,root.height);backdrop.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:.001}];await click(backdrop,[close]);const box=stack(overlay,'Menu · '+name,w);box.x=Math.min(x,root.width-w-16);box.y=Math.max(136,Math.min(y,root.height-Math.min(360,options.length*36+8)-16));box.itemSpacing=0;box.paddingTop=4;box.paddingBottom=4;box.paddingLeft=4;box.paddingRight=4;box.resize(w,Math.min(360,options.length*36+8));box.primaryAxisSizingMode='FIXED';box.overflowDirection='VERTICAL';box.clipsContent=true;box.fills=[paint('ui-floating',theme)];box.strokes=[paint('ui-border',theme)];box.cornerRadius=6;for(const opt of options){const n=variant(menuSet,{Tema:theme,Estado:'Normal'}).createInstance();box.appendChild(n);label(n,opt.label);n.name=opt.label;n.resize(w-8,36);for(const i of n.findAllWithCriteria({types:['INSTANCE']}))i.visible=false;await click(n,[...opt.actions,close]);}await overlay.setReactionsAsync([{trigger:{type:'ON_KEY_DOWN',device:'KEYBOARD',keyCodes:[27]},actions:[close]}]);mark(overlay);return overlay;}
function bindOwnedStyle(style){const owner=U('ownerFound','BOOLEAN',false);const actions=[set(owner,false),set(conflict,false)];for(let i=1;i<=9;i++)actions.push(when(eq(D('numbering/level'+i+'/linkedStyle'),style),[when(eq(inspect,String(i)),[],[set(owner,true),set(conflict,true),set(pendingStyle,style),set(pendingLevel,String(i)),set(conflictText,'Estilo em uso no nível '+i+'.')])],[]));actions.push(when(eq(owner,false),[...Array.from({length:9},(_,j)=>when(eq(inspect,String(j+1)),[set(D('numbering/level'+(j+1)+'/linkedStyle'),style)],[])),set(selectedStyle,style),when(eq(D('name'),style),[copy(D('listLevel'),inspect)],[]),...changed()],[]));return actions;}
// Executar com o prefixo de helpers de60. Somente Figma; sem código do aplicativo.
const defaults={nextStyle:'Mesmo estilo',nextOwn:true,qFormat:true,qFormatOwn:true,priority:'99',priorityOwn:true};
for(const scope of ['rascunho/','aplicado/'])for(const[k,v]of Object.entries(defaults))variable(scope+'general/'+k,typeof v==='boolean'?'BOOLEAN':'STRING',v);
const G=k=>D('general/'+k),I=(k,type,value)=>variable('interface/general/'+k,type,value);
const compat=I('compatOpen','BOOLEAN',false),compatClosed=I('compatClosed','BOOLEAN',true),priorityDisplay=I('priorityDisplay','STRING','99');
const qOn=I('qOn','BOOLEAN',true),qOff=I('qOff','BOOLEAN',false),checkbox=await figma.getNodeByIdAsync('229:1179');
function refreshGeneral(){return[copy(priorityDisplay,G('priority')),when(eq(G('priorityOwn'),false),[set(priorityDisplay,'—')]),copy(qOn,G('qFormat')),when(eq(G('qFormat'),true),[set(qOff,false)],[set(qOff,true)])];}
function growrow(parent,name,w,gap=12){const n=row(parent,name,w,gap);n.primaryAxisSizingMode='FIXED';n.counterAxisSizingMode='AUTO';return n;}
function slot(parent,name,w){const n=figma.createFrame();parent.appendChild(n);n.name=name;n.layoutMode='HORIZONTAL';n.primaryAxisSizingMode='FIXED';n.counterAxisSizingMode='FIXED';n.fills=[];n.resize(w,32);n.clipsContent=false;created.push(n.id);return n;}
function oldField(parent,name,w,title,nodes){const wrap=stack(parent,name,w);wrap.itemSpacing=4;const t=tx(wrap,title,w,theme),s=slot(wrap,'Campo · '+name,w);for(const n of nodes){s.appendChild(n);n.layoutPositioning='ABSOLUTE';n.x=0;n.y=0;n.resize(w,32);mutated.push(n.id);}return{s,wrap,title:t};}
function mount(n,parent,w){parent.appendChild(n);n.layoutPositioning='AUTO';n.resize(w,n.height);if(n.type==='TEXT'){n.textAutoResize='HEIGHT';n.fontSize=12;n.lineHeight={unit:'PIXELS',value:20};}mutated.push(n.id);return n;}
async function select(parent,title,key,w,options,root,theme,compact){const wrap=stack(parent,title,w);wrap.itemSpacing=4;tx(wrap,title,w,theme);const n=variant(selectSet,{Tema:theme,Estado:'Normal'}).createInstance();wrap.appendChild(n);n.name=title;n.resize(w,32);n.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',G(key));mark(n);const m=await popup(root,theme,compact,'Geral · '+title,options,24,300,Math.min(336,w));m.name='Overlay · Geral · '+title+' · '+(compact?'Compacto · ':'')+theme;await click(n,[nav(m.id)]);return{wrap,n,menu:m};}

const origin=I('qOrigin','STRING','Definido neste estilo');
for(const [id,theme,compact]of [['59:425','Claro',false],['59:2201','Escuro',false],['135:24584','Claro',true],['135:26660','Escuro',true]]){
 const root=await figma.getNodeByIdAsync(id),q=root.findOne(n=>n.name==='Mostrar na galeria');
 const more=variant(buttonSet,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();q.appendChild(more);more.layoutPositioning='ABSOLUTE';more.name='Origem e padrão da galeria';more.resize(32,32);more.x=q.width-32;more.y=0;label(more,'⋯');mark(more);
 const menu=await popup(root,theme,compact,'Geral · Origem da galeria',[{label:'Definido neste estilo',actions:[]},{label:'Usar padrão do documento',actions:[set(G('qFormat'),false),set(G('qFormatOwn'),false),...refreshGeneral(),...changed()]}],compact?168:392,300,284);menu.name='Overlay · Geral · Origem da galeria · '+(compact?'Compacto · ':'')+theme;
 const header=menu.findOne(n=>n.type==='INSTANCE'&&n.name==='Definido neste estilo');header.setProperties({Estado:'Indisponível'});header.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',origin);await header.setReactionsAsync([]);mutated.push(header.id);
 await click(more,[set(origin,'Definido neste estilo'),when(eq(G('qFormatOwn'),false),[set(origin,'Padrão do documento')]),nav(menu.id)]);
 const newButton=root.findOne(n=>n.name==='Novo estilo'&&n.type==='INSTANCE');
 const actions=[set(G('nextStyle'),'Mesmo estilo'),set(G('nextOwn'),false),set(G('qFormat'),false),set(G('qFormatOwn'),false),set(G('priority'),'99'),set(G('priorityOwn'),false),...refreshGeneral()];
 await newButton.setReactionsAsync(newButton.reactions.map(r=>({...r,actions:flattenActions([when(eq(dirty,false),actions),...(r.actions||[])])})));mutated.push(newButton.id);
}
return{createdNodeIds:[...new Set(created)],mutatedNodeIds:[...new Set(mutated)],newStyleReset:true,galleryOriginAndReset:true};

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

const active=variable('interface/numbering/paragraphEditor/expanded','BOOLEAN',false),inactive=variable('interface/numbering/paragraphEditor/collapsed','BOOLEAN',true),title=variable('interface/numbering/paragraphEditor/title','STRING','Parágrafo do nível 1');
const views=['Parágrafo','Tabulações','Bordas','Fundo'],show=Object.fromEntries(views.map((k,i)=>[k,variable('interface/numbering/paragraphEditor/show/'+i,'BOOLEAN',i===0)])),hide=Object.fromEntries(views.map((k,i)=>[k,variable('interface/numbering/paragraphEditor/hide/'+i,'BOOLEAN',i!==0)]));
const tabSet=await figma.getNodeByIdAsync('7:77'),compositions=[],unlinks=[];
const byId=new Map(vars.map(v=>[v.id,v]));
async function snapshot(n){
 const all=[n,...n.findAll(()=>true)];let stripped=0;
 for(const x of all){if('reactions'in x&&x.reactions.length){await x.setReactionsAsync([]);stripped++;}
 for(const key of ['visible','opacity','characters']){const a=x.boundVariables?.[key],v=a?.id&&byId.get(a.id);if(v&&/^(rascunho|aplicado|interface)\//.test(v.name)){const value=x[key];x.setBoundVariable(key,null);x[key]=value;}}
 if(x.type==='INSTANCE'){const props={};for(const[k,p]of Object.entries(x.componentProperties))if(p.boundVariables?.value&&typeof p.value!=='object')props[k]=p.value;if(Object.keys(props).length)x.setProperties(props);}
 }
 return stripped;
}
for(const[rootId,theme,parentId,paraId,tabsId,borderId,fillId,styleMenu]of [
 ['59:1406','Claro','224:12107','292:13258','302:13705','390:17556','390:17570','223:12447'],
 ['59:3157','Escuro','224:12439','292:13747','302:14354','390:17940','390:17954','223:11857']
]){
 const parent=await figma.getNodeByIdAsync(parentId);if(parent.children.some(n=>n.name==='Parágrafo do nível · edição contextual'))throw Error('Composição já existe');
 const group=stack(parent,'Parágrafo do nível · edição contextual',672);group.itemSpacing=8;parent.insertChild(4,group);
 const headers=figma.createFrame();group.appendChild(headers);headers.name='Cabeçalho · Parágrafo do nível';headers.fills=[];headers.resize(672,32);
 for(const expanded of[false,true]){const h=variant(accordionSet,{Tema:theme,Estado:expanded?'Expandido':'Recolhido'}).createInstance();headers.appendChild(h);h.resize(672,32);label(h,'Parágrafo do nível 1');h.setBoundVariable('visible',expanded?active:inactive);const text=h.findOne(n=>n.type==='TEXT');text.setBoundVariable('characters',title);await click(h,[set(active,!expanded),set(inactive,expanded)]);}
 const body=stack(group,'Editor contextual · CNumberingLvl.ParaPr',672);body.itemSpacing=12;body.setBoundVariable('visible',active);
 const tabs=row(body,'Contexto · Parágrafo do nível',672,0),panes=[];
 for(let index=0;index<views.length;index++){const name=views[index],slot=figma.createFrame();tabs.appendChild(slot);slot.name='Aba contextual · '+name;slot.fills=[];slot.resize(name==='Tabulações'?128:120,40);
 for(const selected of[true,false]){const tab=variant(tabSet,{Tema:theme,Selecionada:selected?'Sim':'Não'}).createInstance();slot.appendChild(tab);label(tab,name);tab.resize(slot.width,40);tab.setBoundVariable('visible',selected?show[name]:hide[name]);await click(tab,views.flatMap(k=>[set(show[k],k===name),set(hide[k],k!==name)]));}}
 for(const[id,name]of[[paraId,'Parágrafo'],[tabsId,'Tabulações'],[borderId,'Bordas'],[fillId,'Fundo']]){const src=await figma.getNodeByIdAsync(id),copy=src.clone();body.appendChild(copy);copy.name='Nível · '+name;const stripped=await snapshot(copy);
 const excluded=[];for(const t of copy.findAll(n=>n.type==='TEXT'&&/tabulação padrão|recuo contextual|próximo parágrafo/i.test(n.characters))){const p=t.parent;if(p?.type==='FRAME'&&p.height<=84){excluded.push({text:t.characters,id:p.id});p.remove();}}
 copy.setBoundVariable('visible',show[name]);panes.push({id:copy.id,name,stripped,excluded,w:copy.width,h:copy.height});}
 const root=await figma.getNodeByIdAsync(rootId);
 function refresh(actions){return actions.flatMap(a=>{if(a.type==='CONDITIONAL')return[{...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:refresh(b.actions)}))}];return a.type==='SET_VARIABLE'&&a.variableId===inspect.id&&/^[1-9]$/.test(a.variableValue?.value)?[a,set(title,'Parágrafo do nível '+a.variableValue.value)]:[a];});}
 let patched=0;for(const n of root.findAll(n=>n.reactions?.length)){const old=JSON.stringify(n.reactions),next=n.reactions.map(r=>({...r,actions:refresh(r.actions)}));if(old!==JSON.stringify(next)){await n.setReactionsAsync(next);patched++;}}
 const menu=await figma.getNodeByIdAsync(styleMenu);if(menu.children.some(n=>n.name==='Sem estilo vinculado'))throw Error('Desvinculação já existe');
 const unlink=variant(menuSet,{Tema:theme,Estado:'Normal'}).createInstance();menu.insertChild(0,unlink);label(unlink,'Sem estilo vinculado');unlink.name='Sem estilo vinculado';unlink.resize(312,36);for(const icon of unlink.findAllWithCriteria({types:['INSTANCE']}))icon.visible=false;
 const actions=[];for(let i=1;i<=9;i++){const same={type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'EQUALS',expressionArguments:[alias(D('numbering/level'+i+'/linkedStyle')),alias(D('name'))]}};actions.push(when(eq(inspect,String(i)),[when(same,[set(D('listLevel'),'—')]),set(D('numbering/level'+i+'/linkedStyle'),'Sem estilo vinculado')]));}
 await click(unlink,[...actions,set(selectedStyle,'Sem estilo vinculado'),set(conflict,false),...changed(),close]);
 compositions.push({root:rootId,theme,group:group.id,body:body.id,headers:headers.id,panes,levelTitlesPatched:patched,size:[root.width,root.height]});unlinks.push({menu:styleMenu,row:unlink.id});
}
return{compositions,unlinks,reused:['218:1803','7:77','7:209','390:17157'],newComponentSets:0,appChanged:false,scope:'Composição contextual, aberta na própria aba. Os campos clonados são referências visuais com reações e dados globais removidos; edição e transação por nível pertencem ao motor real.'};

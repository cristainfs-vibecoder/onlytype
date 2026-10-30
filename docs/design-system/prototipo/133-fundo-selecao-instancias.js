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

const values=[0,5,10,12,15,20,25,30,35,37,40,45,50,55,60,62,65,70,75,80,85,87,90,95,100],stateById=new Map(),flags={};
for(const n of values){const old=byName.get('interface/borderReview/density/'+n),flag=variable('interface/borderReview/densitySelected/'+n,'BOOLEAN',n===0);stateById.set(old.id,flag);flags[n]=flag;}
const show=byName.get('interface/borderReview/showFill'),mode=Object.keys(show.valuesByMode)[0],oldValue=show.valuesByMode[mode];
async function stable(root,theme){let count=0;for(const value of values){const freshRoot=await figma.getNodeByIdAsync(root.id);const cell=freshRoot.findOne(n=>n.name==='Densidade · '+value);if(!cell)continue;const sample=cell.children.find(n=>n.type==='INSTANCE');if(!sample)throw Error('Sem amostra em '+cell.name);sample.setProperties({Estado:'Normal'});await sample.setReactionsAsync([]);const color=sample.findOne(n=>n.name==='Amostra · valor do documento');color.fills=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}},'color',byName.get('interface/borderReview/densityPaint/'+value))];
if(!cell.findOne(n=>n.name==='Seleção da densidade')){
 const selection=figma.createFrame();cell.appendChild(selection);selection.name='Seleção da densidade';selection.resize(36,36);selection.x=sample.x;selection.y=sample.y;selection.fills=[];selection.strokes=[paint('ui-accent',theme)];selection.strokeWeight=2;selection.cornerRadius=4;selection.clipsContent=false;selection.setBoundVariable('visible',flags[value]);
 const check=tx(selection,'✓',12,theme);check.name='Selecionada';check.fontSize=10;check.x=24;check.y=-3;check.resize(12,16);check.fills=[paint('ui-text',theme)];
}count++;}return count;}
await figma.setCurrentPageAsync(page);show.setValueForMode(mode,true);const instances=[];for(const[id,theme]of[['390:17571','Claro'],['390:17955','Escuro']])instances.push({id,count:await stable(await figma.getNodeByIdAsync(id),theme)});show.setValueForMode(mode,oldValue);
function patch(actions){return(actions||[]).flatMap(a=>{if(a.type==='CONDITIONAL')return[{...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:patch(b.actions)}))}];const f=a.type==='SET_VARIABLE'&&stateById.get(a.variableId),v=a.variableValue?.value;return f&&typeof v==='string'?[a,set(f,v==='Selecionada')]:[a];});}
const roots=[];for(const id of['59:1169','59:2930','390:17727','390:18111','138:11711','138:12111','138:11730','138:11751','138:12130','138:12151'])roots.push(await figma.getNodeByIdAsync(id));roots.push(...page.children.filter(n=>n.name.startsWith('Overlay · Paleta de tema · ')));
let patched=0;const seen=new Set();for(const root of roots.filter(Boolean))for(const n of[root,...(root.children?root.findAll(n=>n.reactions?.length):[])])if(!seen.has(n.id)&&n.reactions?.length){seen.add(n.id);const before=JSON.stringify(n.reactions),next=n.reactions.map(r=>({...r,actions:patch(r.actions)}));if(before!==JSON.stringify(next)){await n.setReactionsAsync(next);patched++;}}
return{instances,reactionsPatched:patched,selectionIndependentOfColor:true,componentSet:'390:17157',noNewComponentSets:true,appChanged:false};


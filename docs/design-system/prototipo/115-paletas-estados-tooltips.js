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

const C=k=>D('colorReview/'+k),P=(k,type='STRING',value='')=>variable('interface/colorPalette/'+k,type,value);
const roles=[["bg1","Fundo 1","#FFFFFF"],["tx1","Texto 1","#000000"],["bg2","Fundo 2","#E7E6E6"],["tx2","Texto 2","#44546A"],["accent1","Ênfase 1","#4472C4"],["accent2","Ênfase 2","#ED7D31"],["accent3","Ênfase 3","#A5A5A5"],["accent4","Ênfase 4","#FFC000"],["accent5","Ênfase 5","#5B9BD5"],["accent6","Ênfase 6","#70AD47"],["hlink","Hiperlink","#0563C1"],["folHlink","Hiperlink visitado","#954F72"],["dk1","Escuro 1","#000000"],["dk2","Escuro 2","#44546A"],["lt1","Claro 1","#FFFFFF"],["lt2","Claro 2","#E7E6E6"]],rgbs=["#333333","#1D4ED8","#A51B1B","#2E7D32","#FFFF00","#FFFFFF","#ED7D31","#954F72"];
const fieldState=P('fieldState','STRING','Normal'),tipText=P('tooltipText'),tipVisible=P('tooltipVisible','BOOLEAN',false);
const variation={text:P('text/variationState','STRING','Indisponível'),fill:P('fill/variationState','STRING','Indisponível')};
const state={};for(const slot of ['text','fill'])for(const key of [...roles.map(r=>r[0]),...rgbs.map(h=>'rgb'+h.slice(1))])state[slot+'/'+key]=P(slot+'/'+key+'State','STRING','Normal');
function all(...args){return args.reduce((a,b)=>a?{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[a,b]}}:b,null);}
function refresh(){const a=[set(fieldState,'Normal'),when(eq(D('linked'),true),[set(fieldState,'Indisponível')])];
for(const slot of ['text','fill']){a.push(set(variation[slot],'Indisponível'),when(all(eq(D('linked'),false),{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[eq(C(slot+'Theme'),'')]}}),[set(variation[slot],'Normal')]));
for(const[key,title,h]of roles)a.push(set(state[slot+'/'+key],'Normal'),when(eq(C(slot+'Theme'),key),[set(state[slot+'/'+key],'Selecionada')]));
for(const h of rgbs)a.push(set(state[slot+'/rgb'+h.slice(1)],'Normal'),when(all(eq(C(slot+'Theme'),''),eq(slot==='text'?D('color'):C('fill'),h)),[set(state[slot+'/rgb'+h.slice(1)],'Selecionada')]));
}return a;}
async function fixed(id){const n=await figma.getNodeByIdAsync(id);if(n.type!=='FRAME'||n.width!==1040||n.height!==704)throw Error('Fora da janela fixa: '+id);return n;}
const tips=await figma.getNodeByIdAsync('30:1032'),paletteRecords=[
['351:15017','351:15020','Claro','text'],['351:15296','351:15299','Claro','fill'],['351:15665','351:15668','Escuro','text'],['351:16013','351:16016','Escuro','fill']];
for(const n of tips.children)for(const t of n.findAllWithCriteria({types:['TEXT']}))for(const s of t.getStyledTextSegments(['fontName']))await figma.loadFontAsync(s.fontName);
for(const[rootId,panelId,theme,slot]of paletteRecords){
 const root=await fixed(rootId),panel=await figma.getNodeByIdAsync(panelId);
 const tip=variant(tips,{Tema:theme,Origem:'Próprio'}).createInstance();root.appendChild(tip);tip.name='Tooltip · nome da amostra';tip.x=panel.x;tip.y=panel.y-56;tip.resize(340,48);tip.setBoundVariable('visible',tipVisible);mark(tip);const tt=tip.findAllWithCriteria({types:['TEXT']});if(tt.length!==1)throw Error('Rever estrutura do tooltip');tt[0].textAutoResize='HEIGHT';tt[0].resize(316,32);tt[0].setBoundVariable('characters',tipText);mutated.push(tt[0].id);
 let samples=0;
 for(const n of panel.findAllWithCriteria({types:['INSTANCE']}).filter(n=>n.name.startsWith('Tema · ')||n.name.startsWith('RGB · ')||['Variação','Ação · Automática','Ação · Nenhum','Ação · Usar HEX'].includes(n.name))){
 const role=n.name.startsWith('Tema · ')?roles.find(r=>n.name==='Tema · '+r[0]+' · '+r[1]):null;
 const rgb=n.name.startsWith('RGB · ')?n.name.slice(6):null;
 if(role||rgb){const key=role?role[0]:'rgb'+rgb.slice(1);n.setProperties({Estado:{type:'VARIABLE_ALIAS',id:state[slot+'/'+key].id}});
 const reactions=n.reactions.map(r=>r.trigger.type==='ON_CLICK'?{trigger:r.trigger,actions:flattenActions([...r.actions,set(tipVisible,false),...refresh()])}:r);
 reactions.push({trigger:{type:'MOUSE_ENTER',delay:0},actions:[set(tipText,(role?role[1]:rgb)+'\n'+(role?'Cor do tema':'Cor fixa')),set(tipVisible,true)]},{trigger:{type:'MOUSE_LEAVE',delay:0},actions:[set(tipVisible,false)]});
 await n.setReactionsAsync(reactions);mutated.push(n.id);samples++;
 }else if(n.name==='Variação'){n.setProperties({Estado:{type:'VARIABLE_ALIAS',id:variation[slot].id}});const guard=eq(variation[slot],'Normal');await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:flattenActions([when(guard,r.actions)])})));mutated.push(n.id);
 }else if(n.name==='Ação · Automática'||n.name==='Ação · Nenhum'||n.name==='Ação · Usar HEX'){await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:flattenActions([...r.actions,set(tipVisible,false),...refresh()])})));mutated.push(n.id);}
 }
 records.push({overlay:rootId,samples,tooltip:tip.id});
}
const fields=[
['47:3',['122:6143','122:6222','351:15010']],['59:1795',['123:6221','123:6299','351:15658']]];
for(const[rootId,ids]of fields){await fixed(rootId);for(const id of ids){const n=await figma.getNodeByIdAsync(id);n.setProperties({Estado:{type:'VARIABLE_ALIAS',id:fieldState.id}});await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:flattenActions([when(eq(D('linked'),false),[set(tipVisible,false),...refresh(),...r.actions])])})));mutated.push(id);}}
for(const id of ['47:3','59:1795']){const root=await fixed(id);for(const n of root.findAllWithCriteria({types:['INSTANCE']}).filter(n=>n.name.startsWith('Origem e herança · '))){await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:flattenActions([...refresh(),...r.actions])})));mutated.push(n.id);}}
const paletteActions=figma.currentPage.children.filter(n=>n.type==='FRAME'&&n.width===1040&&n.height===704&&/^(Overlay · Variação de tema|Overlay · Origem da cor|Overlay · Origem do realce)/.test(n.name));
for(const root of paletteActions)for(const n of root.findAllWithCriteria({types:['INSTANCE']}).filter(n=>n.reactions.length)){
 const isReset=n.name==='Usar valor herdado';if(isReset)n.setProperties({Estado:{type:'VARIABLE_ALIAS',id:fieldState.id}});
 await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:flattenActions([...r.actions,...refresh()])})));mutated.push(n.id);
}
const fixedStages=['138:11711','138:12111','138:11730','138:11751','138:12130','138:12151','138:12307','138:12334','138:12361','138:12388','138:12415','138:12454','138:12493','138:12520','138:12547','138:12574','138:12601','138:12640','138:14123','138:14150','138:14177','138:14204','138:14231','138:14270','138:14309','138:14336','138:14363','138:14390','138:14417','138:14456'];
let stages=0;
for(const id of fixedStages){const n=await figma.getNodeByIdAsync(id);if(n.width!==1040||n.height!==704)continue;await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:flattenActions([...r.actions,set(tipVisible,false),...refresh()])})));mutated.push(id);stages++;}
function setsLinked(a){for(const x of a||[]){if(x.type==='SET_VARIABLE'&&x.variableId===D('linked').id)return true;if(x.type==='CONDITIONAL'&&x.conditionalBlocks.some(b=>setsLinked(b.actions)))return true;}return false;}
let linkedSites=0;
for(const id of ['59:425','59:2201']){const root=await fixed(id);for(const n of [root,...root.findAllWithCriteria({types:['FRAME','INSTANCE']})]){if(!n.reactions?.some(r=>setsLinked(r.actions)))continue;await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:flattenActions([...r.actions,...refresh()])})));mutated.push(n.id);linkedSites++;}}
return{createdNodeIds:[...new Set(created)],mutatedNodeIds:[...new Set(mutated)],records,stages,linkedSites,stateBinding:'Variantes ligadas a variáveis nativas do Figma; sem camadas duplicadas',scope:'Somente1040×704'};

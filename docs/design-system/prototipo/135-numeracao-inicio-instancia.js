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

const checkboxSet=await figma.getNodeByIdAsync('229:1179'),componentPage=await figma.getNodeByIdAsync('3:111');
const overrideKeys=[];
for(let i=1;i<=9;i++)for(const scope of['rascunho/','aplicado/']){const key='numbering/level'+i+'/startOverride';variable(scope+key,'STRING','-1');if(scope==='rascunho/')overrideKeys.push(key);}
const edit=U('instanceStart/value','STRING','-1'),display=U('instanceStart/display','STRING','1'),marked=U('instanceStart/marked','STRING','Não'),fieldState=U('instanceStart/fieldState','STRING','Indisponível'),alpha=U('instanceStart/checkboxOpacity','FLOAT',100),origin=U('instanceStart/origin','STRING','Padrão do nível');
const normalNumber=byName.get('interface/numbering/edit/number'),baseStart=byName.get('interface/numbering/edit/start');
function refresh(){return[copy(display,edit),set(marked,'Sim'),set(fieldState,'Normal'),set(origin,'Definido nesta lista'),{type:'SET_VARIABLE',variableId:alpha.id,variableValue:{type:'FLOAT',resolvedType:'FLOAT',value:100}},when(eq(edit,'-1'),[copy(display,baseStart),set(marked,'Não'),set(fieldState,'Indisponível'),set(origin,'Padrão do nível')]),when(eq(normalNumber,false),[set(display,'—'),set(fieldState,'Indisponível'),{type:'SET_VARIABLE',variableId:alpha.id,variableValue:{type:'FLOAT',resolvedType:'FLOAT',value:45}}])];}
function storeOverride(value){const actions=[typeof value==='string'?set(edit,value):copy(edit,value)];for(let i=1;i<=9;i++)actions.push(when(eq(inspect,String(i)),[typeof value==='string'?set(D('numbering/level'+i+'/startOverride'),value):copy(D('numbering/level'+i+'/startOverride'),value)]));return[...actions,...refresh(),...changed()];}
function stripUnit(field){const ts=field.findAllWithCriteria({types:['TEXT']}),unit=ts.find(n=>n.characters==='pt');if(unit)unit.visible=false;const value=ts.find(n=>n!==unit);value.name='Início · valor inteiro';value.characters='1';return value;}
await figma.setCurrentPageAsync(componentPage);
if(componentPage.children.some(n=>n.name==='ONLYOFFICE / Início específico da lista'))throw Error('Componente já existe; não repetir criação.');
const masters=[];
for(const theme of['Claro','Escuro'])for(const own of['Não','Sim'])for(const state of['Normal','Indisponível']){
 const c=figma.createComponent();componentPage.appendChild(c);c.name='Tema='+theme+', Próprio='+own+', Estado='+state;c.resize(316,32);c.fills=[];
 const checkbox=variant(checkboxSet,{Tema:theme,Marcado:own,Estado:'Normal'}).createInstance();c.appendChild(checkbox);checkbox.name='Início próprio nesta lista';label(checkbox,'Início próprio nesta lista');checkbox.resize(208,32);if(state==='Indisponível')checkbox.opacity=.45;
 const field=variant(numSet,{Tema:theme,Estado:state==='Indisponível'||own==='Não'?'Indisponível':'Normal'}).createInstance();c.appendChild(field);field.name='Início desta lista';field.x=220;field.resize(96,32);stripUnit(field);c.description='Início específico da instância CNum por nível. Desligar retira somente StartOverride (sentinel -1), preservando o restante do override. Valor0 é próprio válido quando o formato permite. Indisponível para marcador ou sem lista. Origem no tooltip; o início do nível continua no campo principal. A implementação deve validar formato e faixa, usar histórico e preservar CNumberingLvl.';
 masters.push(c);
}
const component=figma.combineAsVariants(masters,componentPage);component.name='ONLYOFFICE / Início específico da lista';component.x=4200;component.y=Math.max(...componentPage.children.filter(n=>n.id!==component.id).map(n=>n.y+n.height))+80;component.layoutMode='NONE';component.children.forEach((n,i)=>{n.x=16+(i%2)*340;n.y=16+Math.floor(i/2)*56;});component.resize(696,256);component.description='Checkbox de ação única e inteiro sem unidade. Tema×Próprio×Disponibilidade. Reutiliza Checkbox229:1179 e Campo numérico5:137. Não confunde Start, StartOverride e Restart.';
await figma.setCurrentPageAsync(page);const screens=[];
for(const[rootId,theme]of[['59:1406','Claro'],['59:3157','Escuro']]){
 const root=await figma.getNodeByIdAsync(rootId);if(root.width!==1040||root.height!==704)throw Error('Fora do escopo fixo.');
 const seq=root.findOne(n=>n.name==='Grupo · Sequência'),title=root.findOne(n=>n.type==='TEXT'&&n.name==='Iniciar em');title.characters='Início do nível';
 const legal=seq.children.filter(n=>n.name.startsWith('Níveis anteriores em decimal'));const controls=row(seq,'Sequência · nível e lista atual',648,16);controls.counterAxisAlignItems='CENTER';
 const legalSlot=figma.createFrame();controls.appendChild(legalSlot);legalSlot.name='Numeração jurídica';legalSlot.resize(316,32);legalSlot.fills=[];for(const n of legal){legalSlot.appendChild(n);n.layoutPositioning='AUTO';n.x=0;n.y=0;n.resize(316,32);}
 const control=variant(component,{Tema:theme,Próprio:'Não',Estado:'Normal'}).createInstance();controls.appendChild(control);control.name='Início específico desta lista';
 const box=control.findOne(n=>n.name==='Início próprio nesta lista');box.setProperties({Marcado:{type:'VARIABLE_ALIAS',id:marked.id}});box.setBoundVariable('opacity',alpha);await click(box,[when(eq(normalNumber,true),[when(eq(edit,'-1'),storeOverride(baseStart),storeOverride('-1'))])]);
 const field=control.findOne(n=>n.name==='Início desta lista');field.setProperties({Estado:{type:'VARIABLE_ALIAS',id:fieldState.id}});field.findOne(n=>n.name==='Início · valor inteiro').setBoundVariable('characters',display);
 const menu=await popup(root,theme,false,'Início desta lista',['0','1','2','3','5','10','32767'].map(value=>({label:value,actions:storeOverride(value)})),360,280,224);menu.x=161000+(theme==='Escuro'?1200:0);menu.y=0;await click(field,[when(eq(normalNumber,true),[when(eq(edit,'-1'),[],[nav(menu.id)])])]);
 const access=root.findOne(n=>n.name==='Mais opções da sequência');await access.setReactionsAsync(access.reactions.map(r=>({...r,actions:flattenActions([...(r.actions||[]),...refresh(),when(eq(byName.get('interface/numbering/audit/sequenceOpen'),true),[{type:'NODE',destinationId:seq.id,navigation:'SCROLL_TO',transition:{type:'SCROLL_ANIMATE',easing:{type:'EASE_OUT'},duration:.2}}])])})));
 const advanced=root.findOne(n=>n.name==='Grupo · Fonte avançada do marcador');const removedNotes=[];for(const name of['Efeitos preservados · abrir','Efeitos preservados · conteúdo','Limite do motor · recursos do marcador'])for(const n of advanced.findAll(n=>n.name===name)){removedNotes.push({id:n.id,name:n.name});n.remove();}
 const native=advanced.findOne(n=>n.name==='Ligaturas nativas · preservadas');if(native){const wrap=native.parent;removedNotes.push({id:wrap.id,name:wrap.name});wrap.remove();}
 const bidi=advanced.findOne(n=>n.name==='Idioma complexo · preservado');if(bidi){const wrap=bidi.parent;removedNotes.push({id:wrap.id,name:wrap.name});wrap.remove();}
 const resources=advanced.findOne(n=>n.name==='Fonte avançada · Recursos');resources.name='Fonte avançada · Recursos';const face=resources.findOne(n=>n.name==='Face e catálogo do marcador');if(face)face.name='Face e recursos disponíveis · consulta';
 cardSize(seq);cardSize(advanced);
 screens.push({root:rootId,sequence:seq.id,control:control.id,checkbox:box.id,field:field.id,menu:menu.id,removedNotes});
}
const namesById=new Map([...byName].map(([name,v])=>[v.id,name]));
function patch(actions){const out=[];for(let a of actions||[]){if(a.type==='CONDITIONAL')a={...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:patch(b.actions)}))};out.push(a);if(a.type!=='SET_VARIABLE')continue;const from=a.variableValue?.value?.id,source=namesById.get(from)||'';
 if(a.variableId===baseStart.id){const match=source.match(/^rascunho\/numbering\/level([1-9])\/start$/);if(match)out.push(copy(edit,D('numbering/level'+match[1]+'/startOverride')));out.push(...refresh());}
 if(a.variableId===normalNumber.id)out.push(...refresh());
 if(a.variableId===A('listLevel').id&&from===D('listLevel').id)for(const key of overrideKeys)out.push(copy(A(key),D(key)));
 if(a.variableId===D('listLevel').id&&from===A('listLevel').id)for(const key of overrideKeys)out.push(copy(D(key),A(key)));
 }return out;}
const roots=[];for(const id of['59:1406','59:3157','138:11711','138:12111','138:11730','138:11751','138:12130','138:12151'])roots.push(await figma.getNodeByIdAsync(id));
let patched=0;const seen=new Set();for(const root of roots)for(const n of[root,...(root.children?root.findAll(n=>n.reactions?.length):[])])if(n.reactions?.length&&!seen.has(n.id)){seen.add(n.id);const before=JSON.stringify(n.reactions),next=n.reactions.map(r=>({...r,actions:flattenActions(patch(r.actions))}));if(before!==JSON.stringify(next)){await n.setReactionsAsync(next);patched++;}}
return{componentSet:component.id,variants:8,screens,states:'StartOverride=-1 ausente;0 próprio. Estado independente do valor efetivo.',transactionFields:9,reactionsPatched:patched,scope:'Somente1040×704',appChanged:false};


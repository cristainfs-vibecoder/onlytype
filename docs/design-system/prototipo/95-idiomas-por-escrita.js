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

const L=(k,type='STRING',value='')=>variable('interface/languageReview/'+k,type,value);
const specs=[{key:'eastAsia',title:'Leste asiático',native:'Lang.EastAsia',fallback:'Chinês (simplificado, China)'},{key:'bidi',title:'Bidirecional',native:'Lang.Bidi',fallback:'Árabe (Arábia Saudita)'}];
const defaults={};for(const s of specs){defaults[s.key]=s.fallback;defaults[s.key+'Own']=false;}
for(const scope of ['rascunho/','aplicado/'])for(const[k,v]of Object.entries(defaults)){const q=variable(scope+'languageReview/'+k,typeof v==='boolean'?'BOOLEAN':'STRING',v);q.scopes=typeof v==='boolean'?['ALL_SCOPES']:['TEXT_CONTENT'];}
const K=k=>D('languageReview/'+k);
const origins={latin:L('latinOrigin','STRING','Definido neste estilo'),eastAsia:L('eastAsiaOrigin','STRING','Padrão do documento'),bidi:L('bidiOrigin','STRING','Padrão do documento')};
function refreshLanguages(){const out=[copy(origins.latin,D('languageOrigin')),when(eq(D('languageOwn'),true),[set(origins.latin,'Definido neste estilo')])];for(const s of specs)out.push(when(eq(K(s.key+'Own'),true),[set(origins[s.key],'Definido neste estilo')],[set(origins[s.key],'Padrão do documento')]));return out;}
const enabled=byName.get('interface/languageEnabled'),disabled=byName.get('interface/languageDisabled');
const languages=['Português (Brasil)','Português (Portugal)','English (United States)','English (United Kingdom)','Español','Français','Deutsch','Chinês (simplificado, China)','Chinês (tradicional, Taiwan)','Japonês','Coreano','Árabe (Arábia Saudita)','Hebraico'];
const roots=[['59:1610','Claro',false,'59:1784','128:6411','59:1789','59:1791','59:1782','59:1783'],['59:3353','Escuro',false,'59:3527','129:6458','59:3532','59:3534','59:3525','59:3526'],['135:26044','Claro',true,'135:26060','135:26073','135:26061','135:26062','135:26058','135:26059'],['135:28120','Escuro',true,'135:28136','135:28149','135:28137','135:28138','135:28134','135:28135']];
for(const[id]of roots){const root=await figma.getNodeByIdAsync(id);if(root.findOne(n=>n.name==='Idioma · grupos revisados'))throw Error('Idioma já revisado: '+id);}
function fixedrow(parent,name,w){const r=row(parent,name,w,12);r.primaryAxisSizingMode='FIXED';r.counterAxisSizingMode='AUTO';return r;}
function fixedslot(parent,name,w){const s=figma.createFrame();parent.appendChild(s);s.name=name;s.fills=[];s.layoutMode='HORIZONTAL';s.resize(w,32);s.primaryAxisSizingMode='FIXED';s.counterAxisSizingMode='FIXED';s.clipsContent=false;created.push(s.id);return s;}
let menuSerial=0;
async function langPopup(root,theme,compact,name,options,y){const m=await popup(root,theme,compact,name,options,compact?164:292,y,compact?288:336);m.name='Overlay · Idioma revisado · '+name+' · '+(compact?'Compacto · ':'')+theme;m.x=120000+(compact?1200:0)+(theme==='Escuro'?2400:0);m.y=24000+(menuSerial++)*800;return m;}
async function mountRow(parent,title,key,field,readOnly,more,theme,compact,root,rowIndex){
 const w=parent.width-24,sw=compact?228:304,lw=w-sw-56,r=fixedrow(parent,'Idioma · '+title,w);
 const t=tx(r,title,lw,theme);t.resize(lw,20);
 const holder=fixedslot(r,'Seleção · '+title,sw);
 for(const n of[field,readOnly]){holder.appendChild(n);n.layoutPositioning='ABSOLUTE';n.x=0;n.y=0;n.resize(sw,32);mutated.push(n.id);}
 field.setBoundVariable('visible',enabled);readOnly.setBoundVariable('visible',disabled);
 r.appendChild(more);more.layoutPositioning='AUTO';more.resize(32,32);label(more,'⋯');more.name='Origem e herança · '+title;mutated.push(more.id);
 const isLatin=key==='latin',val=isLatin?D('language'):K(key),own=isLatin?D('languageOwn'):K(key+'Own');
 const change=value=>[set(val,value),set(own,true),...(isLatin?[set(D('languageOrigin'),'Definido neste estilo')]:[]),...refreshLanguages(),...changed()];
 const y=196+rowIndex*44;
 const choices=await langPopup(root,theme,compact,title,languages.map(value=>({label:value,actions:change(value)})),y);
 await click(field,[nav(choices.id)]);
 const reset=isLatin?[set(own,false),copy(val,D('meta/languageInherited')),copy(D('languageOrigin'),D('meta/languageInheritedOrigin'))]:[set(own,false),set(val,specs.find(s=>s.key===key).fallback)];
 const origin=await langPopup(root,theme,compact,'Origem · '+title,[{label:'Origem do idioma',actions:[]},{label:'Usar idioma herdado',actions:[when(eq(D('linked'),false),[...reset,...refreshLanguages(),...changed()],[set(status,'Idioma preservado no estilo vinculado')])]}],y);
 const box=origin.children.find(n=>n.name.startsWith('Menu ·')),first=box.children[0];first.setProperties({Estado:'Indisponível'});first.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',origins[key]);await first.setReactionsAsync([]);mutated.push(first.id);
 const resetItem=box.children[1];resetItem.setBoundVariable('visible',enabled);
 const readonly=resetItem.clone();box.appendChild(readonly);readonly.name='Herança indisponível · '+title;readonly.setProperties({Estado:'Indisponível'});label(readonly,'Preservado no estilo vinculado');readonly.setBoundVariable('visible',disabled);await readonly.setReactionsAsync([]);mark(readonly);
 box.resize(box.width,80);
 await click(more,[...refreshLanguages(),nav(origin.id)]);
 records.push({root:root.id,title,key,native:isLatin?'Lang.Val':specs.find(s=>s.key===key).native,row:r.id,field:field.id,readOnly:readOnly.id,more:more.id,choiceMenu:choices.id,originMenu:origin.id});
}
for(const[id,theme,compact,fieldId,readonlyId,moreId,resetId,titleId,latinLabelId]of roots){
 const root=await figma.getNodeByIdAsync(id),existing=compact?root.children.find(n=>n.name.startsWith('Rolagem compacta')):null;
 const view=existing||figma.createFrame();if(!existing){root.appendChild(view);created.push(view.id);view.name='Rolagem · Idioma';view.x=0;view.y=144;view.resize(640,496);}view.fills=[];view.clipsContent=true;view.overflowDirection='VERTICAL';
 const w=compact?440:616,body=stack(view,'Idioma · grupos revisados',w);body.x=24;body.y=16;
 const group=card(body,'Idiomas do texto',w,theme);
 await mountRow(group,'Latino','latin',await figma.getNodeByIdAsync(fieldId),await figma.getNodeByIdAsync(readonlyId),await figma.getNodeByIdAsync(moreId),theme,compact,root,0);
 for(let i=0;i<specs.length;i++){const s=specs[i],n=variant(selectSet,{Tema:theme,Estado:'Normal'}).createInstance();n.name='Idioma · '+s.title;group.appendChild(n);n.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',K(s.key));const readOnly=n.clone();readOnly.name=s.title+' · vinculado preservado';readOnly.setProperties({Estado:'Indisponível'});await readOnly.setReactionsAsync([]);const more=variant(buttonSet,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();more.name='Origem e herança · '+s.title;group.appendChild(more);await mountRow(group,s.title,s.key,n,readOnly,more,theme,compact,root,i+1);mark(n);mark(readOnly);mark(more);}
 for(const oldId of[resetId,titleId,latinLabelId]){const n=await figma.getNodeByIdAsync(oldId);n.remove();removed.push(oldId);}
 if(existing){const ext=existing.children.find(n=>n.name==='Extensão de rolagem');if(ext){removed.push(ext.id);ext.remove();}}
 cardSize(group);mutated.push(root.id,view.id);
}
const confirmationNodes=['138:11711','138:12111','138:13665','138:13959','138:11730','138:11751','138:12130','138:12151','138:13684','138:13705','138:13978','138:13999'];let commits=0,discards=0;
function patchConfirmation(actions){const out=[];for(let a of actions||[]){if(a.type==='CONDITIONAL')a={...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:patchConfirmation(b.actions)}))};out.push(a);if(a.type!=='SET_VARIABLE')continue;const source=a.variableValue?.value?.id;if(a.variableId===A('listLevel').id&&source===D('listLevel').id){for(const key of Object.keys(defaults))out.push(copy(A('languageReview/'+key),K(key)));commits++;}if(a.variableId===D('listLevel').id&&source===A('listLevel').id){for(const key of Object.keys(defaults))out.push(copy(K(key),A('languageReview/'+key)));out.push(...refreshLanguages());discards++;}}return out;}
for(const id of confirmationNodes){const n=await figma.getNodeByIdAsync(id);await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:patchConfirmation(r.actions)})));mutated.push(id);}
const initialize=()=>Object.entries(defaults).map(([k,v])=>set(K(k),v));
let newSites=0;
function patchNew(actions){const out=[];for(let a of actions||[]){if(a.type==='CONDITIONAL')a={...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:patchNew(b.actions)}))};out.push(a);if(a.type==='SET_VARIABLE'&&a.variableId===D('meta/mode').id&&a.variableValue?.value==='new'){out.push(...initialize());newSites++;}}return out;}
for(const id of ['59:733','59:2507','135:24601','135:26677']){const n=await figma.getNodeByIdAsync(id);await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:patchNew(r.actions)})));mutated.push(id);}
return{createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:[...new Set(mutated)].filter(id=>!id.startsWith('I')),removedNodeIds:removed,records,defaults,confirmation:{commits,discards,newSites},nativeEvidence:['CLang.Copy/Merge/Set_FromObject','CStyle.Set_TextPr','ApiStyle.SetTextPr','ParagraphCollector.CheckLang','TextHyphenator.updateLang'],implementationChanged:false};

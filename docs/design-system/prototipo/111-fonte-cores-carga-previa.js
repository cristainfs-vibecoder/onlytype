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

async function requireFixedRoot(id){const n=await figma.getNodeByIdAsync(id);if(n.type!=='FRAME'||n.width!==1040||n.height!==704)throw Error('Fora do escopo fixo1040×704: '+id);return n;}
const fixedTargets=['47:3','59:425','59:242','59:755','59:951','59:1169','59:1406','59:1610','59:1795','59:2201','59:2018','59:2529','59:2723','59:2930','59:3157','59:3353'];
for(const id of fixedTargets)await requireFixedRoot(id);

const paletteSet=await figma.getNodeByIdAsync('349:1629'),colorSet=await figma.getNodeByIdAsync('7:94');
const rgb=h=>{const n=parseInt(h.replace('#',''),16);return{r:(n>>16)/255,g:((n>>8)&255)/255,b:(n&255)/255,a:1};};
const defs={textTheme:'',textTint:'0',textPaint:rgb('#333333'),fill:'Nenhum',fillTheme:'',fillTint:'0',fillPaint:{r:1,g:1,b:1,a:0},fillOrigin:'Padrão do documento'};
function cv(k){return D('colorReview/'+k);}
for(const prefix of ['rascunho/','aplicado/'])for(const[k,value]of Object.entries(defs)){const v=variable(prefix+'colorReview/'+k,typeof value==='object'?'COLOR':'STRING',value);if(typeof value==='object')v.scopes=['SHAPE_FILL','TEXT_FILL'];}
const hexValue=variable('interface/colorReview/customHex','STRING','#486F9E');
const roles=[["bg1","Fundo 1","#FFFFFF"],["tx1","Texto 1","#000000"],["bg2","Fundo 2","#E7E6E6"],["tx2","Texto 2","#44546A"],["accent1","Ênfase 1","#4472C4"],["accent2","Ênfase 2","#ED7D31"],["accent3","Ênfase 3","#A5A5A5"],["accent4","Ênfase 4","#FFC000"],["accent5","Ênfase 5","#5B9BD5"],["accent6","Ênfase 6","#70AD47"],["hlink","Hiperlink","#0563C1"],["folHlink","Hiperlink visitado","#954F72"],["dk1","Escuro 1","#000000"],["dk2","Escuro 2","#44546A"],["lt1","Claro 1","#FFFFFF"],["lt2","Claro 2","#E7E6E6"]];
const fixed=["#333333","#1D4ED8","#A51B1B","#2E7D32","#FFFF00","#FFFFFF","#ED7D31","#954F72"];
function colorAction(v,value){return{type:'SET_VARIABLE',variableId:v.id,variableValue:{type:'COLOR',resolvedType:'COLOR',value}};}
function put(v,value){return typeof value==='object'?colorAction(v,value):set(v,value);}
function defaults(scope='rascunho/'){return Object.entries(defs).map(([k,v])=>put(byName.get(scope+'colorReview/'+k),v));}
function tint(hex,p){const c=rgb(hex),max=Math.max(c.r,c.g,c.b),min=Math.min(c.r,c.g,c.b);let h=0,s=0,l=(max+min)/2;const d=max-min;if(d){s=d/(1-Math.abs(2*l-1));if(max===c.r)h=((c.g-c.b)/d)%6;else if(max===c.g)h=(c.b-c.r)/d+2;else h=(c.r-c.g)/d+4;h*=60;if(h<0)h+=360;}l=p<0?l*(1+p):l*(1-p)+p;const chroma=(1-Math.abs(2*l-1))*s,x=chroma*(1-Math.abs((h/60)%2-1)),m=l-chroma/2;const a=h<60?[chroma,x,0]:h<120?[x,chroma,0]:h<180?[0,chroma,x]:h<240?[0,x,chroma]:h<300?[x,0,chroma]:[chroma,0,x];return{r:a[0]+m,g:a[1]+m,b:a[2]+m,a:1};}
function chosen(context,title,theme,tone,paintValue,own=true){const isText=context==='Texto',k=isText?'text':'fill';return[when(eq(D('linked'),false),[set(isText?D('color'):cv('fill'),title),set(cv(k+'Theme'),theme),set(cv(k+'Tint'),String(tone)),colorAction(cv(k+'Paint'),paintValue),set(isText?D('origin/color'):cv('fillOrigin'),own?'Definido neste estilo':isText?'Herdado de Normal':'Padrão do documento'),...changed()],[set(status,'A fonte do estilo vinculado é preservada')])];}

const legacyPaint=await figma.variables.getVariableByIdAsync('VariableID:122:6132');
let catalogs=0;
const catalogStages=['138:12307','138:12334','138:12361','138:12388','138:12415','138:12454','138:12493','138:12520','138:12547','138:12574','138:12601','138:12640','138:14123','138:14150','138:14177','138:14204','138:14231','138:14270','138:14309','138:14336','138:14363','138:14390','138:14417','138:14456'];
for(const id of catalogStages){const n=await figma.getNodeByIdAsync(id);if(n.width!==1040||n.height!==704)continue;await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:flattenActions([...(r.actions||[]),...defaults(),...defaults('aplicado/'),copy(cv('textPaint'),legacyPaint),copy(A('colorReview/textPaint'),legacyPaint)])})));mutated.push(id);catalogs++;}
for(const[id,parentId]of [['59:733','59:425'],['59:2507','59:2201']]){const expected=await requireFixedRoot(parentId);const n=await figma.getNodeByIdAsync(id);let a=n;while(a&&a!==expected&&a.type!=='PAGE')a=a.parent;if(a!==expected)throw Error('Controle fora do frame fixo: '+id);await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:flattenActions([...(r.actions||[]),...defaults()])})));mutated.push(id);}
for(const[rootId,bodyId,theme,oldId]of[['47:3','327:15126','Claro','47:42'],['59:1795','327:16634','Escuro','59:1834']]){
 const root=await requireFixedRoot(rootId),body=await figma.getNodeByIdAsync(bodyId),old=await figma.getNodeByIdAsync(oldId);old.setBoundVariable('visible',null);old.visible=false;mutated.push(old.id);
 const n=variant(buttonSet,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();body.appendChild(n);n.name='Origem e herança · Realce';label(n,'⋯');n.resize(32,32);n.x=384;n.y=336;mark(n);
 const reset=[when(eq(D('linked'),false),[set(D('highlight'),'Nenhum'),set(D('origin/highlight'),'Herdado de Normal'),...changed()],[set(status,'A fonte do estilo vinculado é preservada')])];
 const menu=await popup(root,theme,false,'Origem · Realce',[{label:'Origem',actions:[]},{label:'Usar valor herdado',actions:reset}],304,320,312);menu.name='Overlay · Origem do realce · '+theme;const info=menu.children.find(n=>n.name.startsWith('Menu ·')).children[0];info.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',D('origin/highlight'));await info.setReactionsAsync([]);mutated.push(info.id);await click(n,[nav(menu.id)]);
}
const rootIds=['47:3','59:425','59:242','59:755','59:951','59:1169','59:1406','59:1610','59:1795','59:2201','59:2018','59:2529','59:2723','59:2930','59:3157','59:3353'];
let previewTexts=0,shadeSamples=0;
for(const id of rootIds){const root=await requireFixedRoot(id),p=root.children.find(n=>n.name==='Prévia · folha');if(!p)continue;const texts=p.children.filter(n=>n.type==='TEXT');for(const t of texts){for(const s of t.getStyledTextSegments(['fontName']))await figma.loadFontAsync(s.fontName);t.fills=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:.2,g:.2,b:.2}},'color',cv('textPaint'))];mutated.push(t.id);previewTexts++;}
const aa=texts.find(t=>t.characters==='Aa');if(aa){const bg=figma.createRectangle();p.insertChild(p.children.indexOf(aa),bg);bg.name='Fundo de caractere · amostra Aa';bg.x=aa.x;bg.y=aa.y;bg.resize(96,80);bg.fills=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:1,g:1,b:1}},'color',cv('fillPaint'))];created.push(bg.id);shadeSamples++;}
}
return{createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:[...new Set(mutated)].filter(id=>!id.startsWith('I')),catalogsFixed:catalogs,previewTexts,shadeSamples,scope:'Somente1040×704',linked:'Ações protegidas; variante visual de indisponibilidade ainda pendente',implementationChanged:false};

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
let overlaySerial=0;
async function paletteOverlay(root,theme,context){
 const overlay=figma.createFrame();page.appendChild(overlay);overlay.name='Overlay · Paleta completa · '+context+' · '+theme;overlay.x=130000+(theme==='Escuro'?1400:0);overlay.y=overlaySerial++*900;overlay.resize(1040,704);overlay.fills=[];created.push(overlay.id);
 const bg=figma.createRectangle();overlay.appendChild(bg);bg.name='Fechar ao clicar fora';bg.resize(1040,704);bg.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:.001}];created.push(bg.id);await click(bg,[close]);
 const panel=variant(paletteSet,{Tema:theme,Contexto:context}).createInstance();overlay.appendChild(panel);panel.name='Paleta · '+context;panel.x=context==='Texto'?24:284;panel.y=264;mark(panel);
 const val=isText=>isText?D('color'):cv('fill'),contextKey=context==='Texto'?'text':'fill';
 for(const n of panel.findAllWithCriteria({types:['INSTANCE']})){
 if(n.name.startsWith('Tema · ')){const role=roles.find(r=>n.name.startsWith('Tema · '+r[0]+' · '));if(role)await click(n,[...chosen(context,role[1],role[0],0,rgb(role[2])),close]);}
 if(n.name.startsWith('RGB · ')){const h=n.name.slice(6);await click(n,[...chosen(context,h,'',0,rgb(h)),close]);}
 if(n.name==='Ação · Automática'||n.name==='Ação · Nenhum')await click(n,[...chosen(context,context==='Texto'?'Automática':'Nenhum','',0,context==='Texto'?rgb('#333333'):{r:1,g:1,b:1,a:0}),close]);
 }
 const variation=panel.findOne(n=>n.type==='INSTANCE'&&n.name==='Variação'),vtext=variation.findAllWithCriteria({types:['TEXT']})[0];vtext.setBoundVariable('characters',cv(contextKey+'Tint'));mutated.push(vtext.id);
 const menu=await popup(root,theme,false,'Variação · '+context,[-100,-50,-25,0,25,50,100].map(v=>({label:(v>0?'+':'')+v+' %',actions:roles.map(role=>when(eq(cv(contextKey+'Theme'),role[0]),chosen(context,role[1]+(v?' · '+(v>0?'+':'')+v+' %':''),role[0],v,tint(role[2],v/100))))})),context==='Texto'?24:284,224,224);
 menu.name='Overlay · Variação de tema · '+context+' · '+theme;await click(variation,[nav(menu.id)]);
 const input=panel.findOne(n=>n.name==='HEX · cor personalizada'),it=input.findAllWithCriteria({types:['TEXT']})[0];it.setBoundVariable('characters',hexValue);mutated.push(it.id);
 const hm=await popup(root,theme,false,'HEX · '+context,['#486F9E','#C7D8ED','#B45309'].map(v=>({label:v,actions:[set(hexValue,v)]})),context==='Texto'?24:284,288,224);hm.name='Overlay · HEX demonstrativo · '+context+' · '+theme;await click(input,[nav(hm.id)]);
 const use=panel.findOne(n=>n.name==='Ação · Usar HEX');await click(use,[...['#486F9E','#C7D8ED','#B45309'].map(h=>when(eq(hexValue,h),chosen(context,h,'',0,rgb(h)))),close]);
 await overlay.setReactionsAsync([{trigger:{type:'ON_KEY_DOWN',device:'KEYBOARD',keyCodes:[27]},actions:[close]}]);return overlay;
}
async function sourceMenu(root,body,theme,context,x){
 const n=variant(buttonSet,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();body.appendChild(n);n.x=x;n.y=336;n.name='Origem e herança · '+context;label(n,'⋯');n.resize(32,32);mark(n);
 const reset=context==='Texto'?chosen(context,'Automática','',0,rgb('#333333'),false):chosen(context,'Nenhum','',0,{r:1,g:1,b:1,a:0},false);
 const m=await popup(root,theme,false,'Origem · '+context,[{label:'Origem',actions:[]},{label:'Usar valor herdado',actions:reset}],Math.min(x,304),320,312);m.name='Overlay · Origem da cor · '+context+' · '+theme;const box=m.children.find(n=>n.name.startsWith('Menu ·')),source=box.children[0];source.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',context==='Texto'?D('origin/color'):cv('fillOrigin'));await source.setReactionsAsync([]);mutated.push(source.id);await click(n,[nav(m.id)]);return n;
}
for(const[rootId,bodyId,theme,textId,highlightId,colorLabelId,hiLabelId,oldSourceId,hiSourceId]of[
 ['47:3','327:15126','Claro','122:6143','122:6222','47:33','47:34','47:41','47:42'],
 ['59:1795','327:16634','Escuro','123:6221','123:6299','59:1825','59:1826','59:1833','59:1834']]){
 const root=await figma.getNodeByIdAsync(rootId),body=await figma.getNodeByIdAsync(bodyId),text=await figma.getNodeByIdAsync(textId),hi=await figma.getNodeByIdAsync(highlightId);
 text.resize(152,32);hi.x=224;hi.resize(152,32);mutated.push(text.id,hi.id);const hl=await figma.getNodeByIdAsync(hiLabelId);hl.x=224;mutated.push(hl.id);const hs=await figma.getNodeByIdAsync(hiSourceId);hs.x=384;mutated.push(hs.id);
 const old=await figma.getNodeByIdAsync(oldSourceId);old.setBoundVariable('visible',null);old.visible=false;mutated.push(old.id);
 const fill=variant(colorSet,{Tema:theme,Valor:'Personalizada'}).createInstance();body.appendChild(fill);fill.x=424;fill.y=336;fill.resize(152,32);fill.name='Fundo do caractere · paleta';mark(fill);
 const fl=tx(body,'Fundo do caractere',192,theme);fl.x=424;fl.y=312;
 for(const[n,context,state]of[[text,'Texto','text'],[fill,'Fundo','fill']]){
 const sample=n.findOne(c=>c.type==='RECTANGLE'&&c.name==='Amostra de cor');sample.fills=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}},'color',cv(state+'Paint'))];mutated.push(sample.id);const t=n.findAllWithCriteria({types:['TEXT']})[0];t.setBoundVariable('characters',context==='Texto'?D('color'):cv('fill'));mutated.push(t.id);const m=await paletteOverlay(root,theme,context);await click(n,[nav(m.id)]);
 await sourceMenu(root,body,theme,context,context==='Texto'?184:584);
 records.push({root:root.id,theme,context,field:n.id,overlay:m.id});
 }
}
function patch(a){const out=[];for(let x of a||[]){if(x.type==='CONDITIONAL')x={...x,conditionalBlocks:x.conditionalBlocks.map(b=>({...b,actions:patch(b.actions)}))};out.push(x);if(x.type!=='SET_VARIABLE')continue;const s=x.variableValue?.value?.id;if(x.variableId===A('listLevel').id&&s===D('listLevel').id)for(const k of Object.keys(defs))out.push(copy(A('colorReview/'+k),cv(k)));if(x.variableId===D('listLevel').id&&s===A('listLevel').id)for(const k of Object.keys(defs))out.push(copy(cv(k),A('colorReview/'+k)));}return out;}
for(const id of ['138:11711','138:12111','138:11730','138:11751','138:12130','138:12151']){const n=await figma.getNodeByIdAsync(id);await n.setReactionsAsync(n.reactions.map(r=>({trigger:r.trigger,actions:flattenActions(patch(r.actions))})));mutated.push(id);}
return{createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:[...new Set(mutated)].filter(id=>!id.startsWith('I')),records,properties:Object.keys(defs),fixtures:{themeReferences:16,fixedRGB:8,tints:[-100,-50,-25,0,25,50,100],customHEX:3},scope:'1040×704 somente',implementationChanged:false};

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

const paletteSet=await figma.getNodeByIdAsync('349:1629');
const sides=['Superior','Inferior','Esquerda','Direita','Entre parágrafos'];
const B=(k,type='STRING',val='')=>variable('interface/borderReview/'+k,type,val);
const V=(scope,k)=>byName.get(scope+'/'+k);
const rgb=h=>{const n=parseInt(h.slice(1),16);return{r:(n>>16)/255,g:((n>>8)&255)/255,b:(n&255)/255,a:1};};
const roles=[['bg1','Fundo 1','#FFFFFF'],['tx1','Texto 1','#000000'],['bg2','Fundo 2','#E7E6E6'],['tx2','Texto 2','#44546A'],['accent1','Ênfase 1','#4472C4'],['accent2','Ênfase 2','#ED7D31'],['accent3','Ênfase 3','#A5A5A5'],['accent4','Ênfase 4','#FFC000'],['accent5','Ênfase 5','#5B9BD5'],['accent6','Ênfase 6','#70AD47'],['hlink','Hiperlink','#0563C1'],['folHlink','Hiperlink visitado','#954F72'],['dk1','Escuro 1','#000000'],['dk2','Escuro 2','#44546A'],['lt1','Claro 1','#FFFFFF'],['lt2','Claro 2','#E7E6E6']];
function tint(hex,p){const c=rgb(hex),hi=Math.max(c.r,c.g,c.b),lo=Math.min(c.r,c.g,c.b),delta=hi-lo;let h=0,s=0,l=(hi+lo)/2;if(delta){s=delta/(1-Math.abs(2*l-1));h=hi===c.r?((c.g-c.b)/delta)%6:hi===c.g?(c.b-c.r)/delta+2:(c.r-c.g)/delta+4;h*=60;if(h<0)h+=360;}l=p<0?l*(1+p):l*(1-p)+p;const chroma=(1-Math.abs(2*l-1))*s,x=chroma*(1-Math.abs((h/60)%2-1)),m=l-chroma/2;const z=h<60?[chroma,x,0]:h<120?[x,chroma,0]:h<180?[0,chroma,x]:h<240?[0,x,chroma]:h<300?[x,0,chroma]:[chroma,0,x];return{r:z[0]+m,g:z[1]+m,b:z[2]+m,a:1};}
function typed(v,type,val){return{type:'SET_VARIABLE',variableId:v.id,variableValue:{type,resolvedType:type,value:val}};}
const rgbaSet=(v,val)=>typed(v,'COLOR',val),floatSet=(v,val)=>typed(v,'FLOAT',val);
const newKeys=[...sides.flatMap(s=>['border/'+s+'/theme','border/'+s+'/tint']), 'shadingReview/baseTheme','shadingReview/baseTint','shadingReview/foregroundTheme','shadingReview/foregroundTint'];
for(const scope of ['rascunho/','aplicado/'])for(const k of newKeys)variable(scope+k,'STRING',k.endsWith('Tint')||k.endsWith('/tint')?'0':'');
const ui={};for(const key of ['border','base','foreground']){ui[key]={theme:B('palette/'+key+'/theme'),tone:B('palette/'+key+'/tone','STRING','0'),variation:B('palette/'+key+'/variation','STRING','Indisponível')};}
const hex=B('palette/customHex','STRING','#486F9E');
const densities=[0,5,10,12,15,20,25,30,35,37,40,45,50,55,60,62,65,70,75,80,85,87,90,95,100];
function openRefresh(key){
 const out=[];
 if(key==='border')for(const s of sides)out.push(when(eq(D('borderSide'),s),[copy(ui.border.theme,D('border/'+s+'/theme')),copy(ui.border.tone,D('border/'+s+'/tint'))]));
 else out.push(copy(ui[key].theme,D('shadingReview/'+(key==='base'?'base':'foreground')+'Theme')),copy(ui[key].tone,D('shadingReview/'+(key==='base'?'base':'foreground')+'Tint')));
 out.push(set(ui[key].variation,'Normal'),when(eq(ui[key].theme,''),[set(ui[key].variation,'Indisponível')]));
 return out;
}
function chosen(key,title,role,tone,color){
 const out=[set(ui[key].theme,role),set(ui[key].tone,String(tone)),set(ui[key].variation,role?'Normal':'Indisponível')];
 if(key==='border'){
 out.push(set(D('borderColor'),title),rgbaSet(byName.get('interface/selectedBorderPaint'),color),set(B('sideOrigin'),'Definido neste estilo'));
 for(const s of sides)out.push(when(eq(D('borderSide'),s),[set(D('border/'+s+'/color'),title),rgbaSet(D('border/'+s+'/paint'),color),set(D('border/'+s+'/theme'),role),set(D('border/'+s+'/tint'),String(tone)),set(D('border/'+s+'/own'),true)]));
 }else{
 const name=key==='base'?'base':'foreground';
 out.push(set(D('shadingReview/'+name+'Theme'),role),set(D('shadingReview/'+name+'Tint'),String(tone)),set(key==='base'?D('paragraphFill'):D('shadingReview/foreground'),title),rgbaSet(key==='base'?D('paragraphFillPaint'):D('shadingReview/foregroundPaint'),color),set(D('shadingReview/own'),true),set(B('fillOrigin'),'Definido neste estilo'));
 if(key==='base'){
 out.push(when(eq(D('shadingReview/enabled'),false),[set(D('shadingReview/density'),'0'),floatSet(D('shadingReview/opacity'),0),...densities.map(n=>set(B('density/'+n),n===0?'Selecionada':'Normal'))]));
 out.push(set(D('shadingReview/enabled'),true),floatSet(B('densityAvailability'),100),set(B('noneLabel'),'Sem fundo'),set(B('fillMode'),'Cor'),set(B('foregroundState'),'Normal'),when(eq(D('shadingReview/density'),'0'),[set(B('foregroundState'),'Indisponível')]));
 for(const theme of ['Claro','Escuro']){let p=paint('ui-control',theme);const pv=vars.find(v=>v.id===p.boundVariables.color.id);let val=Object.values(pv.valuesByMode)[0];while(val.type==='VARIABLE_ALIAS')val=Object.values(vars.find(v=>v.id===val.id).valuesByMode)[0];out.push(rgbaSet(B('nonePaint/'+theme),val));}
 }
 }
 out.push(...changed());return out;
}
function guarded(key,actions){if(key==='border')return[when(eq(byName.get('interface/specialBorders'),false),actions)];if(key==='foreground')return[when(eq(D('shadingReview/enabled'),true),[when(eq(D('shadingReview/density'),'0'),[],actions)])];return actions;}
let serial=0;
const result=[];
const show=B('showFill','BOOLEAN',false),mode=Object.keys(show.valuesByMode)[0],old=show.valuesByMode[mode];show.setValueForMode(mode,true);
for(const[rootId,theme,editorId,borderId,summaryId]of[['59:1169','Claro','390:17571','105:4623','105:4703'],['59:2930','Escuro','390:17955','105:6330','105:6408']]){
 const root=await figma.getNodeByIdAsync(rootId),editor=await figma.getNodeByIdAsync(editorId),none=editor.findOne(n=>n.name==='Sem fundo');
 const noneActions=none.reactions.find(r=>r.trigger.type==='ON_CLICK').actions;
 for(const key of ['border','base','foreground']){
 const overlay=figma.createFrame();page.appendChild(overlay);overlay.name='Overlay · Paleta de tema · '+key+' · '+theme;overlay.resize(1040,704);overlay.x=150000+(theme==='Escuro'?1200:0);overlay.y=serial++*800;overlay.fills=[];
 const bg=figma.createRectangle();overlay.appendChild(bg);bg.resize(1040,704);bg.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:.001}];bg.name='Fechar ao clicar fora';await click(bg,[close]);
 const panel=variant(paletteSet,{Tema:theme,Contexto:key==='border'?'Texto':'Fundo'}).createInstance();overlay.appendChild(panel);panel.x=key==='border'?276:key==='base'?24:320;panel.y=224;panel.name='Paleta · '+key;
 const samples=panel.findAllWithCriteria({types:['INSTANCE']}).filter(n=>n.name.startsWith('Tema · ')||n.name.startsWith('RGB · '));
 for(const n of samples){
 let title,role='',c;if(n.name.startsWith('Tema · ')){const r=roles.find(r=>n.name.startsWith('Tema · '+r[0]+' · '));if(!r)continue;[role,title,c]=r;c=rgb(c);}else{title=n.name.slice(6);c=rgb(title);}
 const selection=B('palette/'+key+'/selected/'+(role||title),'STRING','Normal');n.setProperties({Estado:{type:'VARIABLE_ALIAS',id:selection.id}});
 const pick=[...chosen(key,title,role,0,c),...samples.map(m=>set(B('palette/'+key+'/selected/'+(m.name.startsWith('Tema · ')?m.name.split(' · ')[1]:m.name.slice(6)),'STRING','Normal'),m.id===n.id?'Selecionada':'Normal')),close];
 await click(n,guarded(key,pick));
 }
 const action=panel.findOne(n=>n.type==='INSTANCE'&&(n.name==='Ação · Automática'||n.name==='Ação · Nenhum'));
 if(key==='foreground')action.visible=false;
 else await click(action,key==='base'?[...noneActions.filter(a=>a.type!=='CLOSE'),close]:[...guarded(key,chosen(key,'Automática','',0,rgb('#333333'))),close]);
 const variations=await popup(root,theme,false,'Variação · '+key,[-100,-50,-25,0,25,50,100].map(t=>({label:(t>0?'+':'')+t+' %',actions:roles.map(r=>when(eq(ui[key].theme,r[0]),guarded(key,chosen(key,r[1]+(t?' · '+(t>0?'+':'')+t+' %':''),r[0],t,tint(r[2],t/100)))))})),panel.x,192,224);variations.x=154000+(theme==='Escuro'?1200:0);variations.y=serial*800;variations.name='Overlay · Variação de tema · '+key+' · '+theme;
 const variation=panel.findOne(n=>n.type==='INSTANCE'&&n.name==='Variação');variation.setProperties({Estado:{type:'VARIABLE_ALIAS',id:ui[key].variation.id}});variation.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',ui[key].tone);await click(variation,[when(eq(ui[key].theme,''),[],[nav(variations.id)])]);
 const input=panel.findOne(n=>n.name==='HEX · cor personalizada');input.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',hex);
 const hexMenu=await popup(root,theme,false,'HEX · '+key,['#486F9E','#C7D8ED','#B45309'].map(h=>({label:h,actions:[set(hex,h)]})),panel.x,288,224);hexMenu.x=157000+(theme==='Escuro'?1200:0);hexMenu.y=serial*800;await click(input,[nav(hexMenu.id)]);await click(panel.findOne(n=>n.name==='Ação · Usar HEX'),[...['#486F9E','#C7D8ED','#B45309'].map(h=>when(eq(hex,h),guarded(key,chosen(key,h,'',0,rgb(h))))),close]);
 let field;if(key==='border')field=await figma.getNodeByIdAsync(borderId);else field=editor.findOne(n=>n.name==='Cor · '+key);
 await click(field,guarded(key,[...openRefresh(key),nav(overlay.id)]));
 if(key==='base'){const summary=await figma.getNodeByIdAsync(summaryId);await click(summary,[...openRefresh(key),nav(overlay.id)]);}
 await overlay.setReactionsAsync([{trigger:{type:'ON_KEY_DOWN',device:'KEYBOARD',keyCodes:[27]},actions:[close]}]);
 result.push({root:rootId,key,field:field.id,overlay:overlay.id,palette:panel.id,variation:variations.id,hexMenu:hexMenu.id,themeReferences:16,RGB:8,HEXExamples:3});
 }
}
show.setValueForMode(mode,old);
function patch(actions){
 const out=[];
 for(let a of actions||[]){
 if(a.type==='CONDITIONAL')a={...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:patch(b.actions)}))};
 out.push(a);if(a.type!=='SET_VARIABLE')continue;
 const from=a.variableValue?.value?.id;
 if(a.variableId===A('listLevel').id&&from===D('listLevel').id)out.push(...newKeys.map(k=>copy(A(k),D(k))));
 if(a.variableId===D('listLevel').id&&from===A('listLevel').id)out.push(...newKeys.map(k=>copy(D(k),A(k))));
 if(a.variableId===D('shadingReview/own').id&&a.variableValue?.value===false)for(const k of newKeys.filter(k=>k.startsWith('shadingReview/')))out.push(set(D(k),k.endsWith('Tint')?'0':''));
 for(const side of sides)if(a.variableId===D('border/'+side+'/own').id&&a.variableValue?.value===false)out.push(set(D('border/'+side+'/theme'),''),set(D('border/'+side+'/tint'),'0'));
 }return out;
}
for(const id of ['138:11711','138:12111','138:11730','138:11751','138:12130','138:12151','391:15754','391:15953','390:17727','390:18111']){
 const n=await figma.getNodeByIdAsync(id);if(!n)continue;for(const q of [n,...(n.children?n.findAll(n=>n.reactions?.length):[])])if(q.reactions?.length)await q.setReactionsAsync(q.reactions.map(r=>({...r,actions:flattenActions(patch(r.actions))})));
}
return{palettes:result,persistedThemeFields:newKeys,libraryReused:'349:1629',scope:'1040×704 · dois temas · prévia lateral',limitations:'HEX e catálogos finitos são fixtures; cores importadas e modificadores originais devem ser preservados pelo motor',appChanged:false};


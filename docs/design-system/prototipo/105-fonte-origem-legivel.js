
const F=(k)=>D('fontScripts/'+k),FA=k=>A('fontScripts/'+k),I=(k,type='STRING',value='')=>variable('interface/fontScripts/'+k,type,value);
const fontKeys=['ascii','hAnsi','eastAsia','cs'],fontLabels={ascii:'Latina básica',hAnsi:'Latina estendida',eastAsia:'Leste asiático',cs:'Escrita complexa'};
const settings={ascii:'Minion 3',hAnsi:'Minion 3',eastAsia:'Minion 3',cs:'Minion 3',sizeCS:'10',boldCS:false,italicCS:false,hint:'Automática',forceCS:false,rtl:false};
const defaults={};for(const[k,v]of Object.entries(settings)){defaults[k]=v;defaults[k+'Own']=false;}
for(const scope of['rascunho/','aplicado/'])for(const[k,v]of Object.entries(defaults))variable(scope+'fontScripts/'+k,typeof v==='boolean'?'BOOLEAN':'STRING',v);
const showBasic=I('basic','BOOLEAN',true),showScripts=I('scripts','BOOLEAN',false),enabled=I('enabled','BOOLEAN',true),disabled=I('disabled','BOOLEAN',false),familyDisplay=I('familyDisplay','STRING','Minion 3');
const display=Object.fromEntries(fontKeys.map(k=>[k,I('display/'+k,'STRING','Minion 3')])),origin=Object.fromEntries(Object.keys(settings).map(k=>[k,I('origin/'+k,'STRING','Padrão do documento')]));
function expression(fn,args){return{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:fn,expressionArguments:args}};}
function equalVars(a,b){return expression('EQUALS',[alias(a),alias(b)]);}
function refreshScripts(){
 const out=[set(enabled,true),set(disabled,false),when(eq(D('linked'),true),[set(enabled,false),set(disabled,true)])];
 for(const k of fontKeys){out.push(copy(display[k],F(k)),when(eq(F(k),'Cabeçalhos do tema'),[set(display[k],'Source Serif 4')]),when(eq(F(k),'Corpo do tema'),[set(display[k],'Minion 3')]));}
 for(const k of Object.keys(settings)){out.push(when(eq(F(k+'Own'),true),[set(origin[k],'Definido neste estilo')],[set(origin[k],'Padrão do documento')]));if(fontKeys.includes(k))for(const value of ['Cabeçalhos do tema','Corpo do tema'])out.push(when(expression('AND',[eq(F(k+'Own'),true),eq(F(k),value)]),[set(origin[k],'Definido neste estilo · '+value)]));}
 let different=null;for(const k of fontKeys.slice(1)){const test=expression('NOT',[equalVars(F('ascii'),F(k))]);different=different?expression('OR',[different,test]):test;}
 out.push(copy(familyDisplay,display.ascii),when(different,[set(familyDisplay,'Fontes por escrita')]));
 return out;
}
function edit(key,value){return[when(eq(D('linked'),false),[set(F(key),value),set(F(key+'Own'),true),...refreshScripts(),...(key==='ascii'?[copy(D('family'),display.ascii)]:[]),...changed()],[set(status,'A fonte do estilo vinculado é preservada')])];}
function reset(key){return[when(eq(D('linked'),false),[set(F(key),settings[key]),set(F(key+'Own'),false),...refreshScripts(),...(key==='ascii'?[copy(D('family'),display.ascii)]:[]),...changed()],[set(status,'A fonte do estilo vinculado é preservada')])];}
function grow(parent,name,w,gap=12){const n=row(parent,name,w,gap);n.primaryAxisSizingMode='FIXED';n.counterAxisSizingMode='AUTO';return n;}
function slot(parent,name,w){const n=figma.createFrame();parent.appendChild(n);n.name=name;n.fills=[];n.layoutMode='HORIZONTAL';n.resize(w,32);n.primaryAxisSizingMode='FIXED';n.counterAxisSizingMode='FIXED';n.clipsContent=false;created.push(n.id);return n;}
const tabSet=await figma.getNodeByIdAsync('7:77'),checkboxSet=await figma.getNodeByIdAsync('229:1179'),iconButtonSet=await figma.getNodeByIdAsync('18:282');
let popupSerial=0;
async function fontPopup(root,theme,compact,name,options,y,w=296){const m=await popup(root,theme,compact,name,options,compact?144:280,y,w);m.name='Overlay · Fonte por escrita · '+name+' · '+(compact?'Compacto · ':'')+theme;m.x=126000+(compact?1200:0)+(theme==='Escuro'?2400:0);m.y=popupSerial++*800;return m;}
async function more(parent,key,title,theme,compact,root){
 const n=variant(buttonSet,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();parent.appendChild(n);n.name='Origem e herança · '+title;n.resize(32,32);label(n,'⋯');mark(n);
 const m=await fontPopup(root,theme,compact,'Origem · '+title,[{label:'Origem',actions:[]},{label:'Usar valor herdado',actions:reset(key)}],320,compact?288:336),box=m.children.find(n=>n.name.startsWith('Menu ·'));
 const first=box.children[0];first.setProperties({Estado:'Indisponível'});first.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',origin[key]);await first.setReactionsAsync([]);mutated.push(first.id);
 box.children[1].setBoundVariable('visible',enabled);const locked=box.children[1].clone();box.appendChild(locked);locked.setProperties({Estado:'Indisponível'});label(locked,'Preservado no estilo vinculado');locked.setBoundVariable('visible',disabled);await locked.setReactionsAsync([]);mark(locked);box.resize(box.width,80);
 await click(n,[...refreshScripts(),nav(m.id)]);return n;
}
async function selectControl(parent,key,title,w,theme,compact,root,options,displayVar=null){
 const holder=slot(parent,'Campo · '+title,w),field=variant(selectSet,{Tema:theme,Estado:'Normal'}).createInstance();holder.appendChild(field);field.layoutPositioning='ABSOLUTE';field.x=0;field.y=0;field.name=title;field.resize(w,32);field.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',displayVar||F(key));field.setBoundVariable('visible',enabled);
 const locked=field.clone();holder.appendChild(locked);locked.setProperties({Estado:'Indisponível'});locked.setBoundVariable('visible',disabled);await locked.setReactionsAsync([]);mark(locked);mark(field);
 const m=await fontPopup(root,theme,compact,title,options.map(value=>({label:value,actions:edit(key,value)})),280,compact?288:336);await click(field,[nav(m.id)]);return{holder,field,locked,menu:m};
}

const infoIds=[],biMenus=[];
function destination(n){return n.reactions.flatMap(r=>r.actions||[]).find(a=>a.type==='NODE'&&a.navigation==='OVERLAY')?.destinationId;}
for(const bodyId of ['327:15151','327:16659']){
 const body=await figma.getNodeByIdAsync(bodyId);
 for(const n of body.findAllWithCriteria({types:['INSTANCE']}).filter(n=>n.name.startsWith('Origem e herança ·'))){
  const id=destination(n);if(!id)continue;const overlay=await figma.getNodeByIdAsync(id),box=overlay.children.find(c=>c.name.startsWith('Menu ·')),first=box.children[0];first.setProperties({Estado:'Normal'});await first.setReactionsAsync([]);mutated.push(first.id);infoIds.push(first.id);
 }
 const button=body.findOne(n=>n.name==='Herança de B/I complexo'),menu=await figma.getNodeByIdAsync(destination(button)),box=menu.children.find(n=>n.name.startsWith('Menu ·')),theme=bodyId==='327:15151'?'Claro':'Escuro';
 if(!box.children.some(n=>n.name==='Origem · Negrito complexo')){
  for(const[key,title,index]of [['boldCS','Negrito',0],['italicCS','Itálico',1]]){
   const labelVar=I('originLabel/'+key,'STRING',title+' · Padrão do documento'),item=variant(menuSet,{Tema:theme,Estado:'Normal'}).createInstance();box.insertChild(index,item);item.name='Origem · '+title+' complexo';item.resize(box.width-8,36);item.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',labelVar);for(const icon of item.findAllWithCriteria({types:['INSTANCE']}))icon.visible=false;await item.setReactionsAsync([]);mark(item);
  }
  box.resize(box.width,152);mutated.push(box.id);
 }
 const extra=[];for(const[key,title]of [['boldCS','Negrito'],['italicCS','Itálico']])extra.push(when(eq(F(key+'Own'),true),[set(I('originLabel/'+key),title+' · Definido neste estilo')],[set(I('originLabel/'+key),title+' · Padrão do documento')]));
 await button.setReactionsAsync(button.reactions.map(r=>({trigger:r.trigger,actions:flattenActions([...extra,...r.actions])})));mutated.push(button.id);biMenus.push(menu.id);
}
for(const id of ["318:13971","318:14105","318:14239","318:14362","318:14496","318:14630"]){
 const menu=await figma.getNodeByIdAsync(id),box=menu.children.find(n=>n.name.startsWith('Menu ·')),first=box.children[0];first.setProperties({Estado:'Normal'});await first.setReactionsAsync([]);mutated.push(first.id);infoIds.push(first.id);
}
return{createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:[...new Set(mutated)].filter(id=>!id.startsWith('I')),readableOriginItems:infoIds,biMenus,scope:'Informação de origem legível; estados indisponíveis mantidos nas ações e campos'};

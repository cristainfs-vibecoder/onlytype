const resources=rootFor('Fonte Recursos'),basic=rootFor('Fonte Básico');
const resolvedFace=ui('resolvedFace','STRING','Minion3-Bold');
function expression(op,args){if(args.length>2)return expression(op,[args[0],expression(op,args.slice(1))]);return {type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:op,expressionArguments:args}};}
function rgba(role,t){const p=paint(role,t);return {...p.color,a:p.opacity??1};}
function sync(){const actions=[];
 for(const [key,family,italic]of [['MinionRegular','Minion 3',false],['MinionItalic','Minion 3',true],['SourceRegular','Source Serif 4',false],['SourceItalic','Source Serif 4',true],['ZapfEmpty','Zapf Dingbats',null]]){
  const condition=italic===null?eq(D('family'),family):expression('AND',[eq(D('family'),family),eq(D('italic'),italic)]);
  actions.push({type:'SET_VARIABLE',variableId:ui('catalog/'+key,'BOOLEAN',key==='MinionRegular').id,variableValue:condition});
 }
 for(const data of CATALOGS){const condition=expression('AND',[eq(D('family'),data.family),eq(D('bold'),data.bold),eq(D('italic'),data.italic)]);actions.push(when(condition,[set(resolvedFace,data.postscript)],[]));}
 return actions;
}
let faceText=resources.children.find(n=>n.name==='Face efetivamente resolvida');if(!faceText){faceText=text(resources,'Minion3-Bold',24,244,592,'body',theme);faceText.name='Face efetivamente resolvida';}bindText(faceText,resolvedFace);faceText.fills=[paint('ui-text-muted',theme)];
function stateFrame(name,message){let n=page.children.find(n=>n.name==='Estado · Recursos '+name+' · '+theme);if(n)return n;n=resources.clone();page.appendChild(n);n.name='Estado · Recursos '+name+' · '+theme;n.x=9800+(theme==='Escuro'?1160:0);n.y=name==='Carregando'?80:880;for(const c of [...n.children])if(c.name==='Catálogo OpenType · rolagem')c.remove();text(n,message,24,288,592,'body',theme);mark(n);return n;}
const loading=stateFrame('Carregando','Identificando os recursos da fonte…');await loading.setReactionsAsync([{trigger:{type:'AFTER_TIMEOUT',timeout:1.2},actions:[...sync(),nav(resources.id)]}]);
const error=stateFrame('Erro','Não foi possível identificar os recursos desta fonte.');
for(const [root,label,x,y,w] of [[basic,'Família',24,248,472],[resources,'Família de recursos',24,244,376]]){
 const field=root.children.find(n=>n.type==='INSTANCE'&&n.findAllWithCriteria({types:['TEXT']}).some(t=>t.boundVariables.characters?.id===D('family').id))||root.children.find(n=>n.type==='INSTANCE'&&n.name==='Família');bindText(field,D('family'));
 const menu=await overlay(label,x,y,w,['Minion 3','Source Serif 4','Zapf Dingbats'].map(family=>({label:family,close:root===basic,actions:[set(D('family'),family),set(D('origin/family'),'Definido neste estilo'),...changed(),...sync(),...(root===resources?[close,nav(loading.id)]:[])]})));
 await react(field,[when(alias(D('linked')),[set(status,'A família do estilo vinculado é preservada')],[nav(menu.id,'OVERLAY')])]);
}
const faceNode=resources.children.find(n=>n.type==='INSTANCE'&&n.findAllWithCriteria({types:['TEXT']}).some(t=>t.boundVariables.characters?.id===D('face').id));
const faces=await overlay('Face',416,244,200,[['Regular',false,false],['Negrito',true,false],['Itálico',false,true],['Negrito itálico',true,true]].map(([label,bold,italic])=>({label,close:false,actions:[set(D('face'),label),set(D('bold'),bold),set(D('italic'),italic),set(D('origin/bold'),'Definido neste estilo'),set(D('origin/italic'),'Definido neste estilo'),...['Claro','Escuro'].flatMap(t=>[set(D('selection/'+t+'/bold'),rgba(bold?'ui-accent-soft':'ui-control',t),'COLOR'),set(D('selection/'+t+'/italic'),rgba(italic?'ui-accent-soft':'ui-control',t),'COLOR')]),...changed(),...sync(),close,nav(loading.id)]})));
await react(faceNode,[when(alias(D('linked')),[set(status,'A face do estilo vinculado é preservada')],[nav(faces.id,'OVERLAY')])]);
for(const parent of [basic,resources])for(const sub of parent.children.filter(n=>n.name==='Subaba · Recursos da fonte')){if(parent!==resources)await react(sub,[nav(loading.id)]);}
const bar=basic.children.find(n=>n.name==='ONLYOFFICE / Barra de formato');for(const seg of bar.children.filter(n=>n.type==='INSTANCE'&&['Negrito','Itálico'].includes(n.name))){const rs=seg.reactions.map(r=>({trigger:r.trigger,actions:[...(r.actions||[r.action]),...(r.trigger.type==='ON_CLICK'?sync():[])]}));await seg.setReactionsAsync(rs);mutated.push(seg.id);}
for(const tip of page.children.filter(n=>n.name.startsWith('Tooltip ·')&&n.name.endsWith(theme)&&/Negrito|Itálico/.test(n.name))){const hit=tip.children.find(n=>n.name.startsWith('Acionar '));if(hit){const rs=hit.reactions.map(r=>({trigger:r.trigger,actions:[...(r.actions||[r.action]).filter(a=>a.type!=='CLOSE'),...sync(),close]}));await hit.setReactionsAsync(rs);mutated.push(hit.id);}}
const reset=resources.children.find(n=>n.name==='↶  Herdar recursos');const resetActions=[];
for(const [name,v]of byName){if(!name.startsWith('rascunho/feature/'))continue;const field=name.split('/').slice(-1)[0],tag=name.split('/')[2],def=['liga','kern'].includes(tag);if(field==='own')resetActions.push(set(v,false));if(field==='origin'||field==='value')resetActions.push(set(v,'Herdado / padrão'));if(field==='on')resetActions.push(set(v,def));if(field==='off')resetActions.push(set(v,!def));}
await react(reset,[when(alias(D('linked')),[set(status,'Os recursos do estilo vinculado são preservados')],[...resetActions,...changed()])]);
return {createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:[...new Set(mutated)],states:{loading:loading.id,error:error.id},catalogVariables:[...byName].filter(([k])=>k.startsWith('interface/catalog/')).map(([name,v])=>({name,id:v.id}))};

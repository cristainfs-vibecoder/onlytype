await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));figma.skipInvisibleInstanceChildren=false;
const vs=await figma.variables.getLocalVariablesAsync(),m=new Map(vs.map(v=>[v.name,v])),col=await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:46:880');
function set(v,value,type=typeof value==='boolean'?'BOOLEAN':'STRING'){return{type:'SET_VARIABLE',variableId:v.id,variableValue:{type,resolvedType:type,value}};}
function variable(n,t,d){let v=m.get(n);if(!v){v=figma.variables.createVariable(n,col,t);v.setValueForMode(col.defaultModeId,d);v.hiddenFromPublishing=true;m.set(n,v);}return v;}
const removed=[];for(const id of ['284:13350','284:13555','302:14208','302:14858']){const n=await figma.getNodeByIdAsync(id);if(n){const p=n.parent;n.remove();removed.push(id);if(p.type==='FRAME'&&p.layoutMode==='VERTICAL')p.primaryAxisSizingMode='AUTO';}}
const contexts=[['character','451:16440','451:16655',['451:16690','451:16795']],['character','451:16905','451:17120',['451:17155','451:17260']],['marker','451:17406','451:17582',['451:17617','451:17722']],['marker','451:17837','451:18013',['451:18048','451:18153']]];
const fixed=[];
for(const[ctx,id,sourceId,pids]of contexts){
 const p='interface/contextualShading/'+ctx+'/',panel=await figma.getNodeByIdAsync(id),fore=panel.findOne(n=>n.name==='Cor · foreground');
 const availability=variable(p+'foreAvailability','FLOAT',45);fore.setProperties({Estado:'Normal'});fore.setBoundVariable('opacity',availability);
 const label=fore.findOne(n=>n.type==='TEXT');label.setBoundVariable('characters',m.get(p+'foreground/label'));
 const swatch=fore.findOne(n=>n.name==='Amostra · valor do documento');if(swatch)swatch.fills=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}},'color',m.get(p+'foreground/paint'))];
 for(const cell of panel.findAll(n=>n.name.startsWith('Densidade · '))){const d=Number(cell.name.slice(12));await cell.setReactionsAsync(cell.reactions.map(r=>({...r,actions:[...r.actions,set(availability,d===0?45:100,'FLOAT')]})));}
 const none=panel.findOne(n=>n.name==='Sem fundo');await none.setReactionsAsync(none.reactions.map(r=>({...r,actions:[...r.actions,set(availability,45,'FLOAT')]})));
 for(let i=0;i<pids.length;i++){const o=await figma.getNodeByIdAsync(pids[i]),key=i?'foreground':'base',auto=o.findOne(n=>n.name==='Ação · Automática');if(!auto)throw Error('Falta Automática');await auto.setReactionsAsync([{trigger:{type:'ON_CLICK'},actions:[set(m.get(p+'enabled'),true),set(m.get(p+key+'/label'),'Automática'),set(m.get(p+key+'/theme'),'auto'),set(m.get(p+key+'/paint'),i?{r:.2,g:.2,b:.2,a:1}:{r:1,g:1,b:1,a:1},'COLOR'),set(m.get(p+'summary'),'Automática'),set(m.get(p+'origin'),'Definido neste contexto'),set(m.get('rascunho/dirty'),true),{type:'CLOSE'}]}]);}
 fixed.push({id,foregroundStable:true,automaticActions:2});
}
const read=[];
for(const id of ['59:951','59:2723','59:1169','59:2930']){const r=await figma.getNodeByIdAsync(id);read.push({id,frames:r.children.filter(n=>n.type==='FRAME').map(n=>({id:n.id,name:n.name,w:n.width,h:n.height,children:n.children.slice(0,6).map(c=>({id:c.id,name:c.name,w:c.width,h:c.height}))}))});}
const links=[];for(const id of ['223:12343','223:11752']){const n=await figma.getNodeByIdAsync(id);links.push({id,targets:n.findAll(x=>x.name==='Escolher estilo do nível'||x.name==='Valor do estilo vinculado').map(x=>({id:x.id,reactions:x.reactions}))});}
return {removed,fixed,read,links};

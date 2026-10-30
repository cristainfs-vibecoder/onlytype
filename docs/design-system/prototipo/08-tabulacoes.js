const root=rootFor('Tabulações'),list=root.children.find(n=>n.name==='Lista de paradas');
const selection=ui('tabSelection','STRING',''),none=ui('noTabSelection','BOOLEAN',true),has=ui('hasTabSelection','BOOLEAN',false),found=ui('tabFound','BOOLEAN',false);
const special=ui('specialTabs','BOOLEAN',false);
const rows=[];
function selectRow(i){return [set(selection,String(i)),set(none,false),set(has,true),...Array.from({length:3},(_,j)=>set(ui('tabSelected/'+j,'BOOLEAN',false),i===j))];}
for(let i=0;i<3;i++){
 const original=list.children.find(n=>n.name===['36 pt · Esquerda','72 pt · Centro','108 pt · Direita'][i]);
 const exists=D('tab/'+i+'/exists'),position=draft('tab/'+i+'/position','STRING',String((i+1)*36)),alignment=draft('tab/'+i+'/alignment','STRING',['Esquerda','Centro','Direita'][i]);
 const row=panel(list,'Parada '+(i+1),8,48+i*48,264,40,theme);row.fills=[];row.setBoundVariable('visible',exists);row.appendChild(original);original.x=0;original.y=0;original.resize(264,40);labelProperty(original,' ');
 const p=text(row,String((i+1)*36),12,10,40,'body',theme);bindText(p,position);text(row,'pt',56,10,20,'body',theme);const a=text(row,['Esquerda','Centro','Direita'][i],88,10,136,'body',theme);bindText(a,alignment);const check=text(row,'✓',236,10,20,'body',theme);check.setBoundVariable('visible',ui('tabSelected/'+i,'BOOLEAN',false));
 const actions=[...selectRow(i),copy(D('tabPosition'),position),copy(D('tabAlignment'),alignment)];await react(row,actions);await react(original,actions);rows.push({exists,position,alignment,oldExists:ui('tabOld/'+i,'BOOLEAN',false)});
}
const positionNode=root.children.find(n=>n.type==='INSTANCE'&&n.findAllWithCriteria({types:['TEXT']}).some(t=>t.boundVariables.characters?.id===D('tabPosition').id));
await dropdown(positionNode,'Posição da tabulação','tabPosition',['0','18','36','36,5','72','108','144'],328,260,288);
const alignNode=root.children.find(n=>n.type==='INSTANCE'&&n.findAllWithCriteria({types:['TEXT']}).some(t=>t.boundVariables.characters?.id===D('tabAlignment').id));await dropdown(alignNode,'Alinhamento da tabulação','tabAlignment',['Esquerda','Centro','Direita'],328,340,288);
const isNot=v=>({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[alias(v)]}});
const and=(a,b)=>({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[a,b]}});
const same=(a,b)=>({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'EQUALS',expressionArguments:[alias(a),alias(b)]}});
const add=root.children.find(n=>n.name==='Adicionar'),update=root.children.find(n=>n.name==='Atualizar'),remove=root.children.find(n=>n.name==='Remover');
const captures=rows.map(r=>copy(r.oldExists,r.exists));const actions=[...captures,set(found,false)];
for(let i=0;i<3;i++)actions.push(when(and(alias(rows[i].oldExists),same(rows[i].position,D('tabPosition'))),[copy(rows[i].alignment,D('tabAlignment')),set(found,true),...selectRow(i),...changed()],[]));
for(let i=0;i<3;i++){let condition=and(isNot(found),isNot(rows[i].oldExists));for(let j=0;j<i;j++)condition=and(condition,alias(rows[j].oldExists));actions.push(when(condition,[set(rows[i].exists,true),copy(rows[i].position,D('tabPosition')),copy(rows[i].alignment,D('tabAlignment')),set(found,true),...selectRow(i),...changed()],[]));}
await react(add,[...actions]);
const updates=rows.map((r,i)=>when(eq(selection,String(i)),[copy(r.position,D('tabPosition')),copy(r.alignment,D('tabAlignment')),...changed()],[]));await react(update,updates);
const removals=rows.map((r,i)=>when(eq(selection,String(i)),[set(r.exists,false),set(ui('tabSelected/'+i,'BOOLEAN',false),false),set(selection,''),set(none,true),set(has,false),...changed()],[]));await react(remove,removals);
for(const n of [update,remove]){n.setBoundVariable('visible',has);const disabled=n.clone();root.appendChild(disabled);disabled.name=n.name+' indisponível';disabled.setProperties({Estado:'Indisponível'});disabled.setBoundVariable('visible',none);await disabled.setReactionsAsync([]);mark(disabled);}
const blocker=panel(root,'Tabulações especiais preservadas',24,200,592,320,theme);blocker.fills=[paint('ui-panel',theme)];blocker.opacity=.76;blocker.setBoundVariable('visible',special);await react(blocker,[set(status,'As tabulações especiais são preservadas')]);
return {createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:[...new Set(mutated)],root:root.id,simulatedRows:3,actualContractMaxRows:64};

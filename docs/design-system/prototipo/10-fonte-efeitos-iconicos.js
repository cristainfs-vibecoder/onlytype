const root=rootFor('Fonte Básico');
const linked=D('linked');
const guarded=actions=>[when(alias(linked),[set(status,'As propriedades textuais do estilo vinculado são preservadas')],actions)];
for(const [name,key,values,labels] of [['Tachado','strike',['Nenhum','Simples','Duplo'],['Sem tachado','Tachado simples','Tachado duplo']],['Caixa','case',['Normal','Maiúsculas','Versalete'],['Caixa normal','Maiúsculas','Versalete']]]){
 const setNode=await figma.getNodeByIdAsync(EFFECTS[name].id);
 const original=root.children.find(n=>n.name===name+' · opções');
 const x=original.x,y=original.y;
 const selected=values.map((v,i)=>draft(key+'/selected'+(i+1),'BOOLEAN',i===0));
 const choices=values.map((value,i)=>[set(D(key),value),...selected.map((v,j)=>set(v,i===j)),set(D('origin/'+key),'Definido neste estilo'),...(key==='case'?[set(D('preview'),i===0?'Uma boa tipografia organiza a leitura e torna o texto mais fluido.':'UMA BOA TIPOGRAFIA ORGANIZA A LEITURA E TORNA O TEXTO MAIS FLUIDO.')]:[]),...changed()]);
 const tips=[];
 for(let i=0;i<3;i++){
  const tipName='Tooltip · '+name+' '+values[i]+' · '+theme;
  let tip=page.children.find(n=>n.name===tipName);
  if(!tip)tip=panel(page,tipName,12200+(theme==='Escuro'?1160:0),80+(key==='case'?3:0)*760+i*760,1040,704,theme);else for(const n of [...tip.children])n.remove();tip.fills=[];
  const back=panel(tip,'Fechar ajuda',0,0,1040,704,theme);back.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:.001}];await react(back,[close]);
  const box=panel(tip,'Ajuda contextual',Math.min(x+i*36,540),y+40,260,64,'Escuro');box.cornerRadius=6;box.fills=[paint('ui-floating','Escuro')];box.strokes=[paint('ui-border','Escuro')];text(box,labels[i],12,8,236,'body','Escuro');const origin=text(box,'Herdado de Normal',12,32,236,'body','Escuro');bindText(origin,D('origin/'+key));
  const hit=panel(tip,'Escolher '+labels[i],x+i*36,y,32,32,theme);hit.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:.001}];await react(hit,[...guarded(choices[i]),close]);await tip.setReactionsAsync([{trigger:{type:'ON_KEY_DOWN',device:'KEYBOARD',keyCodes:[27]},actions:[close]}]);tips.push(tip);
 }
 for(let i=0;i<3;i++){
  let group=i===0?original:root.children.find(n=>n.name===name+' · estado '+(i+1));const master=setNode.children.find(n=>n.variantProperties.Tema===theme&&n.variantProperties.Valor===String(i+1));
  if(!group){group=master.createInstance();root.appendChild(group);created.push(group.id);}else group.swapComponent(master);
  group.name=i===0?name+' · opções':name+' · estado '+(i+1);group.x=x;group.y=y;group.resize(104,32);group.setBoundVariable('visible',selected[i]);
  for(let j=0;j<3;j++){const c=group.children[j];await c.setReactionsAsync([{trigger:{type:'ON_CLICK'},actions:guarded(choices[j])},{trigger:{type:'MOUSE_ENTER',delay:.6},actions:[nav(tips[j].id,'OVERLAY')]}]);mutated.push(c.id);}mutated.push(group.id);
 }
}
const sync=[];for(const [key,values]of [['strike',['Nenhum','Simples','Duplo']],['case',['Normal','Maiúsculas','Versalete']]])for(let i=0;i<3;i++)sync.push({type:'SET_VARIABLE',variableId:D(key+'/selected'+(i+1)).id,variableValue:eq(D(key),values[i])});
for(const n of root.children.filter(n=>n.name==='Herdar caractere'||['Origem · tachado','Origem · caixa'].includes(n.name))){const reactions=n.reactions.map(r=>({trigger:r.trigger,actions:[...(r.actions||[r.action]),...sync]}));await n.setReactionsAsync(reactions);mutated.push(n.id);}
return {createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:[...new Set(mutated)],root:root.id,effectGroups:root.children.filter(n=>n.name.startsWith('Tachado ·')||n.name.startsWith('Caixa ·')).map(n=>({id:n.id,name:n.name,width:n.width,height:n.height}))};

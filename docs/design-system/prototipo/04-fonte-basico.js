const root=rootFor('Fonte Básico');
let guardIndex=0;
const guard=actions=>actions.flatMap(a=>{
 if(a.type!=='CONDITIONAL')return [when(alias(D('linked')),[set(status,'As propriedades textuais do estilo vinculado são preservadas')],[a])];
 const number=guardIndex++, captures=[],branches=[],previous=[];
 for(let i=0;i<a.conditionalBlocks.length;i++){const b=a.conditionalBlocks[i];let condition=b.condition;
  if(!condition)condition={type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[previous.length===1?previous[0]:{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'OR',expressionArguments:previous}}]}};
  const temp=ui('guard/'+theme+'/'+number+'/'+i,'BOOLEAN',false);captures.push({type:'SET_VARIABLE',variableId:temp.id,variableValue:condition});
  const enabled={type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[alias(temp),{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[alias(D('linked'))]}}]}};
  branches.push(when(enabled,b.actions,[]));if(b.condition)previous.push(b.condition);
 }
 return [...captures,...branches];
});
const showInheritance=ui('showCharacterInheritance','BOOLEAN',false);
const boolKeys=['bold','italic','underline'];
const labels={bold:'Negrito',italic:'Itálico',underline:'Sublinhado',sup:'Sobrescrito',sub:'Subscrito'};
function selectionColor(role,t){const p=paint(role,t);return {...p.color,a:p.opacity??1};}
function colorActions(key,on){return ['Claro','Escuro'].map(t=>set(draft('selection/'+t+'/'+key,'COLOR',selectionColor(on?'ui-accent-soft':'ui-control',t),['FRAME_FILL']),selectionColor(on?'ui-accent-soft':'ui-control',t),'COLOR'));}
function selectedVariable(key){return boolKeys.includes(key)?D(key):draft('selected/'+key,'BOOLEAN',false);}
function fontEffects(){
 const blocks=[];for(const [b,i,label] of [[true,true,'Negrito itálico'],[true,false,'Negrito'],[false,true,'Itálico'],[false,false,'Regular']])blocks.push({condition:{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[eq(D('bold'),b),eq(D('italic'),i)]}},actions:[set(D('face'),label)]});
 return [{type:'CONDITIONAL',conditionalBlocks:blocks}];
}
for(const k of ['bold','italic','underline','sup','sub'])for(const t of ['Claro','Escuro'])draft('selection/'+t+'/'+k,'COLOR',selectionColor(k==='bold'?'ui-accent-soft':'ui-control',t),['FRAME_FILL']);
const bar=root.children.find(n=>n.name==='ONLYOFFICE / Barra de formato');
for(const key of [...boolKeys,'sup','sub']){
 const label=labels[key],seg=bar.children.find(n=>n.name===label),selected=selectedVariable(key);
 const initial=key==='bold';const bg=seg.children.find(n=>n.type==='INSTANCE'&&n.name.includes('botão'));
 if(bg)bg.strokes=[paint('ui-border',theme)];if(bg)bg.fills=[figma.variables.setBoundVariableForPaint(paint(initial?'ui-accent-soft':'ui-control',theme),'color',draft('selection/'+theme+'/'+key,'COLOR',selectionColor(initial?'ui-accent-soft':'ui-control',theme),['FRAME_FILL']))];
 const check=root.children.find(n=>n.name==='Seleção · '+label)||text(root,'✓',bar.x+['bold','italic','underline','sup','sub'].indexOf(key)*55+43,bar.y+2,12,'body',theme);check.name='Seleção · '+label;check.fontSize=9;check.setBoundVariable('visible',selected);
 let actions;
 if(boolKeys.includes(key))actions=[when(alias(selected),[set(selected,false),...colorActions(key,false),set(D('origin/'+key),'Definido neste estilo'),set(draft('tooltip/'+key,'STRING',label+' · '+(initial?'Ativado':'Desativado')),label+' · Desativado'),...changed()],[set(selected,true),...colorActions(key,true),set(D('origin/'+key),'Definido neste estilo'),set(draft('tooltip/'+key,'STRING',label+' · '+(initial?'Ativado':'Desativado')),label+' · Ativado'),...changed()]),...fontEffects()];
 else {const other=selectedVariable(key==='sup'?'sub':'sup');actions=[when(alias(selected),[set(selected,false),...colorActions(key,false),set(D('vertAlign'),'baseline'),set(D('origin/vertAlign'),'Definido neste estilo'),...changed()],[set(selected,true),set(other,false),...colorActions(key,true),...colorActions(key==='sup'?'sub':'sup',false),set(D('vertAlign'),key==='sup'?'superscript':'subscript'),set(D('origin/vertAlign'),'Definido neste estilo'),...changed()])];}
 let tip=page.children.find(n=>n.name==='Tooltip · '+label+' · '+theme);if(tip){for(const c of [...tip.children])c.remove();mutated.push(tip.id);}else tip=panel(page,'Tooltip · '+label+' · '+theme,7400+(theme==='Escuro'?1160:0),80+['bold','italic','underline','sup','sub'].indexOf(key)*760,1040,704,theme);tip.fills=[];
 const background=panel(tip,'Área de fechamento',0,0,1040,704,theme);background.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:0.001}];await react(background,[close]);
 const box=panel(tip,'Tooltip contextual',bar.x+Math.min(['bold','italic','underline','sup','sub'].indexOf(key)*55,100),bar.y+40,260,64,'Escuro');box.fills=[paint('ui-floating','Escuro')];box.cornerRadius=6;box.strokes=[paint('ui-border','Escuro')];
 const value=text(box,label+' · '+(initial?'Ativado':'Desativado'),12,8,236,'body','Escuro');if(boolKeys.includes(key))bindText(value,draft('tooltip/'+key,'STRING',label+' · '+(initial?'Ativado':'Desativado')));
 const origin=text(box,'Herdado de Normal',12,32,236,'body','Escuro');bindText(origin,D('origin/'+(boolKeys.includes(key)?key:'vertAlign')));
 const hit=panel(tip,'Acionar '+label,bar.x+['bold','italic','underline','sup','sub'].indexOf(key)*55,bar.y,56,32,theme);hit.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:0.001}];
 await react(hit,[...guard(actions),close]);
 await seg.setReactionsAsync([{trigger:{type:'ON_CLICK'},actions:guard(actions)},{trigger:{type:'MOUSE_ENTER',delay:0.6},actions:[nav(tip.id,'OVERLAY')]},{trigger:{type:'ON_KEY_DOWN',device:'KEYBOARD',keyCodes:[112]},actions:[nav(tip.id,'OVERLAY')]}]);
 await tip.setReactionsAsync([{trigger:{type:'ON_KEY_DOWN',device:'KEYBOARD',keyCodes:[27]},actions:[close]}]);mutated.push(seg.id,tip.id);
}
const familyNode=root.children.find(n=>n.name==='Família'&&n.type==='INSTANCE');
await dropdown(familyNode,'Família','family',['Minion 3','Source Serif 4','Zapf Dingbats'],24,248,472,()=>[set(D('origin/family'),'Definido neste estilo'),...fontEffects()]);
const colors=await overlay('Cor do texto',24,260,300,['Automática','#333333','#1D4ED8','#A51B1B','#2E7D32'].map(c=>({label:c,actions:[set(D('color'),c),set(D('origin/color'),'Definido neste estilo'),...changed()]})));
const colorNode=root.children.find(n=>n.name==='Cor'&&n.type==='INSTANCE');bindText(colorNode,D('color'));await react(colorNode,guard([nav(colors.id,'OVERLAY')]));
const hl=await overlay('Realce',344,260,272,['Nenhum','Amarelo','Verde','Turquesa','Magenta','Azul','Vermelho','Azul escuro','Turquesa escuro','Verde escuro','Violeta','Vermelho escuro','Amarelo escuro','Cinza 50%','Cinza 25%','Preto','Branco'].map(c=>({label:c,actions:[set(D('highlight'),c),set(D('origin/highlight'),'Definido neste estilo'),...changed()]})));
const highlightNode=root.children.find(n=>n.name==='Realce'&&n.type==='INSTANCE');bindText(highlightNode,D('highlight'));await react(highlightNode,guard([nav(hl.id,'OVERLAY')]));
for(const [group,key,values] of [['Tachado · opções','strike',['Nenhum','Simples','Duplo']],['Caixa · opções','case',['Normal','Maiúsculas','Versalete']]]){
 const g=root.children.find(n=>n.name===group);const children=g.children.filter(n=>n.type==='INSTANCE');for(let i=0;i<children.length;i++){const n=children[i];await react(n,guard([set(D(key),values[i]),set(D('origin/'+key),'Definido neste estilo'),...changed()]));}
}
for(const [name,key,values,min,max] of [['Tamanho','size',['0,5','12','14','16','24','1638'],0.5,1638],['Espaçamento','tracking',['-20','0','0,5','1','2','100'],-20,100],['Deslocamento','position',['-100','0','0,5','1','6','100'],-100,100]]){
 const n=root.children.find(n=>n.name===name&&n.type==='INSTANCE');n.resize(96,32);bindText(n,D(key));
 const m=await overlay(name,Math.min(n.x,320),Math.min(n.y+36,300),296,[...values.map(v=>({label:v+' pt',actions:[set(D(key),v),set(D('origin/'+key),'Definido neste estilo'),set(byName.get('interface/numericError'),false),...changed()]})),{label:'2000 pt',actions:[set(D(key),'2000'),set(byName.get('interface/numericError'),true),set(status,'Valor fora do intervalo '+min+'–'+max+' pt'),set(dirty,true)]}]);await react(n,guard([nav(m.id,'OVERLAY')]));
 for(const [direction,dy,delta] of [['Aumentar',0,1],['Diminuir',16,-1]]){const hit=root.children.find(n=>n.name===direction+' '+name)||panel(root,direction+' '+name,n.x+n.width-20,n.y+dy,20,16,theme);hit.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:0.001}];const blocks=values.map((v,i)=>({condition:eq(D(key),v),actions:[set(D(key),values[Math.max(0,Math.min(values.length-1,i+delta))]),set(D('origin/'+key),'Definido neste estilo'),...changed()]}));blocks.push({actions:[set(D(key),'0'),set(byName.get('interface/numericError'),false),...changed()]});await react(hit,guard([{type:'CONDITIONAL',conditionalBlocks:blocks}]));}
}
const invalid=root.children.find(n=>n.name==='Valor fora do intervalo permitido.')||text(root,'Valor fora do intervalo permitido.',24,600,592,'body',theme);invalid.fills=[paint('ui-danger',theme)];invalid.setBoundVariable('visible',byName.get('interface/numericError'));
const defaults={family:'Minion 3',size:'12',strike:'Nenhum',case:'Normal',color:'Automática',highlight:'Nenhum',tracking:'0',position:'0'};
for(const n of root.children.filter(n=>n.name.startsWith('Origem ·'))){const key={família:'family',tamanho:'size',tachado:'strike',caixa:'case',cor:'color',realce:'highlight'}[n.name.split(' · ')[1]];if(!key)continue;n.setBoundVariable('visible',showInheritance);await react(n,[set(D(key),defaults[key]),set(D('origin/'+key),'Herdado de Texto padrão'),...changed()]);}
const resetActions=[];for(const k of boolKeys){resetActions.push({label:'Herdar '+labels[k].toLocaleLowerCase('pt-BR'),actions:[set(D(k),k==='bold'),...colorActions(k,k==='bold'),set(D('origin/'+k),'Herdado de Texto padrão'),set(draft('tooltip/'+k,'STRING',''),labels[k]+' · '+(k==='bold'?'Ativado':'Desativado')),...changed()]});}
resetActions.push({label:'Herdar posição',actions:[set(D('vertAlign'),'baseline'),set(selectedVariable('sup'),false),set(selectedVariable('sub'),false),...colorActions('sup',false),...colorActions('sub',false),set(D('origin/vertAlign'),'Herdado de Texto padrão'),...changed()]});
const resets=await overlay('Herdar formato',88,308,212,resetActions);
const more=root.children.find(n=>n.name==='Menu de herança · Formatação');more.setBoundVariable('visible',showInheritance);await react(more,[nav(resets.id,'OVERLAY')]);
const allReset=root.children.find(n=>n.name==='Herdar caractere');if(allReset){const actions=[];for(const [key,value]of Object.entries(defaults))actions.push(set(D(key),value),set(D('origin/'+key),'Herdado de Texto padrão'));for(const k of boolKeys)actions.push(set(D(k),k==='bold'),...colorActions(k,k==='bold'),set(D('origin/'+k),'Herdado de Texto padrão'));actions.push(set(D('vertAlign'),'baseline'),set(selectedVariable('sup'),false),set(selectedVariable('sub'),false),set(D('language'),'Português (Brasil)'),set(D('languageOrigin'),'Herdado de Texto padrão'),...changed());await react(allReset,actions);}
return {...snapshot(),tooltips:page.children.filter(n=>n.name.startsWith('Tooltip ·')&&n.name.endsWith(theme)).map(n=>({id:n.id,name:n.name}))};

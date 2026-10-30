// Executar com markerAdvancedPrefix. Autoria somente no Figma.
const leaderSet=await figma.getNodeByIdAsync('299:1869');
const T=k=>D('tabsReview/'+k),IT=(k,type='STRING',value='')=>variable('interface/tabsReview/'+k,type,value);
const defaults={base72:true,clear72:false,leader:'none',leader0:'none',leader1:'none',leader2:'none'};
for(const s of ['rascunho/','aplicado/'])for(const[k,v]of Object.entries(defaults))variable(s+'tabsReview/'+k,typeof v==='boolean'?'BOOLEAN':'STRING',v);
const selection=byName.get('interface/tabSelection'),has=byName.get('interface/hasTabSelection'),none=byName.get('interface/noTabSelection'),found=byName.get('interface/tabFound');
const selected=i=>byName.get('interface/tabSelected/'+i),exists=i=>D('tab/'+i+'/exists'),pos=i=>D('tab/'+i+'/position'),align=i=>D('tab/'+i+'/alignment');
const visible=[0,1,2].map(i=>IT('visible'+i,'BOOLEAN',i===1)),effLeader=[0,1,2].map(i=>IT('effectiveLeader'+i,'STRING',i===1?'dot':'none'));
const empty=IT('empty','BOOLEAN',false),origin=IT('origin','STRING','Selecione uma parada'),removedBase=IT('removedBase','BOOLEAN',false),room=IT('room','BOOLEAN',true),full=IT('full','BOOLEAN',false),compatOpen=IT('compatOpen','BOOLEAN',false),compatClosed=IT('compatClosed','BOOLEAN',true);
const preview=IT('preview','STRING','Introdução             1\nResultados            7\nConclusão             12');
const leaderKeys=['none','dot','hyphen','middleDot','underscore'],leaderNames=['Sem preenchimento','Pontos','Hífens','Ponto médio','Sublinhado'];
const leaderVisible=leaderKeys.map(k=>IT('leader/'+k,'BOOLEAN',k==='none'));
const and=(...args)=>args.reduce((left,right)=>left?({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[left,right]}}):right,null);
const or=(...args)=>({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'OR',expressionArguments:args}});
const not=a=>({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[a]}});
const same=(a,b)=>({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'EQUALS',expressionArguments:[alias(a),alias(b)]}});
function noSelection(){return[set(selection,''),set(has,false),set(none,true),...[0,1,2].map(i=>set(selected(i),false))];}
function selectRow(i){return[set(selection,String(i)),set(has,true),set(none,false),...[0,1,2].map(j=>set(selected(j),i===j)),copy(D('tabPosition'),pos(i)),copy(D('tabAlignment'),align(i)),copy(T('leader'),effLeader[i])];}
function refreshTabs(){const a=[copy(visible[0],exists(0)),copy(visible[2],exists(2)),copy(visible[1],exists(1)),copy(removedBase,T('clear72')),when(and(eq(T('base72'),true),eq(T('clear72'),false)),[set(visible[1],true)]),when(eq(T('base72'),false),[set(removedBase,false)]),set(origin,'Selecione uma parada')];
 for(let i=0;i<3;i++)a.push(copy(effLeader[i],T('leader'+i)));
 a.push(when(and(eq(exists(1),false),eq(T('base72'),true)),[set(pos(1),'72'),set(align(1),'Centro'),set(effLeader[1],'dot')]));
 for(let i=0;i<3;i++)a.push(when(eq(selection,String(i)),[set(origin,'Origem: definido neste estilo'),when(eq(exists(i),false),[set(origin,'Origem: estilo base')])]));
 a.push(set(empty,false),when(and(...visible.map(v=>eq(v,false))),[set(empty,true)]),set(room,true),set(full,false),when(and(...visible.map(v=>eq(v,true))),[set(room,false),set(full,true)]));
 for(let i=0;i<leaderKeys.length;i++)a.push(set(leaderVisible[i],false),when(eq(T('leader'),leaderKeys[i]),[set(leaderVisible[i],true)]));
 a.push(when(eq(T('leader'),'heavy'),[set(leaderVisible[4],true)]));
 const samples={none:'Introdução             1\nResultados            7\nConclusão             12',dot:'Introdução . . . . . . 1\nResultados . . . . . 7\nConclusão . . . . . 12',hyphen:'Introdução - - - - - 1\nResultados - - - - 7\nConclusão - - - - 12',middleDot:'Introdução · · · · · 1\nResultados · · · · 7\nConclusão · · · · 12',underscore:'Introdução ______ 1\nResultados _____ 7\nConclusão ______ 12'};
 for(const[k,v]of Object.entries(samples))a.push(when(eq(T('leader'),k),[set(preview,v)]));
 a.push(when(eq(T('leader'),'heavy'),[set(preview,samples.underscore)]));
 const patterns={none:'Sem preenchimento',dot:'. . . . . . .',hyphen:'– – – – –',middleDot:'· · · · · ·',underscore:'________',heavy:'________'};
 for(let i=0;i<3;i++)for(const[k,v]of Object.entries(patterns))a.push(when(eq(effLeader[i],k),[set(IT('rowSample'+i,'STRING',i===1?'. . . . . . .':'Sem preenchimento'),v)]));
 for(const v of ['Esquerda','Centro','Direita'])a.push(set(IT('align/'+v,'BOOLEAN',v==='Esquerda'),false),when(eq(D('tabAlignment'),v),[set(IT('align/'+v,'BOOLEAN',v==='Esquerda'),true)]));
 return a;}
function changedTabs(){return[...refreshTabs(),...changed(),set(D('meta/paragraphPending'),true)];}
function restoreRow(i){return[set(exists(i),false),...(i===1?[set(T('clear72'),false)]:[]),...noSelection()];}
function removeRow(i){return[set(exists(i),false),...(i===1?[set(T('clear72'),true)]:[]),...noSelection()];}
function clearAll(restore){return[...[0,1,2].map(i=>set(exists(i),false)),set(T('clear72'),!restore),...noSelection(),...changedTabs()];}
const controlValues=['0','18','36','36,5','72','108','144'];
function plain(parent,name,w,h){const n=figma.createFrame();parent.appendChild(n);n.name=name;n.fills=[];n.resize(w,h);n.clipsContent=false;created.push(n.id);return n;}
function pane(parent,name,w,h,theme){const n=plain(parent,'Grupo · '+name,w,h);const b=variant(sectionSet,{Tema:theme,Conteúdo:'Livre'}).createInstance();n.appendChild(b);b.resize(w,h);label(b,name);b.name='Contorno · '+name;mark(b);return n;}
function placeText(parent,value,x,y,w,theme,medium=false){const n=tx(parent,value,w,theme,medium);n.x=x;n.y=y;return n;}
async function button(parent,name,x,y,w,theme,actions,state='Normal',type='Secundário'){const n=variant(buttonSet,{Tema:theme,Tipo:type,Estado:state}).createInstance();parent.appendChild(n);n.resize(w,32);n.x=x;n.y=y;n.name=name;label(n,name);if(state==='Normal')await click(n,actions);else await n.setReactionsAsync([]);mark(n);return n;}
const roots=[['59:951','Claro',false],['59:2723','Escuro',false],['135:25494','Claro',true],['135:27570','Escuro',true]];
for(const[id,theme,compact]of roots){
 const root=await figma.getNodeByIdAsync(id);if(root.findOne(n=>n.name==='Tabulações · conteúdo revisado'))throw Error('Aba já atualizada');
 let viewport=root.children.find(n=>n.name.startsWith('Rolagem compacta'));
 if(viewport){for(const n of [...viewport.children]){removed.push(n.id);n.remove();}}
 else{for(const n of [...root.children].filter(n=>n.y>=144&&n.x<640&&!/^(Ação ·|Separador ·|Estado de aplicação)/.test(n.name))){removed.push(n.id);n.remove();}viewport=plain(root,'Rolagem · Tabulações',720,496);viewport.x=0;viewport.y=144;}
 viewport.clipsContent=true;viewport.overflowDirection='VERTICAL';
 const body=stack(viewport,'Tabulações · conteúdo revisado',compact?440:672);body.x=24;body.y=compact?16:0;body.itemSpacing=16;body.paddingBottom=16;
 let list,edit;
 if(compact){list=pane(body,'Paradas',440,272,theme);edit=pane(body,'Editar parada',440,304,theme);}
 else{const cols=row(body,'Lista e edição',672,16);cols.primaryAxisSizingMode='FIXED';cols.counterAxisSizingMode='AUTO';list=pane(cols,'Paradas',272,360,theme);edit=pane(cols,'Editar parada',384,360,theme);}
 for(let i=0;i<3;i++){
  const rowNode=plain(list,'Parada '+(i+1),list.width-24,48);rowNode.x=12;rowNode.y=48+i*56;rowNode.setBoundVariable('visible',visible[i]);
  const bg=variant(menuSet,{Tema:theme,Estado:'Normal'}).createInstance();rowNode.appendChild(bg);bg.resize(rowNode.width,48);label(bg,'');mark(bg);
  const value=placeText(rowNode,'',12,5,48,theme);value.setBoundVariable('characters',pos(i));placeText(rowNode,'pt',60,5,20,theme);
  const alignment=placeText(rowNode,'',88,5,rowNode.width-120,theme);alignment.setBoundVariable('characters',align(i));
  const check=placeText(rowNode,'✓',rowNode.width-24,5,16,theme);check.setBoundVariable('visible',selected(i));
  const pat=placeText(rowNode,'',12,25,rowNode.width-36,theme);pat.fontSize=11;pat.setBoundVariable('characters',effLeader[i]);pat.name='Preenchimento da parada · valor técnico';
  const sample=IT('rowSample'+i,'STRING',i===1?'. . . . . . .':'Sem preenchimento');pat.setBoundVariable('characters',sample);
  await click(rowNode,[...refreshTabs(),...selectRow(i),...refreshTabs()]);mark(rowNode);
 }
 const emptyLabel=placeText(list,'Nenhuma parada',24,68,list.width-48,theme);emptyLabel.setBoundVariable('visible',empty);
 const excluded=plain(list,'Exclusão da base · 72 pt',list.width-24,44);excluded.x=12;excluded.y=compact?220:276;excluded.setBoundVariable('visible',removedBase);
 const line=figma.createRectangle();excluded.appendChild(line);line.resize(excluded.width,1);line.fills=[paint('ui-border',theme)];created.push(line.id);
 placeText(excluded,'72 pt · removida',12,13,excluded.width-64,theme);const undo=await button(excluded,'↶',excluded.width-32,6,32,theme,[set(T('clear72'),false),...noSelection(),...changedTabs()]);undo.name='Restaurar a parada de72pt da base';
 const menu=await popup(root,theme,compact,'Tabulações · origem e ações',[{label:'Origem',actions:[]},{label:'Restaurar a parada selecionada da base',actions:[when(eq(has,true),[...[0,1,2].map(i=>when(eq(selection,String(i)),restoreRow(i))),...changedTabs()])]},{label:'Remover a parada selecionada',actions:[when(eq(has,true),[...[0,1,2].map(i=>when(eq(selection,String(i)),removeRow(i))),...changedTabs()])]},{label:'Restaurar todas do estilo base',actions:clearAll(true)},{label:'Remover todas as paradas',actions:clearAll(false)}],compact?128:368,300,344);
 menu.name='Overlay · Tabulações revisadas · Origem e ações · '+(compact?'Compacto · ':'')+theme;
 const mh=menu.findOne(n=>n.type==='INSTANCE'&&n.name==='Origem');mh.setProperties({Estado:'Indisponível'});mh.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',origin);await mh.setReactionsAsync([]);
 for(const name of ['Restaurar a parada selecionada da base','Remover a parada selecionada']){const item=menu.findOne(n=>n.type==='INSTANCE'&&n.name===name);item.setBoundVariable('visible',has);const disabled=item.clone();item.parent.insertChild(item.parent.children.indexOf(item)+1,disabled);disabled.setBoundVariable('visible',none);disabled.setProperties({Estado:'Indisponível'});await disabled.setReactionsAsync([]);mark(disabled);}
 await button(list,'⋯',list.width-44,6,32,theme,[...refreshTabs(),nav(menu.id)]);
 placeText(edit,'Posição',12,48,160,theme);
 const measure=variant(numSet,{Tema:theme,Estado:'Normal'}).createInstance();edit.appendChild(measure);measure.resize(96,32);measure.x=edit.width-108;measure.y=40;measure.name='Posição da parada';const mts=measure.findAllWithCriteria({types:['TEXT']});mts[0].setBoundVariable('characters',D('tabPosition'));mts[1].setBoundVariable('characters',null);mts[1].characters='pt';mark(measure);
 const pm=await popup(root,theme,compact,'Tabulações · Posição',controlValues.map(value=>({label:value,actions:[set(D('tabPosition'),value)]})),compact?216:368,300,248);pm.name='Overlay · Tabulações revisadas · Posição · '+(compact?'Compacto · ':'')+theme;await click(measure,[nav(pm.id)]);
 for(const[increase,dy]of [[true,0],[false,16]]){const hit=plain(edit,(increase?'Aumentar':'Diminuir')+' posição',20,16);hit.x=edit.width-32;hit.y=40+dy;const captured=IT('step/'+id+'/'+increase,'STRING','36'),a=[copy(captured,D('tabPosition'))];for(const[j,value]of controlValues.entries())a.push(when(eq(captured,value),[set(D('tabPosition'),controlValues[Math.min(controlValues.length-1,Math.max(0,j+(increase?1:-1)))]) ]));await click(hit,a);}
 placeText(edit,'Alinhamento',12,96,160,theme);
 // Reutiliza os três ícones existentes como instâncias vinculadas.
 const alignSet=await figma.getNodeByIdAsync('119:973');
 const alignmentSlot=plain(edit,'Alinhamento da parada',104,32);alignmentSlot.x=edit.width-116;alignmentSlot.y=88;
 for(const value of ['Esquerda','Centro','Direita']){const av=IT('align/'+value,'BOOLEAN',value==='Esquerda');const inst=variant(alignSet,{Tema:theme,Valor:value}).createInstance();alignmentSlot.appendChild(inst);inst.setBoundVariable('visible',av);for(const choice of ['Esquerda','Centro','Direita']){const target=inst.findOne(n=>n.name===choice)||inst.children.find((n,i)=>i===['Esquerda','Centro','Direita'].indexOf(choice));await click(target,[set(D('tabAlignment'),choice),...['Esquerda','Centro','Direita'].map(v=>set(IT('align/'+v,'BOOLEAN',v==='Esquerda'),v===choice))]);}mark(inst);}
 placeText(edit,'Preenchimento',12,144,160,theme);
 const leaders=plain(edit,'Preenchimento da parada',176,32);leaders.x=edit.width-188;leaders.y=136;
 for(const[key,idx]of leaderKeys.map((v,i)=>[v,i])){const inst=variant(leaderSet,{Tema:theme,Valor:key,Estado:'Normal'}).createInstance();leaders.appendChild(inst);inst.setBoundVariable('visible',leaderVisible[idx]);for(let j=0;j<leaderKeys.length;j++)await click(inst.findOne(n=>n.name===leaderNames[j]),[set(T('leader'),leaderKeys[j]),...refreshTabs()]);mark(inst);}
 const captures=[...refreshTabs(),set(found,false)],addActions=[...captures];
 const markSelected=i=>[set(selection,String(i)),set(has,true),set(none,false),...[0,1,2].map(j=>set(selected(j),i===j))];
 for(let i=0;i<3;i++)addActions.push(when(and(eq(visible[i],true),same(pos(i),D('tabPosition'))),[set(exists(i),true),copy(align(i),D('tabAlignment')),copy(T('leader'+i),T('leader')),set(found,true),...markSelected(i)]));
 for(let i=0;i<3;i++)addActions.push(when(and(eq(found,false),eq(visible[i],false)),[set(exists(i),true),copy(pos(i),D('tabPosition')),copy(align(i),D('tabAlignment')),copy(T('leader'+i),T('leader')),set(found,true),...markSelected(i)]));
 addActions.push(when(eq(found,true),changedTabs()));
 const bw=(edit.width-36)/2;
 const add=await button(edit,'Adicionar',12,192,bw,theme,addActions,'Normal','Primário');
 const updateActions=[set(found,false)];const taken=IT('positionTaken','BOOLEAN',false);
 for(let i=0;i<3;i++){const local=[set(taken,false)];for(let j=0;j<3;j++)if(i!==j)local.push(when(and(eq(visible[j],true),same(pos(j),D('tabPosition'))),[set(taken,true)]));local.push(when(eq(taken,true),[set(status,'Já existe uma parada nessa posição.')],[set(exists(i),true),...(i===1?[when(not(eq(D('tabPosition'),'72')),[set(T('clear72'),true)])]:[]),copy(pos(i),D('tabPosition')),copy(align(i),D('tabAlignment')),copy(T('leader'+i),T('leader')),set(found,true)]));updateActions.push(when(eq(selection,String(i)),local));}
 updateActions.push(when(eq(found,true),changedTabs()));
 const update=await button(edit,'Atualizar',24+bw,192,bw,theme,updateActions);update.setBoundVariable('visible',has);const ud=await button(edit,'Atualizar',24+bw,192,bw,theme,[],'Indisponível');ud.setBoundVariable('visible',none);
 const remove=await button(edit,'Remover parada',12,236,edit.width-24,theme,[...[0,1,2].map(i=>when(eq(selection,String(i)),removeRow(i))),...changedTabs()]);remove.setBoundVariable('visible',has);const rd=await button(edit,'Remover parada',12,236,edit.width-24,theme,[],'Indisponível');rd.setBoundVariable('visible',none);
 const compatibility=stack(body,'Compatibilidade de tabulações',body.width);compatibility.itemSpacing=8;
 const head=plain(compatibility,'Cabeçalho · compatibilidade',body.width,32);
 for(const[open,bound]of [[false,compatClosed],[true,compatOpen]]){const n=variant(accordionSet,{Tema:theme,Estado:open?'Expandido':'Recolhido'}).createInstance();head.appendChild(n);n.resize(body.width,32);label(n,'Compatibilidade preservada');n.setBoundVariable('visible',bound);await click(n,[set(compatOpen,!open),set(compatClosed,open)]);mark(n);}
 const details=stack(compatibility,'Metadados sem edição ativa',body.width);details.setBoundVariable('visible',compatOpen);details.itemSpacing=8;
 for(const name of ['Decimal','Barra','Numeração interna','Preenchimento pesado']){const r=row(details,name,body.width,12);r.primaryAxisSizingMode='FIXED';r.counterAxisSizingMode='AUTO';tx(r,name,body.width-168,theme);const n=variant(selectSet,{Tema:theme,Estado:'Indisponível'}).createInstance();r.appendChild(n);n.resize(156,32);label(n,'Não definido');mark(n);}
 const imported=tx(details,'144 pt · Decimal · Sublinhado',body.width,theme);imported.setBoundVariable('visible',byName.get('interface/specialTabs'));
 const leaf=root.children.find(n=>n.name==='Prévia · folha');if(!compact){leaf.x=744;leaf.y=202;leaf.resize(272,380);const split=root.children.find(n=>n.name==='Separador · prévia');split.x=720;const title=root.children.find(n=>n.name==='Prévia');title.x=744;title.y=160;mutated.push(split.id,title.id);}
 for(const n of [...leaf.children]){removed.push(n.id);n.remove();}
 const heading=tx(leaf,'Sumário',leaf.width-32,'Claro',true);heading.x=16;heading.y=24;heading.fontSize=16;heading.fills=[{type:'SOLID',color:{r:.12,g:.12,b:.12}}];
 const sample=tx(leaf,'',leaf.width-32,'Claro');sample.x=16;sample.y=80;sample.fontSize=14;sample.lineHeight={unit:'PIXELS',value:40};sample.setBoundVariable('characters',preview);sample.fills=[{type:'SOLID',color:{r:.12,g:.12,b:.12}}];
 records.push({root:id,theme,compact,viewport:viewport.id,body:body.id,list:list.id,editor:edit.id,menu:menu.id,leader:leaders.id,compatibility:compatibility.id,preview:leaf.id});mutated.push(root.id,viewport.id,leaf.id);
}
// Atualização visual por unidade de trabalho; aliases das linhas usam os mesmos dados efetivos.
const rowSamples={none:'Sem preenchimento',dot:'. . . . . . .',hyphen:'– – – – –',middleDot:'· · · · · ·',underscore:'________',heavy:'________'};
const sampleActions=[];for(let i=0;i<3;i++)for(const[key,value]of Object.entries(rowSamples))sampleActions.push(when(eq(effLeader[i],key),[set(IT('rowSample'+i,'STRING',''),value)]));
const syncAlign=['Esquerda','Centro','Direita'].flatMap(v=>[set(IT('align/'+v,'BOOLEAN',v==='Esquerda'),false),when(eq(D('tabAlignment'),v),[set(IT('align/'+v,'BOOLEAN',v==='Esquerda'),true)])]);
let commits=0,discards=0;
function patch(actions){const out=[];for(let a of actions||[]){if(a.type==='CONDITIONAL')a={...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:patch(b.actions)}))};out.push(a);const source=a.variableValue?.value?.id;if(a.type==='SET_VARIABLE'&&a.variableId===A('listLevel').id&&source===D('listLevel').id){for(const k of Object.keys(defaults))out.push(copy(A('tabsReview/'+k),T(k)));commits++;}if(a.type==='SET_VARIABLE'&&a.variableId===D('listLevel').id&&source===A('listLevel').id){for(const k of Object.keys(defaults))out.push(copy(T(k),A('tabsReview/'+k)));out.push(...noSelection(),...refreshTabs());discards++;}}return out;}
for(const id of ['138:11711','138:12111','138:13665','138:13959','138:11730','138:11751','138:12130','138:12151','138:13684','138:13705','138:13978','138:13999']){const n=await figma.getNodeByIdAsync(id);await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:flattenActions(patch(r.actions))})));mutated.push(n.id);}
for(const id of ['59:425','59:2201','135:24584','135:26660']){const root=await figma.getNodeByIdAsync(id),n=root.findOne(n=>n.name==='Novo estilo'&&n.type==='INSTANCE');const reset=Object.entries(defaults).map(([k,v])=>set(T(k),k==='base72'?false:v));await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:flattenActions([when(eq(dirty,false),reset),...(r.actions||[]),...noSelection(),...refreshTabs()])})));mutated.push(n.id);}

let typeCopies=0;
function patchType(actions){const out=[];for(let a of actions||[]){if(a.type==='CONDITIONAL')a={...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:patchType(b.actions)}))};out.push(a);if(a.type==='SET_VARIABLE'&&a.variableId===exists(0).id&&a.variableValue?.value===false){for(const[k,v]of Object.entries(defaults))out.push(set(T(k),k==='base72'?false:v));typeCopies++;}if(a.type==='SET_VARIABLE'&&a.variableId===exists(2).id&&a.variableValue?.value===false)out.push(...noSelection(),...refreshTabs());}return out;}
for(const id of ['128:6157','129:6205','135:31524','135:31593']){const n=await figma.getNodeByIdAsync(id);await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:flattenActions(patchType(r.actions))})));mutated.push(n.id);}
return{typeCopies,createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:[...new Set(mutated)],removedNodeIds:[...new Set(removed)],records,newKeys:Object.keys(defaults),confirmation:{commits,discards},prototypeRows:3,nativeRowsLimitInIntegration:64,baseFixture:'72pt/Centro/Pontos',implementationChanged:false};


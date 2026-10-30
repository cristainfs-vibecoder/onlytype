const root=rootFor('Fonte Recursos');
const list=root.children.find(n=>n.name==='Catálogo OpenType · rolagem');
const key=CATALOG_KEY;
const visible=ui('catalog/'+key,'BOOLEAN',key==='MinionRegular');
let content=list.children.find(n=>n.name==='Catálogo · '+key);
if(content)return {alreadyPresent:content.id,key};
content=figma.createAutoLayout('VERTICAL',{name:'Catálogo · '+key,itemSpacing:0});list.appendChild(content);content.x=0;content.y=0;content.resize(592,Math.max(320,DATA.features.length*52));content.primaryAxisSizingMode='FIXED';content.counterAxisSizingMode='FIXED';content.fills=[paint('ui-panel',theme)];content.setBoundVariable('visible',visible);created.push(content.id);
for(const feature of DATA.features){
 const tag=feature.tag,defaultOn=['liga','kern'].includes(tag),own=draft('feature/'+tag+'/own','BOOLEAN',false),origin=draft('feature/'+tag+'/origin','STRING','Herdado / padrão');
 const row=figma.createAutoLayout('HORIZONTAL',{name:feature.label+' · '+tag,itemSpacing:12,paddingLeft:12,paddingRight:8});content.appendChild(row);row.resize(592,52);row.counterAxisAlignItems='CENTER';row.fills=[];created.push(row.id);
 const label=text(row,feature.label,0,0,420,'body',theme);label.layoutSizingHorizontal='FILL';
 if(feature.options.length>1){
  const value=draft('feature/'+tag+'/value','STRING','Herdado / padrão');
  const field=select(row,'Herdado / padrão',0,0,164,theme);bindText(field,value);
  const menu=await overlay('Recurso '+DATA.family+' '+key+' '+tag,280,184,336,[{label:'Herdado / padrão',actions:[set(value,'Herdado / padrão'),set(own,false),set(origin,'Herdado / padrão'),...changed()]},...feature.options.map(o=>({label:o.name,actions:[set(value,o.name),set(own,true),set(origin,'Definido neste estilo'),...changed()]})),{label:'Desativado',actions:[set(value,'Desativado'),set(own,true),set(origin,'Definido neste estilo'),...changed()]}]);
  await react(field,[when(alias(D('linked')),[set(status,'Os recursos do estilo vinculado são preservados')],[nav(menu.id,'OVERLAY')])]);
 }else{
  const on=draft('feature/'+tag+'/on','BOOLEAN',defaultOn),off=draft('feature/'+tag+'/off','BOOLEAN',!defaultOn);
  const slot=figma.createAutoLayout('HORIZONTAL',{name:'Alternar '+feature.label});row.appendChild(slot);slot.resize(32,32);slot.primaryAxisSizingMode='FIXED';slot.counterAxisSizingMode='FIXED';slot.fills=[];created.push(slot.id);
  const yes=instance(slot,'toggle',feature.label+' ativado',0,7,31,theme,{Valor:'Ligado',Estado:'Normal'});yes.layoutPositioning='ABSOLUTE';yes.y=7;yes.setBoundVariable('visible',on);
  const no=instance(slot,'toggle',feature.label+' desativado',0,7,31,theme,{Valor:'Desligado',Estado:'Normal'});no.layoutPositioning='ABSOLUTE';no.y=7;no.setBoundVariable('visible',off);
  const flip={type:'SET_VARIABLE',variableId:on.id,variableValue:{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[alias(on)]}}};
  const inverse={type:'SET_VARIABLE',variableId:off.id,variableValue:{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[alias(on)]}}};
  const effects=[flip,inverse,set(own,true),set(origin,'Definido neste estilo'),...changed()];
  const pair={onum:'lnum',lnum:'onum',pnum:'tnum',tnum:'pnum',smcp:'pcap',pcap:'smcp',c2sc:'c2pc',c2pc:'c2sc'}[tag];
  const actions=[when(alias(D('linked')),[set(status,'Os recursos do estilo vinculado são preservados')],effects)];
  if(pair){const pairOn=draft('feature/'+pair+'/on','BOOLEAN',false),pairOff=draft('feature/'+pair+'/off','BOOLEAN',true);actions.push(when({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[alias(D('linked'))]}},alias(on)]}},[set(pairOn,false),set(pairOff,true),set(draft('feature/'+pair+'/own','BOOLEAN',false),true),set(draft('feature/'+pair+'/origin','STRING','Herdado / padrão'),'Definido neste estilo')],[]));}
  await react(yes,actions);await react(no,actions);
 }
 const more=button(row,'⋯',0,0,32,theme);more.name='Origem · '+feature.label;
 const reset=[set(own,false),set(origin,'Herdado / padrão'),...changed()];
 if(feature.options.length>1)reset.push(set(draft('feature/'+tag+'/value','STRING','Herdado / padrão'),'Herdado / padrão'));else reset.push(set(draft('feature/'+tag+'/on','BOOLEAN',defaultOn),defaultOn),set(draft('feature/'+tag+'/off','BOOLEAN',!defaultOn),!defaultOn));
 const originMenu=await overlay('Origem '+DATA.family+' '+key+' '+tag,280,184,336,[{label:feature.label,disabled:true},{label:'Herdar este recurso',actions:reset}]);
 const textOrigin=text(originMenu.children.find(n=>n.name.startsWith('Menu ·')), 'Herdado / padrão',0,0,312,'body',theme);bindText(textOrigin,origin);textOrigin.fills=[paint('ui-text-muted',theme)];originMenu.children.find(n=>n.name.startsWith('Menu ·')).resize(336,108);
 await react(more,[when(alias(D('linked')),[set(status,'Os recursos do estilo vinculado são preservados')],[nav(originMenu.id,'OVERLAY')])]);
 controls.push({nodeId:row.id,key:'fontFeature/'+DATA.family+'/'+tag,kind:feature.options.length>1?'enumeratedFeature':'binaryFeature'});
}
if(!DATA.features.length){text(content,'A fonte não informa recursos OpenType adicionais.',16,24,544,'body',theme);}
return {createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),implicitInstanceProjectionCount:created.filter(id=>id.startsWith('I')).length,mutatedNodeIds:[...new Set(mutated)],controls,catalog:{id:content.id,key,family:DATA.family,face:DATA.postscript,count:DATA.features.length}};

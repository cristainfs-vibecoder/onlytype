// Somente Figma: preenchimentos de tabulação com escolhas diretas.
const page=await figma.getNodeByIdAsync('3:111');await figma.setCurrentPageAsync(page);
await figma.loadFontAsync({family:'Inter',style:'Regular'});
const vars=await figma.variables.getLocalVariablesAsync(),buttons=await figma.getNodeByIdAsync('5:87');
if(page.children.some(n=>n.name==='ONLYOFFICE / Preenchimento de tabulação'))throw Error('Componente já criado');
function paint(name,theme){const v=vars.find(v=>v.name===name&&v.variableCollectionId===(theme==='Claro'?'VariableCollectionId:3:3':'VariableCollectionId:3:37'));let x=Object.values(v.valuesByMode)[0];while(x?.type==='VARIABLE_ALIAS')x=Object.values(vars.find(q=>q.id===x.id).valuesByMode)[0];return figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:x.r,g:x.g,b:x.b},opacity:x.a??1},'color',v);}
const choices=[['none','Sem preenchimento'],['dot','Pontos'],['hyphen','Hífens'],['middleDot','Ponto médio'],['underscore','Sublinhado']],components=[];
for(const state of ['Normal','Indisponível'])for(const[value,title]of choices)for(const theme of ['Claro','Escuro']){
 const c=figma.createComponent();page.appendChild(c);c.name='Tema='+theme+', Valor='+value+', Estado='+state;c.resize(176,32);c.fills=[];
 for(const[i,[key,name]]of choices.entries()){
  const cell=figma.createFrame();c.appendChild(cell);cell.name=name;cell.resize(32,32);cell.x=i*36;cell.fills=[];
  const b=buttons.children.find(n=>n.variantProperties.Tema===theme&&n.variantProperties.Tipo===(key===value?'Primário':'Secundário')&&n.variantProperties.Estado===state).createInstance();cell.appendChild(b);b.resize(32,32);const prop=Object.keys(b.componentProperties).find(k=>b.componentProperties[k].type==='TEXT');b.setProperties({[prop]:''});
  const path=key==='none'?'<circle cx="8" cy="8" r="5"/><path d="m3.5 12.5 9-9"/>':key==='dot'?'<path d="M3 12h.1M8 12h.1M13 12h.1"/>':key==='middleDot'?'<path d="M3 8h.1M8 8h.1M13 8h.1"/>':key==='hyphen'?'<path d="M1.5 8h3M6.5 8h3M11.5 8h3"/>':'<path d="M1.5 12.5h13"/>';
  const svg=figma.createNodeFromSvg('<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><g stroke="#000" stroke-width="'+(key==='dot'||key==='middleDot'?2.2:1.25)+'" stroke-linecap="round">'+path+'</g></svg>');cell.appendChild(svg);svg.name='Ícone · '+name;svg.x=8;svg.y=7;
  const ink=paint(key===value?'ui-on-accent':'ui-text',theme);for(const n of svg.findAll(n=>'strokes'in n&&n.strokes.length))n.strokes=[ink];if(state==='Indisponível')svg.opacity=.45;
  if(key===value){const n=figma.createRectangle();cell.appendChild(n);n.name='Indicador selecionado';n.x=6;n.y=28;n.resize(20,2);n.fills=[ink];if(state==='Indisponível')n.opacity=.45;}
 }
 components.push(c);
}
const set=figma.combineAsVariants(components,page);set.name='ONLYOFFICE / Preenchimento de tabulação';set.x=0;set.y=Math.max(...page.children.filter(n=>n!==set).map(n=>n.y+n.height))+100;
components.forEach((c,i)=>{c.x=i%2*224;c.y=Math.floor(i/2)*56;});set.resize(448,560);
set.description='Cinco decisões visuais do preenchimento (leader) de uma parada: nenhum, pontos, hífens, ponto médio e sublinhado.20variantes, dois temas e normal/indisponível. Botões32×32/gap4; selecionado tem indicador além da cor. Cada ação exige tooltip por ponteiro/foco e nome acessível. Heavy importado usa o mesmo glifo nativo de Underscore: preservar seu valor quando não editado, sem prometer traço de espessura diferente. Mudar preenchimento afeta somente a parada em edição; origem/reset ficam no ⋯. Não confundir líder com tipo/alinhamento da parada.';
return{component:set.id,createdNodeIds:[set.id,...set.findAll(()=>true).map(n=>n.id)],variants:components.map(c=>({id:c.id,properties:c.variantProperties,width:c.width,height:c.height}))};


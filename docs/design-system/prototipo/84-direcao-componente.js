// Autoria apenas no Figma. Novo grupo de duas ações; reutiliza os botões e tokens existentes.
const page=await figma.getNodeByIdAsync('3:111');await figma.setCurrentPageAsync(page);
await figma.loadFontAsync({family:'Inter',style:'Regular'});await figma.loadFontAsync({family:'Inter',style:'Medium'});
if(page.children.some(n=>n.name==='ONLYOFFICE / Direção do parágrafo'))throw Error('Componente já criado; inspecionar antes de repetir.');
const vars=await figma.variables.getLocalVariablesAsync(),created=[],mutated=[];
function paint(name,theme){const v=vars.find(v=>v.name===name&&v.variableCollectionId===(theme==='Claro'?'VariableCollectionId:3:3':'VariableCollectionId:3:37'));let x=Object.values(v.valuesByMode)[0];while(x?.type==='VARIABLE_ALIAS')x=Object.values(vars.find(q=>q.id===x.id).valuesByMode)[0];return figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:x.r,g:x.g,b:x.b},opacity:x.a??1},'color',v);}
const buttons=await figma.getNodeByIdAsync('5:87');function variant(set,p){return set.children.find(n=>Object.entries(p).every(([k,v])=>n.variantProperties[k]===v));}function label(n,text){const k=Object.keys(n.componentProperties).find(k=>n.componentProperties[k].type==='TEXT');if(k)n.setProperties({[k]:text});}
const components=[];let index=0;
for(const state of ['Normal','Indisponível'])for(const value of ['LTR','RTL'])for(const theme of ['Claro','Escuro']){
 const c=figma.createComponent();page.appendChild(c);c.name='Tema='+theme+', Valor='+value+', Estado='+state;c.resize(68,32);c.fills=[];
 for(const[direction,x,name,path]of [['LTR',0,'Esquerda para direita','M2.5 3.5h7M2.5 6.5h4M3 11.5h10m-3-3 3 3-3 3'],['RTL',36,'Direita para esquerda','M6.5 3.5h7M9.5 6.5h4M13 11.5H3m3-3-3 3 3 3']]){
  const cell=figma.createFrame();c.appendChild(cell);cell.name=name;cell.x=x;cell.resize(32,32);cell.fills=[];cell.clipsContent=false;
  const b=variant(buttons,{Tema:theme,Tipo:direction===value?'Primário':'Secundário',Estado:state}).createInstance();cell.appendChild(b);b.resize(32,32);label(b,'');b.name='Botão · '+name;
  const svg=figma.createNodeFromSvg('<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="'+path+'" stroke="#000" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>');cell.appendChild(svg);svg.name='Ícone · '+name;svg.x=8;svg.y=7;const ink=paint(direction===value?'ui-on-accent':'ui-text',theme);for(const n of svg.findAll(n=>'strokes'in n&&n.strokes.length))n.strokes=[ink];if(state==='Indisponível')svg.opacity=.45;
  if(direction===value){const line=figma.createRectangle();cell.appendChild(line);line.name='Indicador selecionado · além da cor';line.x=6;line.y=28;line.resize(20,2);line.fills=[ink];if(state==='Indisponível')line.opacity=.45;}
 }
 components.push(c);index++;
}
const y=Math.max(...page.children.filter(n=>!components.includes(n)).map(n=>n.y+n.height))+100;
const set=figma.combineAsVariants(components,page);set.name='ONLYOFFICE / Direção do parágrafo';set.x=0;set.y=y;for(const[i,c]of components.entries()){c.x=(i%2)*160;c.y=Math.floor(i/2)*72;}set.resize(328,280);
set.description='Direção nativa do parágrafo (CParaPr.Bidi): LTR/RTL, nos dois temas e estados Normal/Indisponível. Reutiliza os botões da biblioteca e ícones vetoriais editáveis. Contorno e indicador inferior distinguem seleção além da cor. Cada ação deve ter nome acessível e tooltip por ponteiro/foco: Esquerda para direita / Direita para esquerda. Mostrar valor efetivo; origem e retorno à base ficam no menu contextual. Não usar este controle como equivalente a TextPr.RTL ou ao alinhamento horizontal.';
const number=await figma.getNodeByIdAsync('5:137');number.description=number.description+' Unidade e quantidade podem usar valores independentes por contexto (pt, cm, múltiplo, lin). Em Parágrafo, o menu do grupo troca pontos/linhas nos mesmos campos; Auto desabilita a edição sem apagar a medida. Não duplicar steppers por unidade.';mutated.push(number.id);
created.push(set.id,...set.findAll(()=>true).map(n=>n.id));const sets=page.findAll(n=>n.type==='COMPONENT_SET');
return{createdNodeIds:created,mutatedNodeIds:mutated,component:set.id,variants:components.map(c=>({id:c.id,properties:c.variantProperties,width:c.width,height:c.height})),library:{sets:sets.length,variants:sets.reduce((sum,n)=>sum+n.children.length,0)}};

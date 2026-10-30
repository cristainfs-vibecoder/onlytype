
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('3:112'));await figma.loadFontAsync({family:'Inter',style:'Medium'});
const p=figma.currentPage,board=figma.createFrame();p.appendChild(board);board.name='Fundo · janela fixa · Claro e Escuro';board.x=0;board.y=Math.max(...p.children.filter(n=>n.id!==board.id).map(n=>n.y+n.height))+80;board.resize(2192,800);board.fills=[{type:'SOLID',color:{r:.96,g:.96,b:.96}}];
const title=figma.createText();board.appendChild(title);title.fontName={family:'Inter',style:'Medium'};title.fontSize=16;title.characters='Fundo · composição1040×704';title.x=24;title.y=24;
const out=[];for(const[i,id]of ['59:1169','59:2930'].entries()){
 const src=await figma.getNodeByIdAsync(id),clone=src.clone();board.appendChild(clone);clone.name='Exemplo fixo · Fundo · '+(i?'Escuro':'Claro');clone.x=24+i*1104;clone.y=72;
 const borders=clone.findOne(n=>n.name==='Painel · Bordas'),fill=clone.findOne(n=>n.name==='Painel · Fundo');borders.setBoundVariable('visible',null);borders.visible=false;fill.setBoundVariable('visible',null);fill.visible=true;
 for(const n of clone.findAllWithCriteria({types:['INSTANCE']}).filter(n=>n.name==='Subaba · Bordas'||n.name==='Subaba · Fundo'))n.setProperties({Selecionada:n.name==='Subaba · Fundo'?'Sim':'Não'});
 out.push({id:clone.id,size:[clone.width,clone.height],theme:i?'Escuro':'Claro',densityCells:fill.findAll(n=>n.name.startsWith('Densidade · ')).length});
}
return {examplesBoard:board.id,screens:out,canonical:['59:1169','59:2930'],appChanged:false};


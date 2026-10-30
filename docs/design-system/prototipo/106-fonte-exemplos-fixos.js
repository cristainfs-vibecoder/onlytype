
if(page.children.some(n=>n.name==='Fonte · Escritas · janela fixa · revisão'))throw Error('Exemplo fixo já existe');
const board=figma.createFrame();page.appendChild(board);board.name='Fonte · Escritas · janela fixa · revisão';board.resize(2128,752);board.fills=[];board.x=0;board.y=6282;created.push(board.id);
const basicVar=byName.get('interface/fontScripts/basic'),scriptVar=byName.get('interface/fontScripts/scripts'),screens=[];
for(const[id,theme,x]of [['47:3','Claro',0],['59:1795','Escuro',1088]]){
 const title=tx(board,'Fonte por escrita · '+theme+' · 1040 × 704',1040,theme);title.x=x;title.y=0;title.fontSize=18;
 const source=await figma.getNodeByIdAsync(id),screen=source.clone();board.appendChild(screen);screen.name='Exemplo fixo · Fonte Escritas · '+theme;screen.x=x;screen.y=40;
 for(const n of[screen,...screen.findAll(()=>true)]){
  if('reactions'in n&&n.reactions.length)await n.setReactionsAsync([]);
  const v=n.boundVariables?.visible?.id;
  if(v===basicVar.id||v===scriptVar.id){n.setBoundVariable('visible',null);n.visible=v===scriptVar.id;}
 }
 mark(screen);screens.push({id:screen.id,theme,width:screen.width,height:screen.height,source:id});
}
return{createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:[],frame:board.id,screens,scope:'Somente janela fixa1040×704'};

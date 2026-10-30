
const output=[];
for(const[rootId,theme,rightId,summaryId]of[['59:1169','Claro','390:17558','390:17559'],['59:2930','Escuro','390:17942','390:17943']]){
 const root=await figma.getNodeByIdAsync(rootId),right=await figma.getNodeByIdAsync(rightId),summary=await figma.getNodeByIdAsync(summaryId);
 const title=right.children.find(n=>n.type==='TEXT'&&n.boundVariables.characters?.id===sideTitle.id);if(!title)throw Error('Cabeçalho já alterado; inspecionar');title.remove();
 const target=variant(selectSet,{Tema:theme,Estado:'Normal'}).createInstance();right.appendChild(target);target.name='Lado em edição · sem alternar presença';target.x=12;target.y=8;target.resize(208,32);target.findAllWithCriteria({types:['TEXT']})[0].setBoundVariable('characters',sideTitle);
 function pick(side){const prefix='border/'+side+'/';return[set(D('borderSide'),side),copy(D('borderStroke'),D(prefix+'stroke')),copy(D('borderWidth'),D(prefix+'width')),copy(D('borderSpace'),D(prefix+'space')),copy(D('borderColor'),D(prefix+'color')),copy(byName.get('interface/selectedBorderPaint'),D(prefix+'paint')),...refreshOrigin()];}
 const menu=await popup(root,theme,false,'Lado em edição',sides.map(side=>({label:side,actions:pick(side)})),336,232,280);menu.name='Overlay · Escolher lado sem alterar bordas · '+theme;menu.x=146000+(theme==='Escuro'?1200:0);menu.y=0;await click(target,[...refreshOrigin(),nav(menu.id)]);
 const field=summary.children.find(n=>n.type==='INSTANCE'&&n.name==='Fundo');field.x=96;field.resize(172,32);const labelText=tx(summary,'Cor base',72,theme);labelText.x=12;labelText.y=48;
 output.push({root:rootId,target:target.id,menu:menu.id,selectionMutatesStyle:false});
}
return {screens:output,appChanged:false};


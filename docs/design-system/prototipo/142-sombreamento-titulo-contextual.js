
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('3:111'));figma.skipInvisibleInstanceChildren=false;
const component=await figma.getNodeByIdAsync('390:17157');
let titleKey=Object.keys(component.componentPropertyDefinitions).find(k=>k.startsWith('Título#'));
if(!titleKey)titleKey=component.addComponentProperty('Título','TEXT','Fundo do parágrafo');
const updated=[];
for(const master of component.children){const title=master.children.find(n=>n.type==='TEXT'&&n.name==='Fundo do parágrafo');if(!title)throw Error('Conferir título do master '+master.id);title.componentPropertyReferences={...title.componentPropertyReferences,characters:titleKey};updated.push(master.id);}
component.description='Editor reutilizável de Shd: duas cores independentes e25densidades, com origem/reset do objeto inteiro. Título exposto para Parágrafo, Caractere e Marcador; preservar o contexto do dono. Tema×Cor/Nenhum,592×416. Não promete texturas: GetSimpleColor reduz as tramas à mistura uniforme. Opacidade exige contrato próprio por consumidor/persistência.';
return{component:component.id,titleProperty:titleKey,masters:updated,defaultsPreserved:true,appChanged:false};


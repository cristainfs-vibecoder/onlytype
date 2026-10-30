// Executado incrementalmente na sessão Figma indicada em estado.json.
// Autoria do artefato; não é código do aplicativo.
const page=await figma.getNodeByIdAsync('3:111');
await figma.setCurrentPageAsync(page);
figma.skipInvisibleInstanceChildren=false;
const set=await figma.getNodeByIdAsync('7:94');
const definitions=set.componentPropertyDefinitions;
const valueKey=Object.keys(definitions).find(k=>k.startsWith('Exibir valor#'))||set.addComponentProperty('Exibir valor','BOOLEAN',true);
const arrowKey=Object.keys(definitions).find(k=>k.startsWith('Exibir seta#'))||set.addComponentProperty('Exibir seta','BOOLEAN',true);
for(const variant of set.children){
  for(const n of variant.children){
    if(n.type==='TEXT')n.componentPropertyReferences={...n.componentPropertyReferences,visible:valueKey};
    if(n.type==='INSTANCE')n.componentPropertyReferences={...n.componentPropertyReferences,visible:arrowKey};
  }
}
set.description='Cor: campo com valor e seta visíveis. Paleta direta: Exibir valor e Exibir seta desativados, 32×32, amostra centralizada; nome da cor por ponteiro/foco. Estados Automática e Personalizada nos dois temas.';
return {componentSet:set.id,variants:set.children.length,properties:{valueKey,arrowKey}};

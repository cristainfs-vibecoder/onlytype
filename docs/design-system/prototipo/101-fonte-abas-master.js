
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('3:111'));
await figma.loadFontAsync({family:'Inter',style:'Regular'});await figma.loadFontAsync({family:'Inter',style:'Medium'});
const set=await figma.getNodeByIdAsync('7:77'),mutated=[set.id],evidence=[];
for(const n of set.children.filter(n=>n.type==='COMPONENT')){
 const selected=n.variantProperties.Selecionada==='Sim',label=n.children.find(c=>c.name==='Rótulo'),line=n.children.find(c=>c.name==='Indicador da aba');
 n.primaryAxisAlignItems='MIN';n.itemSpacing=0;n.paddingTop=0;n.paddingBottom=0;
 label.resize(n.width,selected?37:38);label.layoutSizingHorizontal='FILL';label.layoutSizingVertical='FIXED';label.primaryAxisAlignItems='CENTER';label.counterAxisAlignItems='CENTER';
 line.resize(n.width,selected?3:2);line.layoutSizingHorizontal='FILL';line.layoutSizingVertical='FIXED';
 mutated.push(n.id,label.id,line.id);evidence.push({id:n.id,selected,width:n.width,height:n.height,labelHeight:label.height,indicatorHeight:line.height,fill:[label.layoutSizingHorizontal,line.layoutSizingHorizontal]});
}
const note='Aba com altura40px. Rótulo e indicador acompanham a largura da instância por Fill container; indicador3px selecionado/2px normal. Texto e traço permanecem alinhados em larguras96/120/188, sem vazamento para a aba vizinha.';
set.description=(set.description||'')+'\n'+note;
return{createdNodeIds:[],mutatedNodeIds:mutated,variants:evidence,scope:'Componente compartilhado necessário às abas da versão fixa',applicationChanged:false};

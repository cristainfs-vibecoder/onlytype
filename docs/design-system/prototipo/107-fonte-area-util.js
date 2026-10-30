
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));
const mutated=[],fonts=new Map();
for(const [rootId,viewportId]of [['47:3','327:15125'],['59:1795','327:16633'],['340:3314',null],['340:3970',null]]){
 const root=await figma.getNodeByIdAsync(rootId),view=viewportId?await figma.getNodeByIdAsync(viewportId):root.children.find(n=>n.name==='Rolagem · Fonte');
 view.resize(640,448);mutated.push(view.id);
 const p=root.children.find(n=>n.name==='Prévia · folha');for(const t of p.findAllWithCriteria({types:['TEXT']}))for(const s of t.getStyledTextSegments(['fontName']))fonts.set(s.fontName.family+'|'+s.fontName.style,s.fontName);
}
for(const font of fonts.values())await figma.loadFontAsync(font);
return{createdNodeIds:[],mutatedNodeIds:mutated,viewport:{width:640,height:448,endY:632,bottomGap:8},loadedFonts:[...fonts.values()]};

await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('3:111'));
const mutated=[];const set=await figma.getNodeByIdAsync('349:1629');
for(let i=0;i<set.children.length;i++){const n=set.children[i];n.resize(340,342);n.primaryAxisSizingMode='AUTO';n.layoutSizingVertical='HUG';n.x=(i%2)*364;n.y=Math.floor(i/2)*366;mutated.push(n.id);}
set.resize(704,708);mutated.push(set.id);
return{createdNodeIds:[],mutatedNodeIds:mutated,variants:set.children.map(n=>({id:n.id,w:n.width,h:n.height,layout:n.primaryAxisSizingMode,last:n.children.at(-1).y+n.children.at(-1).height})),sets:figma.currentPage.findAllWithCriteria({types:['COMPONENT_SET']}).length,variantsTotal:figma.currentPage.findAllWithCriteria({types:['COMPONENT_SET']}).reduce((a,n)=>a+n.children.length,0)};
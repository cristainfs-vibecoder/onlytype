
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));
const mutated=[];
for(const [id,bodyId]of [['47:3','327:15126'],['59:1795','327:16634']]){
 const root=await figma.getNodeByIdAsync(id),body=await figma.getNodeByIdAsync(bodyId);
 for(const n of [...root.children].filter(n=>n.name.startsWith('Separador ·')&&n.x>=24&&n.x<640&&n.y>176&&n.y<624)){
  const x=n.x,y=n.y;body.appendChild(n);n.x=x;n.y=y-176;mutated.push(n.id);
 }
}
return{createdNodeIds:[],mutatedNodeIds:mutated,scope:'Separadores do Básico acompanham a visibilidade da subaba'};


await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));
const vars=await figma.variables.getLocalVariablesAsync(),vmap=new Map(vars.map(v=>[v.name,v]));
const tabIds=['Formatação','Escritas','Recursos'].map(t=>vmap.get('interface/numbering/advanced/tab/'+t).id);
const rows=[],created=[];
for(const [rootId,buttonId,groupId]of [['59:1406','223:12578','241:12365'],['59:3157','223:11989','241:13211'],['135:25730','223:13075','241:13978'],['135:27806','223:13570','241:14662']]){
 const b=await figma.getNodeByIdAsync(buttonId),g=await figma.getNodeByIdAsync(groupId),parent=g.parent;
 let anchor=parent.children.find(n=>n.name==='Âncora · fonte avançada');
 if(!anchor){anchor=figma.createFrame();parent.appendChild(anchor);anchor.name='Âncora · fonte avançada';anchor.resize(1,1);anchor.layoutPositioning='ABSOLUTE';anchor.x=0;anchor.y=parent.children[0].height+12;anchor.fills=[];created.push(anchor.id);}
 const rx=b.reactions.map(r=>({trigger:r.trigger,actions:(r.actions||[]).filter(a=>a.navigation!=='SCROLL_TO').map(a=>a.type==='SET_VARIABLE'&&tabIds.includes(a.variableId)?{...a,variableValue:{type:'BOOLEAN',resolvedType:'BOOLEAN',value:a.variableId===tabIds[0]}}:a)}));
 rx[0].actions.push({type:'NODE',destinationId:anchor.id,navigation:'SCROLL_TO',transition:{type:'SCROLL_ANIMATE',easing:{type:'EASE_OUT'},duration:0.2}});
 await b.setReactionsAsync(rx);rows.push({rootId,buttonId,groupId,anchorId:anchor.id,openingTab:'Formatação',scrollTarget:b.reactions[0].actions.at(-1).destinationId});
}
return {createdNodeIds:created,mutatedNodeIds:rows.map(r=>r.buttonId),rows};

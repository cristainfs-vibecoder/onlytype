
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));
const vs=await figma.variables.getLocalVariablesAsync(),opacity=vs.find(v=>v.name==='rascunho/shadingReview/opacity'),show=vs.find(v=>v.name==='interface/borderReview/showFill'),mode=Object.keys(show.valuesByMode)[0],old=show.valuesByMode[mode];show.setValueForMode(mode,true);
let writes=0;function fix(as){return(as||[]).map(a=>{if(a.type==='CONDITIONAL')return{...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:fix(b.actions)}))};if(a.type==='SET_VARIABLE'&&a.variableId===opacity.id&&a.variableValue.type==='FLOAT'&&a.variableValue.value>0&&a.variableValue.value<=1){writes++;return{...a,variableValue:{...a.variableValue,value:a.variableValue.value*100}};}return a;});}
const output=[];for(const id of ['390:17571','390:17955']){const editor=await figma.getNodeByIdAsync(id);const nodes=editor.findAll(n=>n.name.startsWith('Densidade · '));if(nodes.length!==25)throw Error('Esperadas25 células visíveis para a autoria; encontradas '+nodes.length);for(const n of nodes)await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:fix(r.actions)})));output.push({id,cells:nodes.length});}
show.setValueForMode(mode,old);return{editors:output,writes,unit:'Variável numérica de opacidade do Figma usa0–100; getter do nó usa0–1',appChanged:false};


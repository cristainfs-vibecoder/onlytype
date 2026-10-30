
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));
const vs=await figma.variables.getLocalVariablesAsync(),map=new Map(vs.map(v=>[v.name,v])),c=await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:46:880');
const values=[0,5,10,12,15,20,25,30,35,37,40,45,50,55,60,62,65,70,75,80,85,87,90,95,100],colors={};
for(const value of values){const name='interface/borderReview/densityPaint/'+value;let v=map.get(name);if(!v){v=figma.variables.createVariable(name,c,'COLOR');v.hiddenFromPublishing=true;const g=1-value/100;v.setValueForMode(c.defaultModeId,{r:g,g,b:g,a:1});}colors[value]=v;}
function bind(root){let count=0;for(const value of values){const cell=root.findOne(n=>n.name==='Densidade · '+value);if(!cell)continue;const sample=cell.findOne(n=>n.name==='Amostra · valor do documento');if(!sample)throw Error('Amostra não encontrada');sample.fills=[figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:0,g:0,b:0}},'color',colors[value])];count++;}return count;}
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('3:111'));figma.skipInvisibleInstanceChildren=false;const setNode=await figma.getNodeByIdAsync('390:17157'),masters=[];for(const m of setNode.children)masters.push({id:m.id,count:bind(m)});
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));const show=map.get('interface/borderReview/showFill'),mode=Object.keys(show.valuesByMode)[0],old=show.valuesByMode[mode];show.setValueForMode(mode,true);const instances=[];for(const id of['390:17571','390:17955']){const n=await figma.getNodeByIdAsync(id);instances.push({id,count:bind(n)});}show.setValueForMode(mode,old);
return{masters,instances,nativeColorBindings:true,appChanged:false};


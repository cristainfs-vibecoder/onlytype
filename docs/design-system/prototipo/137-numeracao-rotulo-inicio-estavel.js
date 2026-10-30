
const vs=await figma.variables.getLocalVariablesAsync(),m=new Map(vs.map(v=>[v.name,v])),c=await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:46:880');
let label=m.get('interface/numbering/instanceStart/label');if(!label){label=figma.variables.createVariable('interface/numbering/instanceStart/label',c,'STRING');label.hiddenFromPublishing=true;label.setValueForMode(c.defaultModeId,'Início próprio nesta lista');}
async function bind(n){const key=Object.keys(n.componentProperties).find(k=>n.componentProperties[k].type==='TEXT');n.setProperties({[key]:{type:'VARIABLE_ALIAS',id:label.id}});}
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('3:111'));figma.skipInvisibleInstanceChildren=false;
const set=await figma.getNodeByIdAsync('423:17845');for(const master of set.children)await bind(master.findOne(n=>n.name==='Início próprio nesta lista'));
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));const out=[];
for(const id of['423:18497','423:19213']){const n=await figma.getNodeByIdAsync(id);await bind(n.findOne(n=>n.name==='Início próprio nesta lista'));out.push(id);}
return{masters:8,instances:out,stableTextPropertyBinding:true,appChanged:false};


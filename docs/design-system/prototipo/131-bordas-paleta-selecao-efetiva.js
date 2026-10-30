
await figma.setCurrentPageAsync(await figma.getNodeByIdAsync('47:2'));figma.skipInvisibleInstanceChildren=false;
const vars=await figma.variables.getLocalVariablesAsync(),m=new Map(vars.map(v=>[v.name,v]));
const d=k=>m.get('rascunho/'+k),u=k=>m.get('interface/borderReview/'+k);
function val(v){return{type:'VARIABLE_ALIAS',resolvedType:v.resolvedType,value:{type:'VARIABLE_ALIAS',id:v.id}};}
function datum(x){return{type:'STRING',resolvedType:'STRING',value:x};}
function set(v,x){return{type:'SET_VARIABLE',variableId:v.id,variableValue:datum(x)};}
function eq(v,x){return{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'EQUALS',expressionArguments:[val(v),datum(x)]}};}
function when(condition,actions){return{type:'CONDITIONAL',conditionalBlocks:[{condition,actions}]};}
const roles=['bg1','tx1','bg2','tx2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink','dk1','dk2','lt1','lt2'];
const colors=['#333333','#1D4ED8','#A51B1B','#2E7D32','#FFFF00','#FFFFFF','#ED7D31','#954F72'];
function refresh(key){const theme=u('palette/'+key+'/theme'),value=key==='border'?d('borderColor'):key==='base'?d('paragraphFill'):d('shadingReview/foreground');const out=[];for(const pick of [...roles,...colors]){const target=u('palette/'+key+'/selected/'+pick);out.push(set(target,'Normal'),when(eq(pick[0]==='#'?value:theme,pick),[set(target,'Selecionada')]));}return out;}
function insert(actions,key){const out=[];for(let a of actions||[]){if(a.type==='CONDITIONAL')a={...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:insert(b.actions,key)}))};if(a.type==='NODE')out.push(...refresh(key));out.push(a);}return out;}

function flat(actions,guard=null){const out=[];const and=(a,b)=>!a?b:!b?a:{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'AND',expressionArguments:[a,b]}};const not=a=>({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'NOT',expressionArguments:[a]}});for(const a of actions||[]){if(a.type==='CONDITIONAL'){let previous=null;for(const b of a.conditionalBlocks){const g=and(guard,previous?not(previous):null);out.push(...flat(b.actions,b.condition?and(g,b.condition):g));if(b.condition)previous=previous?{type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'OR',expressionArguments:[previous,b.condition]}}:b.condition;}}else out.push(guard?{type:'CONDITIONAL',conditionalBlocks:[{condition:guard,actions:[a]}]}:a);}return out;}

let count=0;
for(const[rootId,editorId,borderId,summaryId]of[['59:1169','390:17571','105:4623','105:4703'],['59:2930','390:17955','105:6330','105:6408']]){
const editor=await figma.getNodeByIdAsync(editorId),show=u('showFill'),mode=Object.keys(show.valuesByMode)[0],old=show.valuesByMode[mode];show.setValueForMode(mode,true);
for(const[n,key]of[[await figma.getNodeByIdAsync(borderId),'border'],[await figma.getNodeByIdAsync(summaryId),'base'],[editor.findOne(n=>n.name==='Cor · base'),'base'],[editor.findOne(n=>n.name==='Cor · foreground'),'foreground']]){
await n.setReactionsAsync(n.reactions.map(r=>({...r,actions:flat(insert(r.actions,key))})));count++;
}show.setValueForMode(mode,old);
}
return{openSelectionRecalculated:count,contexts:3,themes:2,appChanged:false};


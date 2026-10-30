// Authoring helpers for the Figma deliverable. Never imported by the application.
figma.skipInvisibleInstanceChildren = false;
const page = await figma.getNodeByIdAsync('47:2');
await figma.setCurrentPageAsync(page);
const created = [], mutated = [], controls = [], frames = {};
const collection = await figma.variables.getVariableCollectionByIdAsync('VariableCollectionId:46:880');
const allVars = await figma.variables.getLocalVariablesAsync();
const byName = new Map(allVars.filter(v => v.variableCollectionId === collection.id).map(v => [v.name, v]));
const semantic = new Map(allVars.map(v => [v.name + '|' + v.variableCollectionId, v]));
const sources = {};
for (const [theme, id] of [['Claro', '18:895'], ['Escuro', '19:497']]) sources[theme] = await figma.getNodeByIdAsync(id);
const fontNames = new Map();
for (const root of Object.values(sources)) for (const tx of root.findAllWithCriteria({types:['TEXT']}))
  for (const seg of tx.getStyledTextSegments(['fontName'])) fontNames.set(JSON.stringify(seg.fontName), seg.fontName);
await Promise.all([...fontNames.values()].map(f => figma.loadFontAsync(f)));
const tokenCollections = {Claro:'VariableCollectionId:3:3', Escuro:'VariableCollectionId:3:37'};
const sets = {};
for (const [name,id] of Object.entries({button:'5:87',select:'5:226',number:'5:137',input:'5:120',tab:'7:77',toggle:'7:64',menu:'7:121',iconButton:'18:282',icon:'5:22',origin:'18:1261',exclusive:'18:1386'})) sets[name]=await figma.getNodeByIdAsync(id);
function mark(root) { created.push(root.id); if ('findAll' in root) created.push(...root.findAll(()=>true).map(n=>n.id)); return root; }
function variable(name,type,value,scope) {
  let v=byName.get(name);
  if (!v) { v=figma.variables.createVariable(name,collection,type);v.scopes=scope||[type==='STRING'?'TEXT_CONTENT':type==='BOOLEAN'?'ALL_SCOPES':type==='COLOR'?'FRAME_FILL':'ALL_SCOPES'];v.setValueForMode(collection.defaultModeId,value);v.hiddenFromPublishing=true;byName.set(name,v);created.push(v.id); }
  return v;
}
function draft(key,type,value,scope) { const a=variable('rascunho/'+key,type,value,scope);variable('aplicado/'+key,type,value,scope);return a; }
function datum(value,type) { return {type:type||({string:'STRING',boolean:'BOOLEAN',number:'FLOAT'}[typeof value]),resolvedType:type||({string:'STRING',boolean:'BOOLEAN',number:'FLOAT'}[typeof value]),value}; }
function alias(v) { return {type:'VARIABLE_ALIAS',resolvedType:v.resolvedType,value:{type:'VARIABLE_ALIAS',id:v.id}}; }
function set(v,value,type) { if(type==='COLOR'&&value&&value.a===undefined)value={...value,a:1}; return {type:'SET_VARIABLE',variableId:v.id,variableValue:datum(value,type)}; }
function copy(to,from) { return {type:'SET_VARIABLE',variableId:to.id,variableValue:alias(from)}; }
function eq(v,value) {return {type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:'EQUALS',expressionArguments:[alias(v),datum(value)]}};}
function when(condition,yes,no=[]) {return {type:'CONDITIONAL',conditionalBlocks:[{condition,actions:yes},{actions:no}]};}
const dirty=draft('dirty','BOOLEAN',false);
const status=variable('interface/status','STRING','Sem alterações');
const changed=()=>[set(dirty,true),set(status,'Alterações pendentes')];
function nav(id,kind='NAVIGATE') {return {type:'NODE',destinationId:id,navigation:kind,transition:null,resetInteractiveComponents:false,resetScrollPosition:false};}
async function react(node,actions,trigger='ON_CLICK') {await node.setReactionsAsync([{trigger:{type:trigger},actions}]);mutated.push(node.id);}
function paint(role,theme) {
  const v=semantic.get(role+'|'+tokenCollections[theme]);
  if(!v)throw new Error('Missing token '+theme+'/'+role);
  let value=Object.values(v.valuesByMode)[0];let depth=0;while(value?.type==='VARIABLE_ALIAS'&&depth++<8){const source=allVars.find(x=>x.id===value.id);value=Object.values(source.valuesByMode)[0];}return figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:value.r,g:value.g,b:value.b},opacity:value.a??1},'color',v);
}
function text(parent,label,x,y,width=260,role='body',theme='Claro') {
  const src=sources[theme].children.find(n=>n.type==='TEXT'&&(role==='title'?n.characters==='Editar estilo':n.characters==='Família'));
  const t=src.clone();parent.appendChild(t);t.name=label;t.characters=label;t.x=x;t.y=y;t.textAutoResize='HEIGHT';t.resize(width,t.height);if(role==='body'){t.fontSize=13;t.lineHeight={unit:'PIXELS',value:20};}t.fills=[paint('ui-text',theme)];created.push(t.id);return t;
}
function panel(parent,name,x,y,w,h,theme='Claro') {
  const n=figma.createFrame();parent.appendChild(n);n.name=name;n.x=x;n.y=y;n.resize(w,h);n.fills=[paint('ui-panel',theme)];n.clipsContent=true;created.push(n.id);return n;
}
function instance(parent,kind,name,x,y,w,theme='Claro',props={}) {
  const setNode=sets[kind];const variant=setNode.children.find(n=>Object.entries({...('Tema' in setNode.componentPropertyDefinitions?{Tema:theme}:{}),...props}).every(([k,v])=>n.variantProperties?.[k]===v))||setNode.children.find(n=>n.variantProperties?.Tema===theme)||setNode.children[0];
  const n=variant.createInstance();parent.appendChild(n);n.name=name;n.x=x;n.y=y;if(w)n.resize(w,n.height);mark(n);return n;
}
function labelProperty(node,value) {const key=Object.keys(node.componentProperties).find(k=>node.componentProperties[k].type==='TEXT');if(key)node.setProperties({[key]:String(value)});}
function button(parent,label,x,y,w=148,theme='Claro',primary=false) {const n=instance(parent,'button',label,x,y,w,theme,{Tipo:primary?'Primário':'Secundário',Estado:'Normal'});labelProperty(n,label);return n;}
function select(parent,label,x,y,w=276,theme='Claro') {const n=instance(parent,'select',label,x,y,w,theme,{Estado:'Normal'});labelProperty(n,label);return n;}
function numeric(parent,label,x,y,theme='Claro',unit='pt') {const n=instance(parent,'number',label,x,y,96,theme,{Estado:'Normal'});labelProperty(n,label);const t=n.findAllWithCriteria({types:['TEXT']}).find(t=>t.characters==='pt');if(t)t.characters=unit;return n;}
function bindText(node,v) {const tx=node.type==='TEXT'?node:node.findAllWithCriteria({types:['TEXT']}).find(t=>t.characters!=='pt'&&t.characters!=='×');if(!tx)throw new Error('Missing text '+node.name);tx.setBoundVariable('characters',v);mutated.push(tx.id);return tx;}
function binding(node,key,defaultValue,type='STRING') {const v=draft(key,type,defaultValue);bindText(node,v);controls.push({nodeId:node.id,key,kind:node.type});return v;}
async function choice(node,key,value,labelValue) {const v=draft(key,typeof value==='boolean'?'BOOLEAN':'STRING',value);await react(node,[set(v,value),...changed()]);return v;}
function shell(theme,tab,index) {
  const name='Protótipo · '+tab+' · '+theme;let n=page.children.find(n=>n.name===name);
  if(n)return n;
  n=sources[theme].clone();page.appendChild(n);n.name=name;n.x=80+(theme==='Escuro'?1160:0);n.y=80+index*800;
  const keep=c=>c.name==='Prévia · folha'||c.type==='TEXT'&&['Editar estilo','Prévia'].includes(c.characters)||c.name.startsWith('Ação ·')||c.name.startsWith('Separador ·')||c.type==='TEXT'&&c.y===56;
  for(const c of [...n.children])if(!keep(c))c.remove();
  const identity=n.children.find(c=>c.type==='TEXT'&&c.y===56);identity.characters='Corpo de texto · Estilo de parágrafo · Base: Normal';
  const divider=n.children.find(c=>c.name==='Separador · prévia');if(divider){divider.y=144;divider.resize(1,496);}
  const sheet=n.children.find(c=>c.name==='Prévia · folha');sheet.y=208;
  const cap=n.children.find(c=>c.type==='TEXT'&&c.characters==='Prévia');cap.y=176;
  mark(n);frames[tab+'|'+theme]=n.id;return n;
}
function snapshot() {return {createdNodeIds:[...new Set(created)],mutatedNodeIds:[...new Set(mutated)],frames,variables:Object.fromEntries([...byName].map(([k,v])=>[k,{id:v.id,type:v.resolvedType}])),controls};}

const mapping=new Map(),newRoots=[];for(const [i,source]of page.children.filter(n=>n.type==='FRAME'&&n.name.startsWith('Paleta · ')).entries()){const clone=source.clone();page.appendChild(clone);clone.name='Compacto · '+source.name;clone.x=19000+(source.name.endsWith('Escuro')?840:0);clone.y=80+i*700;clone.resize(760,640);mapping.set(source.id,clone.id);created.push(clone.id);newRoots.push(clone);for(const c of clone.children){if(c.width===1040&&c.height===704){c.resize(760,640);continue;}c.x=Math.max(16,Math.min(c.x,744-c.width));c.y=Math.max(16,Math.min(c.y+96,624-c.height));}}
function rewrite(actions){return actions.map(a=>a.type==='NODE'&&mapping.has(a.destinationId)?{...a,destinationId:mapping.get(a.destinationId)}:a.type==='CONDITIONAL'?{...a,conditionalBlocks:a.conditionalBlocks.map(b=>({...b,actions:rewrite(b.actions||[])}))}:a);}
for(const id of ['135:25578','135:27654']){const root=await figma.getNodeByIdAsync(id);for(const node of root.findAll(n=>'reactions'in n&&n.reactions.length)){const rr=node.reactions.map(r=>({...r,actions:rewrite(r.actions||[])}));if(JSON.stringify(rr)!==JSON.stringify(node.reactions)){await node.setReactionsAsync(rr);mutated.push(node.id);}}}return {createdNodeIds:created.filter(x=>!x.startsWith('I')),mutatedNodeIds:mutated,roots:newRoots.map(n=>({id:n.id,name:n.name}))};


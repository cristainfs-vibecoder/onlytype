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

const THEME='Claro';
const theme=THEME;
const roots=page.children.filter(n=>n.name.startsWith('Protótipo · ')&&n.name.endsWith(' · '+theme));
const rootFor=name=>roots.find(n=>n.name==='Protótipo · '+name+' · '+theme);
const D=key=>byName.get('rascunho/'+key);
const ui=(key,type,value)=>variable('interface/'+key,type,value);
const close={type:'CLOSE'};
async function overlay(name,x,y,w,options) {
  let root=page.children.find(n=>n.name==='Overlay · '+name+' · '+theme);
  if(root){for(const c of [...root.children])c.remove();mutated.push(root.id);}
  if(!root)root=panel(page,'Overlay · '+name+' · '+theme,5000+(theme==='Escuro'?1160:0),80+page.children.filter(n=>n.name.startsWith('Overlay ·')&&n.name.endsWith(theme)).length*760,1040,704,theme);root.fills=[];
  const backdrop=figma.createRectangle();root.appendChild(backdrop);backdrop.name='Fechar ao clicar fora';backdrop.resize(1040,704);backdrop.fills=[{type:'SOLID',color:{r:0,g:0,b:0},opacity:0.02}];created.push(backdrop.id);await react(backdrop,[close]);
  const box=figma.createAutoLayout('VERTICAL',{name:'Menu · '+name,itemSpacing:0,paddingTop:4,paddingBottom:4,paddingLeft:4,paddingRight:4});root.appendChild(box);box.x=x;box.y=y;box.resize(w,Math.min(440,options.length*36+8));box.primaryAxisSizingMode='FIXED';box.counterAxisSizingMode='FIXED';box.fills=[paint('ui-floating',theme)];box.strokes=[paint('ui-border',theme)];box.cornerRadius=6;box.clipsContent=true;box.overflowDirection='VERTICAL';created.push(box.id);
  for(const opt of options){const n=instance(box,'menu',opt.label,0,0,w-8,theme,{Estado:opt.disabled?'Indisponível':'Normal'});labelProperty(n,opt.label);n.resize(w-8,36);const ic=n.findAllWithCriteria({types:['INSTANCE']}).find(i=>i.name==='ONLYOFFICE / Ícone');if(ic)ic.visible=false;if(!opt.disabled)await react(n,[...(opt.actions||[]),...(opt.close===false?[]:[close])]);controls.push({nodeId:n.id,key:name+'/'+opt.label,kind:opt.disabled?'disabledOption':'option'});}
  await root.setReactionsAsync([{trigger:{type:'ON_KEY_DOWN',device:'KEYBOARD',keyCodes:[27]},actions:[close]}]);mutated.push(root.id);return root;
}
async function dropdown(node,name,key,values,x,y,w=280,extra=()=>[]) {
  const v=D(key);const items=values.map(o=>typeof o==='string'?{label:o,value:o}:o);
  const m=await overlay(name,x,y,w,items.map(o=>({label:o.label,disabled:o.disabled,actions:[set(v,o.value),...changed(),...extra(o)]})));
  await react(node,[nav(m.id,'OVERLAY')]);return m;
}

for(const id of ['59:425','59:2201','135:24584','135:26660']){const root=await figma.getNodeByIdAsync(id),t=root.name.endsWith('Escuro')?'Escuro':'Claro';const n=root.findAllWithCriteria({types:['INSTANCE']}).find(n=>n.mainComponent?.parent?.id==='5:226'&&n.findAllWithCriteria({types:['TEXT']}).some(tx=>tx.boundVariables.characters?.id===D('type').id));for(const tx of n.findAllWithCriteria({types:['TEXT']}))tx.visible=false;const label=text(n.parent,'Tipo · valor efetivo',n.x+12,n.y+6,n.width-44,'body',t);label.textAutoResize='NONE';label.resize(n.width-44,20);bindText(label,D('type'));await label.setReactionsAsync(n.reactions);mutated.push(n.id);}
const launcher=await figma.getNodeByIdAsync('130:6239'),groups=new Set();for(const b of launcher.findAllWithCriteria({types:['INSTANCE']})){const dest=b.reactions?.[0]?.actions?.find(a=>a.type==='NODE')?.destinationId;if(!dest)continue;const first=await figma.getNodeByIdAsync(dest);if(first?.name.startsWith('Transição ·'))groups.add(first.name.split(' · ')[1]);}
for(const group of groups){const stages=page.children.filter(n=>n.name.startsWith('Transição · '+group+' · '));stages.sort((a,b)=>Number(a.name.split(' · ')[2])-Number(b.name.split(' · ')[2]));const last=stages.at(-1);await last.setReactionsAsync(last.reactions.map(r=>({...r,actions:[copy(D('catalog'),D('name')),copy(byName.get('aplicado/catalog'),D('name')),...r.actions]})));mutated.push(last.id);}
return {createdNodeIds:created.filter(x=>!x.startsWith('I')),mutatedNodeIds:mutated,fixtures:groups.size};

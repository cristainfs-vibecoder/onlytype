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

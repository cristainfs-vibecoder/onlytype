
const page=await figma.getNodeByIdAsync('3:111');await figma.setCurrentPageAsync(page);
await figma.loadFontAsync({family:'Inter',style:'Regular'});await figma.loadFontAsync({family:'Inter',style:'Medium'});
const vars=await figma.variables.getLocalVariablesAsync(),created=[],mutated=[];
function track(n){created.push(n.id);return n;}
function mark(n){track(n);for(const c of n.findAll(()=>true))if(!c.id.startsWith('I'))track(c);return n;}
function paint(name,theme){const v=vars.find(v=>v.name===name&&v.variableCollectionId===(theme==='Claro'?'VariableCollectionId:3:3':'VariableCollectionId:3:37'));let value=Object.values(v.valuesByMode)[0];while(value?.type==='VARIABLE_ALIAS')value=Object.values(vars.find(q=>q.id===value.id).valuesByMode)[0];return figma.variables.setBoundVariableForPaint({type:'SOLID',color:{r:value.r,g:value.g,b:value.b},opacity:value.a??1},'color',v);}
const token=n=>vars.find(v=>v.name===n),bind=(n,k,v)=>n.setBoundVariable(k,token(v));
function variant(set,p){return set.children.find(c=>Object.entries(p).every(([k,v])=>c.variantProperties[k]===v));}
function label(n,s){const k=Object.keys(n.componentProperties).find(k=>n.componentProperties[k].type==='TEXT');if(k)n.setProperties({[k]:s});}
function text(parent,s,w,theme){const n=track(figma.createText());parent.appendChild(n);n.name=s;n.fontName={family:'Inter',style:'Regular'};n.characters=s;n.fontSize=12;n.lineHeight={unit:'PIXELS',value:20};n.fills=[paint('ui-text',theme)];n.textAutoResize='HEIGHT';n.resize(w,20);return n;}
function hex(s){const x=parseInt(s.replace('#',''),16);return{r:(x>>16)/255,g:((x>>8)&255)/255,b:(x&255)/255};}
const button=await figma.getNodeByIdAsync('5:87'),numeric=await figma.getNodeByIdAsync('5:137'),field=await figma.getNodeByIdAsync('5:120');
const swatches=[];
for(const theme of ['Claro','Escuro'])for(const state of ['Normal','Selecionada','Indisponível']){
const n=track(figma.createComponent());page.appendChild(n);n.name='Tema='+theme+', Estado='+state;n.resize(36,36);n.cornerRadius=6;bind(n,'cornerRadius','radius-field');n.fills=[paint(state==='Selecionada'?'ui-accent-soft':'ui-control',theme)];n.strokes=[paint(state==='Selecionada'?'ui-accent':'ui-border',theme)];n.strokeWeight=state==='Selecionada'?2:1;if(state==='Indisponível')n.opacity=.45;
const sample=track(figma.createRectangle());n.appendChild(sample);sample.name='Amostra · valor do documento';sample.x=8;sample.y=8;sample.resize(20,20);sample.cornerRadius=2;sample.fills=[{type:'SOLID',color:hex('#486F9E')}];
if(state==='Selecionada'){const check=text(n,'✓',12,theme);check.x=24;check.y=-2;check.fontSize=10;}
swatches.push(n);
}
const ss=track(figma.combineAsVariants(swatches,page));ss.name='ONLYOFFICE / Amostra de cor';ss.x=8500;ss.y=80;
ss.children.forEach((n,i)=>{n.x=(i%3)*52;n.y=Math.floor(i/3)*52;});ss.resize(172,120);
ss.description='Amostra de cor do documento. Alvo36×36, valor20×20, selecionada com contorno2px e marca além da cor. Valor do documento é override de conteúdo, não token da interface. Nome acessível e tooltip identificam tema/RGB e variação; teclado segue grade com setas. Estados normal/selecionada/indisponível nos dois temas.';
const roles=[['bg1','Fundo 1','#FFFFFF'],['tx1','Texto 1','#000000'],['bg2','Fundo 2','#E7E6E6'],['tx2','Texto 2','#44546A'],['accent1','Ênfase 1','#4472C4'],['accent2','Ênfase 2','#ED7D31'],['accent3','Ênfase 3','#A5A5A5'],['accent4','Ênfase 4','#FFC000'],['accent5','Ênfase 5','#5B9BD5'],['accent6','Ênfase 6','#70AD47'],['hlink','Hiperlink','#0563C1'],['folHlink','Hiperlink visitado','#954F72'],['dk1','Escuro 1','#000000'],['dk2','Escuro 2','#44546A'],['lt1','Claro 1','#FFFFFF'],['lt2','Claro 2','#E7E6E6']];
const fixed=['#333333','#1D4ED8','#A51B1B','#2E7D32','#FFFF00','#FFFFFF','#ED7D31','#954F72'];
const palettes=[];
function swatch(parent,name,value,theme){const n=variant(ss,{Tema:theme,Estado:'Normal'}).createInstance();parent.appendChild(n);n.name=name;n.findOne(k=>k.type==='RECTANGLE').fills=[{type:'SOLID',color:hex(value)}];mark(n);return n;}
function row(parent,name,w){const n=track(figma.createAutoLayout('HORIZONTAL'));parent.appendChild(n);n.name=name;n.fills=[];n.resize(w,36);n.primaryAxisSizingMode='FIXED';n.counterAxisSizingMode='AUTO';n.counterAxisAlignItems='CENTER';n.itemSpacing=12;bind(n,'itemSpacing','space-6');return n;}
function stack(parent,name,w,gap){const n=track(figma.createAutoLayout('VERTICAL'));parent.appendChild(n);n.name=name;n.fills=[];n.resize(w,32);n.primaryAxisSizingMode='AUTO';n.counterAxisSizingMode='FIXED';n.itemSpacing=gap;bind(n,'itemSpacing',gap===8?'space-4':'space-6');return n;}
for(const theme of ['Claro','Escuro'])for(const context of ['Texto','Fundo']){
 const n=track(figma.createComponent());page.appendChild(n);n.name='Tema='+theme+', Contexto='+context;n.layoutMode='VERTICAL';n.primaryAxisSizingMode='AUTO';n.counterAxisSizingMode='FIXED';n.resize(340,400);n.itemSpacing=12;bind(n,'itemSpacing','space-6');for(const k of ['paddingLeft','paddingRight','paddingTop','paddingBottom']){n[k]=12;bind(n,k,'space-6');}n.cornerRadius=6;bind(n,'cornerRadius','radius-field');n.fills=[paint('ui-floating',theme)];n.strokes=[paint('ui-border',theme)];
 const special=variant(button,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();n.appendChild(special);special.name='Ação · '+(context==='Texto'?'Automática':'Nenhum');label(special,context==='Texto'?'Automática':'Nenhum');special.resize(316,32);mark(special);
 const ts=stack(n,'Cores do tema',316,8);text(ts,'Cores do tema',316,theme);for(let i=0;i<2;i++){const r=row(ts,'Tema · linha '+(i+1),316);r.itemSpacing=4;bind(r,'itemSpacing','space-2');for(const [id,title,col]of roles.slice(i*8,i*8+8))swatch(r,'Tema · '+id+' · '+title,col,theme);}
 const vr=row(n,'Variação da cor de tema',316);const vt=text(vr,'Variação',208,theme);vt.layoutSizingHorizontal='FILL';const st=variant(numeric,{Tema:theme,Estado:'Normal'}).createInstance();vr.appendChild(st);st.name='Variação';st.resize(96,32);label(st,'0');for(const t of st.findAllWithCriteria({types:['TEXT']}))if(t.characters==='pt')t.characters='%';mark(st);
 const fs=stack(n,'Cores fixas',316,8);text(fs,'Cores fixas',316,theme);const fr=row(fs,'RGB',316);fr.itemSpacing=4;bind(fr,'itemSpacing','space-2');for(const c of fixed)swatch(fr,'RGB · '+c,c,theme);
 const cr=row(n,'Cor personalizada',316);const inp=variant(field,{Tema:theme,Estado:'Normal'}).createInstance();cr.appendChild(inp);inp.resize(224,32);inp.name='HEX · cor personalizada';label(inp,'#486F9E');mark(inp);const ok=variant(button,{Tema:theme,Tipo:'Secundário',Estado:'Normal'}).createInstance();cr.appendChild(ok);ok.resize(80,32);label(ok,'Usar');ok.name='Ação · Usar HEX';mark(ok);
 palettes.push(n);
}
const ps=track(figma.combineAsVariants(palettes,page));ps.name='ONLYOFFICE / Paleta de cores';ps.x=8500;ps.y=320;ps.children.forEach((n,i)=>{n.x=(i%2)*364;n.y=Math.floor(i/2)*480;});
ps.description='Paleta compartilhada de texto/borda/fundo: 16 referências de tema, variação de luminosidade[-100,100]%, RGB fixo e HEX completo; Automática no texto/borda, Nenhum no fundo. Seleção de tema conserva token+modificadores, sem converter em RGB. Swatches e cores desta prancha são amostras; implementação usa tema do documento. Origem/reset no⋯ do campo chamador. Nenhum não é herança. Sem gradiente/transparência se não suportados pelo contexto. EntradaHEX/erros/teclado pertencem à implementação; protótipo usa amostras finitas.';
const color=await figma.getNodeByIdAsync('7:94');color.description='Campo de cor32px: amostra, valor efetivo e seta à direita. Reutilizar com paleta340px, origem/reset no⋯. Valor pode ser Automática, Nenhum, RGB ou nome da referência de tema; nome longo tem ellipsis e tooltip. Referência e modificadores devem permanecer separados do RGB resolvido. A mudança atual acrescenta paleta, sem mudar dimensões ou variantes existentes.';
mutated.push(color.id);
return{createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:mutated,swatch:ss.id,palette:ps.id,variants:ps.children.map(c=>({id:c.id,props:c.variantProperties,w:c.width,h:c.height})),roleCount:roles.length,rgbFixtures:fixed,roles,scope:'Paleta reutilizável para janela fixa; ainda não composta no protótipo'};

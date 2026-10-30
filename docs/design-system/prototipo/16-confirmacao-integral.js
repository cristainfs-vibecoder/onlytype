const expr=(op,...args)=>({type:'EXPRESSION',resolvedType:'BOOLEAN',value:{expressionFunction:op,expressionArguments:args}});
const invalid=expr('OR',alias(byName.get('interface/nameError')),alias(byName.get('interface/numericError')));
const wasDirty=ui('confirmation/wasDirty','BOOLEAN',false);
const apply=[],discard=[];for(const [name,v]of byName){if(!name.startsWith('rascunho/')||name==='rascunho/dirty')continue;const a=byName.get(name.replace('rascunho/','aplicado/'));if(a){apply.push(copy(a,v));discard.push(copy(v,a));}}
function bool(v,value){return {type:'SET_VARIABLE',variableId:v.id,variableValue:value};}
function refresh(){return [
 ...[['MinionRegular','Minion 3',false],['MinionItalic','Minion 3',true],['SourceRegular','Source Serif 4',false],['SourceItalic','Source Serif 4',true],['ZapfEmpty','Zapf Dingbats',null]].map(([key,family,italic])=>bool(byName.get('interface/catalog/'+key),italic===null?eq(D('family'),family):expr('AND',eq(D('family'),family),eq(D('italic'),italic)))),
 ...CATALOGS.map(c=>when(expr('AND',eq(D('family'),c.family),expr('AND',eq(D('bold'),c.bold),eq(D('italic'),c.italic))),[set(byName.get('interface/resolvedFace'),c.postscript)],[])),
 bool(byName.get('interface/showFont'),expr('NOT',eq(D('type'),'Numeração'))),
 bool(byName.get('interface/showParagraph'),eq(D('type'),'Parágrafo')),
 bool(byName.get('interface/showNumbering'),expr('OR',eq(D('type'),'Parágrafo'),eq(D('type'),'Numeração'))),
 bool(byName.get('interface/showCharacterInheritance'),expr('AND',eq(D('type'),'Caractere'),expr('NOT',alias(D('linked'))))),
 set(byName.get('interface/numbering/inspect'),'1'),set(byName.get('interface/numbering/firstLevel'),true),set(byName.get('interface/numbering/otherLevel'),false),set(byName.get('interface/numbering/includeAllowed'),false),set(byName.get('interface/numbering/includeOff'),true),set(byName.get('interface/numbering/main'),true),set(byName.get('interface/numbering/symbols'),false),set(byName.get('interface/nameError'),false),set(byName.get('interface/numericError'),false),set(byName.get('interface/numbering/error'),false),
 ...[...byName].filter(([name])=>name.startsWith('interface/numbering/edit/')).map(([name,v])=>copy(v,D('numbering/level1/'+name.split('/').pop()))),
 ...Array.from({length:9},(_,i)=>set(byName.get('interface/numbering/selected/'+(i+1)),i===0))
 ];}
const screens=page.children.filter(n=>n.type==='FRAME'&&n.children.some(c=>c.name==='Ação · Aplicar'));
for(const root of screens){const rootTheme=root.name.endsWith('Escuro')?'Escuro':'Claro';const closed=page.children.find(n=>n.name==='Documento · '+rootTheme);const a=root.children.find(n=>n.name==='Ação · Aplicar'),ok=root.children.find(n=>n.name==='Ação · OK'),cancel=root.children.find(n=>n.name==='Ação · Cancelar');if(!a||!ok||!cancel)continue;
 await react(a,[copy(wasDirty,dirty),when(invalid,[set(status,'Corrija o campo indicado')],[]),when(expr('AND',expr('NOT',invalid),alias(wasDirty)),[...apply,set(dirty,false),set(status,'Alterações aplicadas')],[]),when(expr('AND',expr('NOT',invalid),expr('NOT',alias(wasDirty))),[set(status,'Sem alterações pendentes')],[])]);
 await react(ok,[when(invalid,[set(status,'Corrija o campo indicado')],[...apply,set(dirty,false),set(status,'Alterações aplicadas'),nav(closed.id)])]);
 await react(cancel,[...discard,set(dirty,false),...refresh(),set(status,'Sem alterações'),nav(closed.id)]);
}
return {createdNodeIds:[...new Set(created)].filter(id=>!id.startsWith('I')),mutatedNodeIds:[...new Set(mutated)],draftPairs:apply.length,screens:screens.length,conditionalBlocks:'somente IF/ELSE por condição'};

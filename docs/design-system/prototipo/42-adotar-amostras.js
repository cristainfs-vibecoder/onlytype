// Executado após 41, na mesma sessão; não afeta os campos gatilho.
const page=await figma.getNodeByIdAsync('47:2');
await figma.setCurrentPageAsync(page);
figma.skipInvisibleInstanceChildren=false;
const roots=page.children.filter(n=>/^(Paleta ·|Paleta direta ·|Compacto · (Paleta ·|Paleta direta ·))/.test(n.name));
const done=[];
for(const root of roots)for(const n of root.findAll(n=>n.type==='INSTANCE')){
  const main=await n.getMainComponentAsync();
  if(main?.parent?.id!=='7:94')continue;
  n.setProperties({'Exibir valor#174:0':false,'Exibir seta#174:5':false});
  n.resize(32,32);n.primaryAxisSizingMode='FIXED';n.primaryAxisAlignItems='CENTER';done.push(n.id);
}
return {roots:roots.length,instances:done.length,ids:done};

export function patchNotesController(source,runtime) {
 function replace(anchor,value){if(source.split(anchor).length!==2)throw Error('Interface de notas incompatível.');source=source.replace(anchor,()=>value);}
 replace("    'core',","    'core',\n    'documenteditor/main/app/view/NoteSettingsDialog',\n    'common/main/lib/component/Window',");
 replace('    DE.Controllers.Links =',runtime+'\n    DE.Controllers.Links =');
 // The native view's AdvancedSettingsWindow dependency extends the global
 // Window without declaring it. Our early view load must wait for Window.
 return "require.config({shim:{'documenteditor/main/app/view/NoteSettingsDialog':{deps:['common/main/lib/component/Window']}}});\n"+source;
}

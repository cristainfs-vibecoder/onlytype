/* Contextual first-line indentation, sdkjs 10.0.0.169.
 * The native style owns the rule. DOCX preserves raw paragraph formatting;
 * versioned document properties transport the unsupported style flag only.
 */
(function (window) {
  'use strict';
  var names={rules:'ScopelNoIndentAfterStyles',originals:'ScopelOriginalFirstLineIndents'};
  function property(doc,name){var all=doc.CustomProperties.getAllProperties();for(var i=0;i<all.length;i++)if(all[i].asc_getName()===name)return all[i].asc_getValue();return null;}
  function decode(raw){if(!raw)return null;var data=JSON.parse(raw);if(data.version!==1&&data.version!==2&&data.version!==3)throw Error('Unsupported contextual indent metadata version');if(!Array.isArray(data.styles)||data.styles.some(function(entry){var id=data.version===3?entry&&entry.id:entry;return typeof id!=='string'||!id||id.length>256||data.version===3&&typeof entry.value!=='boolean';}))throw Error('Invalid contextual indent style identities');return data;}
  function withoutHistory(fn){AscCommon.History.TurnOff();try{return fn();}finally{AscCommon.History.TurnOn();}}
  function remove(doc,name){var all=doc.CustomProperties.getAllProperties();for(var i=0;i<all.length;i++)if(all[i].asc_getName()===name){doc.CustomProperties.RemoveProperty(i);return;}}
  function enabled(doc,id){var styles=doc.GetStyles(),seen=new Set();while(id&&!seen.has(id)){seen.add(id);var style=styles.Get(id);if(!style)return false;if(typeof style.NoIndentAfter==='boolean')return style.NoIndentAfter;id=style.BasedOn;}return false;}
  function set(doc,id,value){var style=doc.GetStyles().Get(id);if(!style||style.Get_Type()!==1||value!==null&&typeof value!=='boolean')throw Error('Invalid paragraph style rule');style.Set_NoIndentAfter(value===null?undefined:value);return true;}
  function applies(p){var doc=p.GetLogicDocument(),previous=p.Get_DocumentPrev();if(!doc||!(previous instanceof AscWord.Paragraph)||previous.Parent!==p.Parent)return false;return enabled(doc,previous.Style_Get()||doc.GetStyles().Get_Default_Paragraph());}
  function project(p,copy){if(copy.Ind.FirstLine>0&&applies(p))copy.Ind.FirstLine=0;return copy;}
  function prepare(doc){
    if(!doc.CustomProperties)return;
    var styles=doc.GetStyles().Style,entries=Object.keys(styles).filter(function(id){return styles[id].Get_Type()===1&&typeof styles[id].NoIndentAfter==='boolean';}).sort().map(function(id){return {id:id,value:styles[id].NoIndentAfter};});
    // Version 3 is written even for an empty set: absence is intentional inheritance.
    withoutHistory(function(){doc.CustomProperties.AddProperty(names.rules,AscCommon.c_oVariantTypes.vtLpwstr,JSON.stringify({version:3,styles:entries}));remove(doc,names.originals);});
  }
  function restore(doc,sourceStyles){
    if(!doc.CustomProperties)return;
    var data=decode(property(doc,names.rules));
    var snapshot=null,raw=property(doc,names.originals);
    if(data&&data.version===1&&raw){snapshot=JSON.parse(raw);if(snapshot.version!==1||!snapshot.paragraphs||Array.isArray(snapshot.paragraphs)||Object.values(snapshot.paragraphs).some(function(v){return v!==null&&(!Number.isFinite(v)||Math.abs(v)>558.81);}))throw Error('Invalid contextual indent snapshot');}
    withoutHistory(function(){
      Object.keys(sourceStyles).forEach(function(id){var entry=sourceStyles[id],style=entry&&entry.style;if(style&&doc.GetStyles().Get(style.Get_Id())&&style.Get_Type()===1){if(data&&data.version===3)style.Set_NoIndentAfter(undefined);else if(typeof style.NoIndentAfter!=='boolean')style.Set_NoIndentAfter(false);}});
      if(data)data.styles.forEach(function(item){var id=data.version===3?item.id:item,entry=sourceStyles[id];if(entry&&doc.GetStyles().Get(entry.style.Get_Id())&&entry.style.Get_Type()===1)entry.style.Set_NoIndentAfter(data.version===3?item.value:true);});
      // Revision 1 materialized zero in DOCX. Migrate only unchanged zeros;
      // a nonzero value is an external edit and must never be overwritten.
      if(snapshot){var ps=doc.GetAllParagraphs(),counts={};ps.forEach(function(p){var id=String(p.GetParaId());counts[id]=(counts[id]||0)+1;});ps.forEach(function(p){var id=String(p.GetParaId());if(counts[id]!==1||p.Pr.Ind.FirstLine!==0||!Object.prototype.hasOwnProperty.call(snapshot.paragraphs,id))return;var value=snapshot.paragraphs[id];p.Pr.Ind.FirstLine=value===null?undefined:value;p.CompiledPr.NeedRecalc=true;});}
    });
  }
  window.AscWord.ContextualFirstLine={names:names,enabled:enabled,set:set,applies:applies,project:project,restore:restore,prepare:prepare};
})(window);

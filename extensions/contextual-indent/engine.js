/* Contextual first-line indentation, sdkjs 10.0.0.169.
 * The native style owns the rule. DOCX preserves raw paragraph formatting;
 * versioned document properties transport the unsupported style flag only.
 */
(function (window) {
  'use strict';
  var names={rules:'ScopelNoIndentAfterStyles',originals:'ScopelOriginalFirstLineIndents'};
  function property(doc,name){var all=doc.CustomProperties.getAllProperties();for(var i=0;i<all.length;i++)if(all[i].asc_getName()===name)return all[i].asc_getValue();return null;}
  function decode(raw){if(!raw)return null;var data=JSON.parse(raw);if(data.version!==1&&data.version!==2)throw Error('Unsupported contextual indent metadata version');if(!Array.isArray(data.styles)||data.styles.some(function(id){return typeof id!=='string'||!id||id.length>256;}))throw Error('Invalid contextual indent style identities');return data;}
  function withoutHistory(fn){AscCommon.History.TurnOff();try{return fn();}finally{AscCommon.History.TurnOn();}}
  function remove(doc,name){var all=doc.CustomProperties.getAllProperties();for(var i=0;i<all.length;i++)if(all[i].asc_getName()===name){doc.CustomProperties.RemoveProperty(i);return;}}
  function enabled(doc,id){var style=doc.GetStyles().Get(id);return Boolean(style&&style.NoIndentAfter);}
  function set(doc,id,value){var style=doc.GetStyles().Get(id);if(!style||style.Get_Type()!==1||typeof value!=='boolean')throw Error('Invalid paragraph style rule');style.Set_NoIndentAfter(value);return true;}
  function applies(p){var doc=p.GetLogicDocument(),previous=p.Get_DocumentPrev();if(!doc||!(previous instanceof AscWord.Paragraph)||previous.Parent!==p.Parent)return false;return enabled(doc,previous.Style_Get()||doc.GetStyles().Get_Default_Paragraph());}
  function project(p,copy){if(applies(p))copy.Ind.FirstLine=0;return copy;}
  function prepare(doc){
    if(!doc.CustomProperties)return;
    var styles=doc.GetStyles().Style,ids=Object.keys(styles).filter(function(id){return styles[id].Get_Type()===1&&styles[id].NoIndentAfter===true;}).sort();
    if(!ids.length&&!property(doc,names.rules)&&!property(doc,names.originals))return;
    withoutHistory(function(){doc.CustomProperties.AddProperty(names.rules,AscCommon.c_oVariantTypes.vtLpwstr,JSON.stringify({version:2,styles:ids}));remove(doc,names.originals);});
  }
  function restore(doc,sourceStyles){
    if(!doc.CustomProperties)return;
    var data=decode(property(doc,names.rules));if(!data)return;
    var snapshot=null,raw=property(doc,names.originals);
    if(data.version===1&&raw){snapshot=JSON.parse(raw);if(snapshot.version!==1||!snapshot.paragraphs||Array.isArray(snapshot.paragraphs)||Object.values(snapshot.paragraphs).some(function(v){return v!==null&&(!Number.isFinite(v)||Math.abs(v)>558.81);}))throw Error('Invalid contextual indent snapshot');}
    withoutHistory(function(){
      data.styles.forEach(function(id){var entry=sourceStyles[id];if(entry&&doc.GetStyles().Get(entry.style.Get_Id())&&entry.style.Get_Type()===1)entry.style.Set_NoIndentAfter(true);});
      // Revision 1 materialized zero in DOCX. Migrate only unchanged zeros;
      // a nonzero value is an external edit and must never be overwritten.
      if(snapshot){var ps=doc.GetAllParagraphs(),counts={};ps.forEach(function(p){var id=String(p.GetParaId());counts[id]=(counts[id]||0)+1;});ps.forEach(function(p){var id=String(p.GetParaId());if(counts[id]!==1||p.Pr.Ind.FirstLine!==0||!Object.prototype.hasOwnProperty.call(snapshot.paragraphs,id))return;var value=snapshot.paragraphs[id];p.Pr.Ind.FirstLine=value===null?undefined:value;p.CompiledPr.NeedRecalc=true;});}
    });
  }
  window.AscWord.ContextualFirstLine={names:names,enabled:enabled,set:set,applies:applies,project:project,restore:restore,prepare:prepare};
})(window);

/* Opt-in research: optical line selection. Never loaded by the SDK build.
 * The original DP remains the oracle; candidate geometry is a projection and
 * must be checked against native alignment before any adoption decision.
 */
(function(root){
 'use strict';
 var Q=16384,settings=new WeakMap(),records=new WeakMap();
 var limits={alternatives:4,units:4096,lines:128,edgeVisits:20000};
 function mode(doc){return settings.get(doc)||'A';}
 function signature(plan){return plan.lines.map(function(l){return l.to;}).join(',');}
 function uniformCost(input,plan,pointIndex){
  var cost=0,previous=null,streak=0,from=0;
  for(var i=0;i<plan.lines.length;i++){
   var line=plan.lines[i],last=i===plan.lines.length-1;
   if(line.from!==from||line.to<=from||line.to>input.points[input.points.length-1].offset)return Infinity;
   var point=pointIndex?pointIndex.get(line.to):input.points.find(function(p){return p.offset===line.to;});if(!point)return Infinity;
   var m=input.measure(from,line.to),cap=from===0?input.firstWidth:input.width;
   if(!m||m.width>cap+.001)return Infinity;
   streak=point.hyphen?streak+1:0;if(input.hyphenLimit&&streak>input.hyphenLimit)return Infinity;
   var natural=m.naturalWidth===undefined?m.width:m.naturalWidth,slack=m.naturalWidth===undefined?Math.max(0,cap-natural):cap-natural;
   var ratio=input.justify?(m.spaceWidth>0?slack/m.spaceWidth:10*slack/cap):2*slack/cap;
   cost+=1+(last?0:ratio*ratio);if(previous!==null&&!last)cost+=.25*Math.pow(ratio-previous,2);
   previous=ratio;from=line.to;
  }
  return from===input.points[input.points.length-1].offset?cost:Infinity;
 }
 function select(input,model,paragraph,baseline,solve){
  var doc=paragraph.GetLogicDocument(),arm=mode(doc),reason=null;
  function keep(why){records.set(paragraph,{arm:arm,changed:false,reason:why,baselineCost:baseline.cost});return baseline;}
  if(arm==='A')return baseline;
  if(!input.justify||!model.units.length||model.units.length>limits.units||baseline.lines.length>limits.lines)return keep('bounded-or-unsupported');
  var optical=root.AscWord&&root.AscWord.OpticalSpaceExperiment,river=root.AscWord&&root.AscWord.RiverExperiment;
  if(!optical||!river)return keep('missing-refiner');
  // Keep references, nested hyperlinks, non-ASCII spaces and non-body native
  // contexts in the existing solver; they are not supported by D's replay.
  if(model.references&&model.references.length||model.units.some(function(u){return u.runPath||!u.item.GetCodePoint||u.space&&u.item.GetCodePoint()!==32;}))return keep('unsupported-replay-content');
  var inkCache=new Map(),units=[],visits=0,edgeCache=new Map(),runHeights=new Map(),nativeHeight=null;
  var pointIndex=new Map(input.points.map(function(p){return [p.offset,p];}));
  var pr=paragraph.Get_CompiledPr2(false).ParaPr;
  var em=4.233333333333333;
  for(var u=0;u<model.units.length;u++){
   var source=model.units[u],item=source.item,ink=source.space?null:optical.measure(item,inkCache);
   if(!runHeights.has(source.run)){
    var metrics=source.run.getTextMetrics&&source.run.getTextMetrics(true);
    if(!metrics)return keep('missing-native-line-metrics');
    var height=metrics.Ascent+metrics.LineGap+metrics.Descent;
    if(nativeHeight!==null&&Math.abs(height-nativeHeight)>1e-7)return keep('mixed-native-line-metrics');
    nativeHeight=height;runHeights.set(source.run,height);
   }
   var size=item.Flags&&((item.Flags>>>16)&65535)/64;if(size>0)em=size*25.4/72;
   units.push(Object.assign({text:String.fromCodePoint(item.GetCodePoint()),space:!!source.space,natural:item.GetWidth(),q:Math.round(item.GetWidth()*Q)},ink||{}));
  }
  // A uniform justification increment translates every ink gap equally.
  // Prefix moments therefore estimate its within-line variance in O(1),
  // without constructing or refining a row for every legal DP edge.
  var moments=[new Float64Array(units.length+1),new Float64Array(units.length+1),new Float64Array(units.length+1),new Float64Array(units.length+1),new Float64Array(units.length+1)];
  for(var i=0;i<units.length;i++){
   for(var k=0;k<moments.length;k++)moments[k][i+1]=moments[k][i];
   if(!units[i].space)continue;
   var a=i-1,b=i+1;while(a>=0&&units[a].q===0)a--;while(b<units.length&&units[b].q===0)b++;
   if(a<0||b>=units.length||!Number.isFinite(units[a].inkRight)||!Number.isFinite(units[b].inkLeft)){moments[4][i+1]++;continue;}
   var gap=units[i].natural+units[a].q/Q-units[a].inkRight+units[b].inkLeft;
   moments[0][i+1]++;moments[1][i+1]+=gap;moments[2][i+1]+=gap*gap;moments[3][i+1]+=units[i].natural;
  }
  function approximatePenalty(from,to,last){
   if(last)return 0;if(++visits>limits.edgeVisits)throw budget;
   var end=to;while(end>from&&units[end-1].space)end--;
   if(moments[4][end]!==moments[4][from])return 0;
   var n=moments[0][end]-moments[0][from];if(n<2)return 0;
   var mean=(moments[1][end]-moments[1][from])/n,natural=(moments[3][end]-moments[3][from])/n;
   var variance=Math.max(0,(moments[2][end]-moments[2][from])/n-mean*mean);
   // Optimistic proxy only: independent space freedom ignores the coupled
   // integer sum and word-shift limits. It is not an exact optical lower bound.
   var residual=Math.max(0,Math.sqrt(variance)-.1*natural);
   return .35*n*Math.pow(residual/Math.max(.01,natural),2);
  }
  var spacing=pr.Spacing,lineStep=nativeHeight;
  if(!spacing)return keep('missing-spacing');
  if(spacing.LineRule===root.Asc.linerule_Auto)lineStep*=spacing.Line;
  else if(spacing.LineRule===root.Asc.linerule_Exact)lineStep=Math.max(25.4/72,spacing.Line);
  else lineStep=Math.max(nativeHeight,spacing.Line);
  var baseX=paragraph.Pages&&paragraph.Pages[0]?paragraph.Pages[0].X:0;
  baseX+=(pr.Ind&&pr.Ind.Left)||0;
  function edge(from,to,last){
   var key=from+':'+to+':'+last,known=edgeCache.get(key);if(known)return known;
   var end=to;while(end>from&&units[end-1].space)end--;
   visits+=end-from;if(visits>limits.edgeVisits)throw budget;
   var m=input.measure(from,to);if(!m)return null;
   var measured={width:m.width,naturalWidth:m.naturalWidth,spaceWidth:m.spaceWidth};
   var cap=from===0?input.firstWidth:input.width;
   if(measured.width>cap+.001)return null;
   var n=0;for(var i=from;i<end;i++)if(units[i].space)n++;
   var natural=measured.naturalWidth===undefined?measured.width:measured.naturalWidth;
   // Condensation and intra-word shaping remain native. This first experiment
   // declines speculative candidates whose exact ink geometry is unavailable.
   if(natural>cap+.001||model.hyphens.has(from)&&model.hyphens.has(to)&&model.wordStart[from]===model.wordStart[to-1])return null;
   var extra=!last&&n?(cap-natural)/n:0,items=[];
   for(var i=from;i<to;i++){
    var t=Object.assign({},units[i]);t.mutable=!!(t.space&&i<end&&!last);t.delta=0;
    if(t.space)t.q=i<end?Math.max(0,Math.floor((t.natural+extra)*Q)):0;
    items.push(t);
   }
   if(items.length){
    items[0].q+=Math.round((model.suffixAdjust.get(from)||0)*Q);
    var tail=items[end-from-1];if(tail){tail.q+=Math.round(((model.prefixAdjust.get(to)||0)+(model.hyphens.get(to)||0))*Q);tail.hyphen=model.hyphens.has(to);}
   }
   var row={x:baseX+(from===0?input.width-input.firstWidth:0)-(model.opticalLeft[from]||0),y:0,page:0,em:em,last:last,items:items};
   var valid=true;
   for(var i=0;i<items.length;i++){var t=items[i];if(t.space&&t.mutable){var a=i-1,b=i+1;while(a>=0&&items[a].q===0)a--;while(b<items.length&&items[b].q===0)b++;if(a<0||b>=items.length||!Number.isFinite(items[a].inkRight)||!Number.isFinite(items[b].inkLeft)){valid=false;break;}}}
   if(!valid)return null;
   // Candidate edge penalties come exclusively from prefix moments above.
   // Retain the ink validation, without computing a second unused penalty.
   var value={row:row};edgeCache.set(key,value);return value;
  }
  function rows(plan){var out=[];for(var i=0;i<plan.lines.length;i++){var l=plan.lines[i],e=edge(l.from,l.to,i===plan.lines.length-1);if(!e)return null;
   // Plans are refined sequentially. Only numeric quality summaries survive;
   // reset their private edge scratch instead of cloning every native unit.
   var row=e.row;row.line=i;row.y=i*lineStep;row.items.forEach(function(t){t.delta=0;});out.push(row);
  }return out;}
  function refine(plan){var r=rows(plan);if(!r)return null;var result=optical.optimize(r,'combinada',river,true);return {quality:result.opticalAfter||optical.quality(r,'combinada',river),rows:r,accepted:result.accepted};}
  function countHyphens(plan){return plan.lines.filter(function(l){return l.hyphen;}).length;}
  function guarded(plan){var cost=uniformCost(input,plan,pointIndex);if(!Number.isFinite(cost)||plan.lines.length!==baseline.lines.length||countHyphens(plan)>countHyphens(baseline))return false;
   if(cost>baseline.cost+Math.min(.5,.05*Math.max(1,baseline.cost)))return false;
   if(plan.lines[plan.lines.length-1].width+1e-7<baseline.lines[baseline.lines.length-1].width)return false;
   plan.cost=cost;return true;
  }
  var budget={},candidates=[baseline],seen=new Set([signature(baseline)]);
  try{
   var initial=refine(baseline);if(!initial||!initial.quality)return keep('missing-projected-ink');
   var approximate=solve(Object.assign({},input,{edgePenalty:approximatePenalty}));
   function add(plan){if(!plan||seen.has(signature(plan))||!guarded(plan))return;seen.add(signature(plan));candidates.push(plan);}
   add(approximate);
   if(arm==='C'){
    var locals=[],checked=0;
    // One shifted boundary at a time, at most 48 proposals. This is a bounded
    // neighbourhood, not a claim to enumerate the k global shortest paths.
    for(var i=0;i+1<baseline.lines.length&&checked<48;i++){
     var boundary=input.points.findIndex(function(p){return p.offset===baseline.lines[i].to;});
     for(var direction=-1;direction<=1;direction+=2){checked++;var p=input.points[boundary+direction];if(!p||p.offset<=baseline.lines[i].from||p.offset>=baseline.lines[i+1].to)continue;
      var plan={lines:baseline.lines.map(function(l){return Object.assign({},l);}),cost:0};
      plan.lines[i].to=p.offset;plan.lines[i].hyphen=!!p.hyphen;plan.lines[i+1].from=p.offset;
      var one=input.measure(plan.lines[i].from,p.offset);if(!one)continue;plan.lines[i].width=one.naturalWidth===undefined?one.width:one.naturalWidth;
      var two=input.measure(p.offset,plan.lines[i+1].to);if(!two)continue;plan.lines[i+1].width=two.naturalWidth===undefined?two.width:two.naturalWidth;
      if(guarded(plan))locals.push(plan);
     }
    }
    locals.sort(function(a,b){return a.cost-b.cost||signature(a).localeCompare(signature(b));});
    for(var i=0;i<locals.length&&candidates.length<limits.alternatives;i++)add(locals[i]);
   }
   var best=baseline,bestQuality=initial.quality,comparisons=[];
   for(var i=1;i<candidates.length;i++){
    var candidate=candidates[i],result=refine(candidate);if(!result||!result.quality)continue;var q=result.quality;
    comparisons.push({breaks:signature(candidate),cost:candidate.cost,quality:q});
    var improvement=initial.quality.score-q.score;
    if(improvement<Math.max(.01,.02*initial.quality.score)||q.river>initial.quality.river*1.02+1e-9||q.inkVariance>initial.quality.inkVariance*1.02+1e-9)continue;
    var merit=q.score+.1*candidate.cost,bestMerit=bestQuality.score+.1*best.cost;
    if(merit<bestMerit-1e-9){best=candidate;bestQuality=q;}
   }
   if(best!==baseline)best.lines.forEach(function(l){l.left=model.opticalLeft[l.from]||0;l.right=model.opticalRight[l.to]||0;});
   records.set(paragraph,{arm:arm,changed:best!==baseline,alternatives:candidates.length,edgeVisits:visits,baselineBreaks:signature(baseline),selectedBreaks:signature(best),baselineCost:baseline.cost,selectedCost:best.cost,projectedBefore:initial.quality,projectedAfter:bestQuality,comparisons:comparisons});return best;
  }catch(error){if(error!==budget)throw error;return keep('edge-work-budget');}
 }
 function cacheRecord(p){var state=records.get(p);if(!state)return null;
  // Keep the original bounded numeric plan cache useful for Undo. Diagnostic
  // geometry is scratch; cache only the compact immutable decision metadata.
  var value={};['arm','changed','reason','baselineCost','selectedCost','alternatives','edgeVisits'].forEach(function(k){if(state[k]!==undefined)value[k]=state[k];});return Object.freeze(value);
 }
 function restoreRecord(p,value,plan){records.set(p,Object.assign({},value||{arm:mode(p.GetLogicDocument())},{cached:true,selectedBreaks:signature(plan)}));}
 var api={limits:limits,mode:mode,uniformCost:uniformCost,select:select,cacheRecord:cacheRecord,restoreRecord:restoreRecord,configure:function(doc,value){if(!/^[ABC]$/.test(value))throw Error('Unknown break experiment mode');settings.set(doc,value);},snapshot:function(p){var state=records.get(p);return state&&state.arm===mode(p.GetLogicDocument())?state:null;}};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root.AscWord)root.AscWord.OpticalBreakExperiment=api;
})(typeof window!=='undefined'?window:globalThis);

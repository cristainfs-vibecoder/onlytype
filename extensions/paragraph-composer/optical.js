/* Native optical quality, bounded candidate selection and final alignment.
 * Derived from the verified 813c79e kernels. Layout changes are transient.
 */
(function(root){
 'use strict';
 var Q=16384,measurer=null,planRecords=new WeakMap(),nativeRecords=new WeakMap(),capture=null,replay=null;
 var limits=Object.freeze({alternatives:4,units:4096,lines:128,edgeVisits:20000});
 var totals={paragraphs:0,optimizations:0,replays:0,optimizationMs:0,replayMs:0,failures:[]};
 var alignmentCache=new Map(),cacheBytes=0,cacheEntries=0,cacheHits=0,cacheMisses=0;
 var cacheLimit=1048576,cacheCount=256;
 var cacheOwners=new WeakMap(),ownerEntries=new Map(),nextOwner=0;
 function clock(){return root.performance?root.performance.now():Date.now();}
    function bounds(row) {
        var x=row.x,result=[];
        for(var i=0;i<row.items.length;i++) {
            var item=row.items[i],w=(item.q+(item.delta||0))/Q;
            if(item.space) result.push({left:x,right:x+w,center:x+w/2,natural:item.natural,word:i,item:item});
            x+=w;
        }
        return result;
    }
    function triple(rows,start,details,geometry) {
        var a=rows[start],b=rows[start+1],c=rows[start+2];
        if(!a||!b||!c||a.page!==b.page||b.page!==c.page) return 0;
        var dy=b.y-a.y,dz=c.y-b.y;
        if(!(dy>0&&dz>0)) return 0;
        var aa=geometry?geometry[start]:bounds(a),bb=geometry?geometry[start+1]:bounds(b),cc=geometry?geometry[start+2]:bounds(c),score=0;
        // Visible intervals are ordered left to right by native alignment.
        // Keep the original slope test and summation order, but never scan
        // pairs already known to lie outside its admissible diagonal band.
        var firstB=0;
        for(var i=0;i<aa.length;i++) {
            while(firstB<bb.length&&(bb[firstB].center-aa[i].center)/dy<-.35)firstB++;
            for(var j=firstB;j<bb.length;j++) {
            var u=aa[i],v=bb[j],slope=(v.center-u.center)/dy;
            if(slope>.35) break;
            if(Math.abs(slope)>.35) continue;
            var lo=Math.max(u.left+slope*dy,v.left),hi=Math.min(u.right+slope*dy,v.right);
            if(hi<=lo) continue;
            var near=details?[]:null,first=0,second=0,third=0;
            // Binary search uses the same shifted-right comparison as the
            // overlap test. The original arithmetic still decides inclusion.
            var low=0,high=cc.length;
            while(low<high){var mid=(low+high)>>>1;if(cc[mid].right-slope*dz<=lo)low=mid+1;else high=mid;}
            for(var k=low;k<cc.length;k++) {
                if(cc[k].left-slope*dz>=hi)break;
                var w=cc[k],left=Math.max(lo,w.left-slope*dz),right=Math.min(hi,w.right-slope*dz);
                if(right<=left) continue;
                var width=right-left,natural=Math.max(.001,Math.min(u.natural,v.natural,w.natural)),strength=width/natural;
                if(strength<.20) continue;
                var value=strength*strength;
                if(details) near.push({score:value,strength:strength,width:width,indices:[i,j,k],slope:slope});
                else if(value>first){third=second;second=first;first=value;}
                else if(value>second){third=second;second=value;}
                else if(value>third)third=value;
            }
            // Trials need the same three scores, without allocating diagnostic
            // objects or sorting every matching continuation.
            if(!details){score+=first;score+=second;score+=third;}
            else {
                near.sort(function(x,y){return y.score-x.score||x.indices[2]-y.indices[2];});
                for(var n=0;n<Math.min(3,near.length);n++) {
                    score+=near[n].score;
                    details.push(Object.assign({start:start,page:a.page},near[n]));
                }
            }
        }
        }
        return score;
    }
    function analyze(rows) {
        var corridors=[],score=0,geometry=rows.map(bounds);
        for(var i=0;i+2<rows.length;i++)score+=triple(rows,i,corridors,geometry);
        var chains=[];
        corridors.sort(function(a,b){return a.start-b.start||b.score-a.score;});
        for(var k=0;k<corridors.length;k++) {
            var river=corridors[k],parent=null;
            for(var n=chains.length-1;n>=0;n--) {
                var end=chains[n].tail;
                if(end.start<river.start-1)break;
                if(end.start===river.start-1&&end.indices[1]===river.indices[0]&&end.indices[2]===river.indices[1]
                    &&Math.abs(end.slope-river.slope)<.12){parent=chains[n];break;}
            }
            if(parent){parent.length++;parent.tail=river;parent.intensity+=river.score;parent.minWidth=Math.min(parent.minWidth,river.width);}
            else chains.push({length:3,tail:river,intensity:river.score,minWidth:river.width,page:river.page});
        }
        return {score:score,corridors:corridors,count:chains.length,longest:chains.reduce(function(m,c){return Math.max(m,c.length);},0),
            strongest:chains.reduce(function(m,c){return Math.max(m,c.intensity);},0),chains:chains.map(function(c){return {lines:c.length,intensity:c.intensity,width:c.minWidth,page:c.page};})};
    }
    function score(rows) {
        // Same top-three contributions and summation order as analyze. A
        // speculative plan needs the score, not allocated diagnostic chains.
        var geometry=rows.map(bounds),value=0;
        for(var i=0;i+2<rows.length;i++)value+=triple(rows,i,null,geometry);
        return value;
    }
 function measure(item,cache){
  if(!item.GetGrapheme||!(item.GetWidth()>0))return null;
  var id=item.GetGrapheme(),size=((item.Flags>>>16)&65535)/64;
  if(!(size>0)||id===root.AscFonts.NO_GRAPHEME)return null;
  var key=id+':'+size;if(cache.has(key))return cache.get(key);
  if(!measurer){measurer=new root.AscCommon.CTextMeasurer();measurer.Init();}
  var canonical=root.AscFonts.MEASURE_FONTSIZE||576;
  var box=root.AscFonts.GetGraphemeBBox(id,canonical,72,measurer),scale=size/canonical*25.4/72;
  var value=box&&Number.isFinite(box.minX)&&Number.isFinite(box.maxX)&&box.maxX>box.minX?{inkLeft:box.minX*scale,inkRight:box.maxX*scale}:null;
  cache.set(key,value);return value;
 }
 function setup(rows,river){
  var geometry=rows.map(river.bounds),valid=true;
  geometry.forEach(function(spaces,ri){var row=rows[ri],mean=0,n=0;
   spaces.forEach(function(s){var prev=s.word-1,next=s.word+1;
    while(prev>=0&&row.items[prev].q===0)prev--;
    while(next<row.items.length&&row.items[next].q===0)next++;
    var a=row.items[prev],b=row.items[next];
    s.measured=!!(a&&b&&Number.isFinite(a.inkRight)&&Number.isFinite(b.inkLeft));
    if(!s.measured){if(s.item.mutable&&!row.last)valid=false;return;}
    s.bearingLeft=a.q/Q-a.inkRight;s.bearingRight=b.inkLeft;
    s.extra=s.bearingLeft+s.bearingRight;s.baseLeft=s.left;s.shiftQ=0;
    if(s.item.mutable&&!row.last){mean+=s.item.q/Q+s.extra;n++;}
   });
   row.opticalTarget=n?mean/n:0;
  });
  return {geometry:geometry,valid:valid};
 }
 function rowQuality(row,spaces){
  var ink=0,rough=0,changes=0,shiftCost=0,shift=0,previous=null;
  spaces.forEach(function(s){if(!s.measured||!s.item.mutable||row.last)return;
   var t=s.item,gap=(t.q+(t.delta||0))/Q+s.extra,scale=Math.max(.01,t.natural);
   ink+=Math.pow((gap-row.opticalTarget)/scale,2);
   if(previous!==null)rough+=Math.pow((gap-previous)/scale,2);
   previous=gap;changes+=Math.pow((t.delta||0)/(Q*scale),2);
  });
  // Transfer between adjacent spaces moves the intervening word, not its glyphs.
  var inWord=false;
  row.items.forEach(function(t){if(t.space){shift+=(t.delta||0)/Q;inWord=false;}
   else if(t.text&&t.text!=='\r'&&!inWord){shiftCost+=Math.pow(shift/row.em,2);inWord=true;}});
  return {inkVariance:ink,roughness:rough,changePenalty:changes,shiftPenalty:shiftCost,
   score:ink+.1*rough+.25*changes+.1*shiftCost};
 }
 function texture(rows,geometry,start){
  var first=rows[start];if(!first)return 0;
  var bins=new Map(),width=Math.max(.01,first.em),count=0,total=0;
  for(var ri=start;ri<Math.min(rows.length,start+3);ri++){
   if(rows[ri].page!==first.page)break;count++;
   geometry[ri].forEach(function(s){if(!s.measured)return;
    var left=s.left-s.bearingLeft,right=s.right+s.bearingRight;
    for(var bin=Math.floor(left/width);bin<=Math.floor(right/width);bin++){
     var overlap=Math.max(0,Math.min(right,(bin+1)*width)-Math.max(left,bin*width))/width;
     bins.set(bin,(bins.get(bin)||0)+overlap);
    }
   });
  }
  if(count<2)return 0;
  // Penalize broad white concentrations across neighbouring lines, including
  // configurations which have no three-line corridor in the river detector.
  bins.forEach(function(value){total+=Math.pow(Math.max(0,value/count-.25),2);});
  return total;
 }
 function textureFields(rows,geometry){
  return rows.map(function(first,start){var field={bins:new Map(),width:Math.max(.01,first.em),count:0,end:start,score:0};
   for(var ri=start;ri<Math.min(rows.length,start+3)&&rows[ri].page===first.page;ri++){field.count++;field.end=ri;}
   if(field.count<2)return field;
   for(var ri=start;ri<=field.end;ri++)geometry[ri].forEach(function(s){if(s.measured)fill(field,s.left-s.bearingLeft,s.right+s.bearingRight,1);});
   return field;
  });
 }
 function fill(field,left,right,sign){
  if(field.count<2)return;
  for(var bin=Math.floor(left/field.width);bin<=Math.floor(right/field.width);bin++){
   var overlap=Math.max(0,Math.min(right,(bin+1)*field.width)-Math.max(left,bin*field.width))/field.width;
   if(!overlap)continue;
   var entry=field.bins.get(bin);
   if(!entry){entry={coverage:0,cost:0};field.bins.set(bin,entry);}
   var next=(entry.coverage||0)+sign*overlap,cost=Math.pow(Math.max(0,next/field.count-.25),2);
   // count is fixed for this three-line field. Its previous bin penalty is
   // exact scratch state; recomputing it on every reversible trial is wasted.
   field.score+=cost-entry.cost;entry.coverage=next;entry.cost=cost;
  }
 }
 function diagnostics(rows,geometry,river,combined,analysis){
  var result={inkVariance:0,roughness:0,changePenalty:0,shiftPenalty:0,texture:0};
  rows.forEach(function(row,i){var v=rowQuality(row,geometry[i]);Object.keys(v).forEach(function(k){if(k!=='score')result[k]+=v[k];});result.texture+=texture(rows,geometry,i);});
  result.river=(analysis||river.analyze(rows)).score;
  result.score=result.inkVariance+.1*result.roughness+.25*result.changePenalty+.1*result.shiftPenalty+.04*result.texture+(combined ? .35*result.river:0);
  return result;
 }
 function refine(rows,scoreOnly,percent){
  if(percent===undefined)percent=10;
  var before=scoreOnly?{score:river.score(rows)}:river.analyze(rows),none={before:before,after:before,changed:0,accepted:false};
  if(!percent||!rows.length||rows.length>128)return none;
  var fraction=percent/100,stepFraction=fraction/2;
  var data=setup(rows,river),geometry=data.geometry;if(!data.valid)return none;
  var combined=true,initial=diagnostics(rows,geometry,river,combined,before),coordinates=[],fields=textureFields(rows,geometry),rowCosts=rows.map(function(row,i){return rowQuality(row,geometry[i]).score;});
  geometry.forEach(function(spaces,ri){var previous=null;spaces.forEach(function(s){if(!s.measured||!s.item.mutable||rows[ri].last)return;s.previous=previous;if(previous)previous.next=s;previous=s;});if(rows[ri].last)return;
   for(var i=0;i+1<spaces.length;i++){var l=spaces[i],r=spaces[i+1];
    if(l.measured&&r.measured&&l.item.mutable&&r.item.mutable)coordinates.push({row:ri,index:i,left:l.item,right:r.item,shift:0,motion:0,hasWord:rows[ri].items.slice(l.word+1,r.word).some(function(t){return !!t.text&&t.text!=='\r';})});}
  });
  function local(ri){var value=rowCosts[ri];
   for(var j=Math.max(0,ri-2);j<=ri;j++)if(ri<=fields[j].end)value+=.04*fields[j].score;
   if(combined)value+=.35*river.riverNeighborhood(rows,ri,geometry);
   return value;
  }
  function gap(s){return (s.item.q+(s.item.delta||0))/Q+s.extra;}
  function ink(s,target){var t=s.item;return Math.pow((gap(s)-target)/Math.max(.01,t.natural),2)+.25*Math.pow((t.delta||0)/(Q*Math.max(.01,t.natural)),2);}
  function edge(s){return s&&s.previous? .1*Math.pow((gap(s)-gap(s.previous))/Math.max(.01,s.item.natural),2):0;}
  function affected(co,l,r){
   var target=rows[co.row].opticalTarget;
   return ink(l,target)+ink(r,target)+edge(l)+edge(r)+edge(r.next)+(co.hasWord ? .1*Math.pow(co.motion/(Q*rows[co.row].em),2):0);
  }
  function move(co,d){
   var l=geometry[co.row][co.index],r=geometry[co.row][co.index+1],previousCost=affected(co,l,r);
   for(var j=Math.max(0,co.row-2);j<=co.row;j++)if(co.row<=fields[j].end){fill(fields[j],l.left-l.bearingLeft,l.right+l.bearingRight,-1);fill(fields[j],r.left-r.bearingLeft,r.right+r.bearingRight,-1);}
   co.left.delta=(co.left.delta||0)+d;co.right.delta=(co.right.delta||0)-d;co.motion+=d;
   r.shiftQ+=d;r.left=r.baseLeft+r.shiftQ/Q;
   l.right=l.left+(co.left.q+co.left.delta)/Q;l.center=(l.left+l.right)/2;
   r.right=r.left+(co.right.q+co.right.delta)/Q;r.center=(r.left+r.right)/2;rowCosts[co.row]+=affected(co,l,r)-previousCost;
   for(var j=Math.max(0,co.row-2);j<=co.row;j++)if(co.row<=fields[j].end){fill(fields[j],l.left-l.bearingLeft,l.right+l.bearingRight,1);fill(fields[j],r.left-r.bearingLeft,r.right+r.bearingRight,1);}
  }
  function allowed(t,d){var next=(t.delta||0)+d;return Math.abs(next)<=Math.floor(fraction*t.natural*Q)&&t.q+next>=Math.ceil(t.natural*Q-1e-7);}
  var changed=0;
  // One bounded coordinate sweep: extra passes cost more than the measured
  // interactive budget in the 111-line pilot. This is not a global optimum.
  {
   var lastRow=-1,lastCost=0;
   coordinates.forEach(function(co){var limit=Math.floor(stepFraction*rows[co.row].em*Q),step=Math.max(1,Math.floor(Math.min(co.left.natural,co.right.natural)*Q*stepFraction));
    var best=co.row===lastRow?lastCost:local(co.row),chosen=0;
    for(var sign=-1;sign<=1;sign+=2){var d=sign*step;if(Math.abs(co.shift+d)>limit||!allowed(co.left,d)||!allowed(co.right,-d))continue;
     move(co,d);var cost=local(co.row);move(co,-d);if(cost<best-1e-9){best=cost;chosen=d;}}
    if(chosen){move(co,chosen);co.shift+=chosen;changed++;}lastRow=co.row;lastCost=best;
   });
  }
  var afterAnalysis=scoreOnly?{score:river.score(rows)}:river.analyze(rows),after=diagnostics(rows,geometry,river,combined,afterAnalysis),accepted=changed>0&&after.score<initial.score*.99;
  rows.forEach(function(row){var sum=0;row.items.forEach(function(t){sum+=t.delta||0;if(Math.abs(sum)>.05*row.em*Q+1)accepted=false;});if(sum!==0)accepted=false;});
  if(!accepted){rows.forEach(function(row){row.items.forEach(function(t){t.delta=0;});});after=initial;changed=0;}
  return {before:before,after:accepted?afterAnalysis:before,changed:changed,accepted:accepted,
   opticalBefore:initial,opticalAfter:after,coordinates:coordinates.length,penalty:after.changePenalty*.25+after.shiftPenalty*.1};
 }
 var river={bounds:bounds,analyze:analyze,score:score,riverNeighborhood:function(rows,index,geometry){var value=0;for(var i=Math.max(0,index-2);i<=index&&i+2<rows.length;i++)value+=triple(rows,i,null,geometry);return value;}};
 var optical={measure:measure,refine:refine,quality:function(rows){var state=setup(rows,river);return state.valid?diagnostics(rows,state.geometry,river,true):null;}};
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
   cost+=1+(last?0:ratio*ratio)+(m.widthPenalty||0);if(previous!==null&&!last)cost+=.25*Math.pow(ratio-previous,2);
   previous=ratio;from=line.to;
  }
  return from===input.points[input.points.length-1].offset?cost:Infinity;
 }
 function select(input,model,paragraph,baseline,solve,percent){
  var doc=paragraph.GetLogicDocument();
  var pr=paragraph.Get_CompiledPr2(false).ParaPr;
  if(pr.ParagraphComposer!==true){planRecords.delete(paragraph);return baseline;}
  function keep(why){planRecords.set(paragraph,{version:1,changed:false,reason:why,baselineCost:baseline.cost});return baseline;}
  if(!input.justify||!model.units.length||model.units.length>limits.units||baseline.lines.length>limits.lines)return keep('bounded-or-unsupported');
  // Keep references, nested hyperlinks, non-ASCII spaces and non-body native
  // contexts in the existing solver; they are not supported by D's replay.
  if(model.references&&model.references.length||model.units.some(function(u){return u.runPath||!u.item.GetCodePoint||u.space&&u.item.GetCodePoint()!==32;}))return keep('unsupported-replay-content');
  var inkCache=new Map(),units=[],visits=0,edgeCache=new Map(),runHeights=new Map(),nativeHeight=null;
  var pointIndex=new Map(input.points.map(function(p){return [p.offset,p];}));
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
  // Ranking must use this native pass, not a previous Pages layout.
  if(!Number.isFinite(input.originX))return keep('unknown-native-origin');
  if(!Number.isFinite(input.availableHeight)||baseline.lines.length*lineStep+2*nativeHeight>input.availableHeight)return keep('unbounded-page-projection');
  var baseX=input.originX;
  function edge(from,to,last){
   var key=from+':'+to+':'+last,known=edgeCache.get(key);if(known)return known;
   var end=to;while(end>from&&units[end-1].space)end--;
   visits+=end-from;if(visits>limits.edgeVisits)throw budget;
   var m=input.measure(from,to);if(!m)return null;
   var measured={width:m.width,naturalWidth:m.naturalWidth,spaceWidth:m.spaceWidth};
   var widthScale=m.widthScale||1;
   var cap=from===0?input.firstWidth:input.width;
   if(measured.width>cap+.001)return null;
   var n=0;for(var i=from;i<end;i++)if(units[i].space)n++;
   var natural=measured.naturalWidth===undefined?measured.width:measured.naturalWidth;
   // Condensation and intra-word shaping remain native. This first experiment
   // declines speculative candidates whose exact ink geometry is unavailable.
   if(natural>cap+.001||model.hyphens.has(from)&&model.hyphens.has(to)&&model.wordStart[from]===model.wordStart[to-1])return null;
   var extra=!last&&n?(cap-natural)/n:0,items=[];
   for(var i=from;i<to;i++){
    var t=Object.assign({},units[i]);
    if(widthScale!==1){
     t.natural*=widthScale;t.q=Math.round(t.natural*Q);
     if(Number.isFinite(t.inkLeft))t.inkLeft*=widthScale;
     if(Number.isFinite(t.inkRight))t.inkRight*=widthScale;
    }
    t.mutable=!!(t.space&&i<end&&!last);t.delta=0;
    if(t.space)t.q=i<end?Math.max(0,Math.floor((t.natural+extra)*Q)):0;
    items.push(t);
   }
   if(items.length){
    items[0].q+=Math.round((model.suffixAdjust.get(from)||0)*Q*widthScale);
    var tail=items[end-from-1];if(tail){tail.q+=Math.round(((model.prefixAdjust.get(to)||0)+(model.hyphens.get(to)||0))*Q*widthScale);tail.hyphen=model.hyphens.has(to);}
   }
   var row={x:baseX+(from===0?input.width-input.firstWidth:0)-(model.opticalLeft[from]||0)*widthScale,y:0,page:0,em:em,last:last,items:items};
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
  function refine(plan){var r=rows(plan);if(!r)return null;var result=optical.refine(r,true,percent);return {quality:result.opticalAfter||optical.quality(r),rows:r,accepted:result.accepted};}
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
   {
    var locals=[],checked=0;
    // One shifted boundary at a time, at most 48 proposals. This is a bounded
    // neighbourhood, not a claim to enumerate the k global shortest paths.
    for(var i=0;i+1<baseline.lines.length&&checked<48;i++){
     var boundary=input.points.findIndex(function(p){return p.offset===baseline.lines[i].to;});
     for(var direction=-1;direction<=1;direction+=2){checked++;var p=input.points[boundary+direction];if(!p||p.offset<=baseline.lines[i].from||p.offset>=baseline.lines[i+1].to)continue;
      var plan={lines:baseline.lines.map(function(l){return Object.assign({},l);}),cost:0};
      plan.lines[i].to=p.offset;plan.lines[i].hyphen=!!p.hyphen;plan.lines[i+1].from=p.offset;
      var one=input.measure(plan.lines[i].from,p.offset);if(!one)continue;plan.lines[i].width=one.naturalWidth===undefined?one.width:one.naturalWidth;
      if(input.widthAdjustment)plan.lines[i].widthScale=one.widthScale;
      var two=input.measure(p.offset,plan.lines[i+1].to);if(!two)continue;plan.lines[i+1].width=two.naturalWidth===undefined?two.width:two.naturalWidth;
      if(input.widthAdjustment)plan.lines[i+1].widthScale=two.widthScale;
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
   planRecords.set(paragraph,{version:1,changed:best!==baseline,alternatives:candidates.length,edgeVisits:visits,baselineBreaks:signature(baseline),selectedBreaks:signature(best),baselineCost:baseline.cost,selectedCost:best.cost,projectedBefore:initial.quality,projectedAfter:bestQuality,comparisons:comparisons});return best;
  }catch(error){if(error!==budget)throw error;return keep('edge-work-budget');}
 }
 function cacheRecord(p){var state=planRecords.get(p);if(!state)return null;
  // Keep the original bounded numeric plan cache useful for Undo. Diagnostic
  // geometry is scratch; cache only the compact immutable decision metadata.
  var value={};['version','changed','reason','baselineCost','selectedCost','alternatives','edgeVisits'].forEach(function(k){if(state[k]!==undefined)value[k]=state[k];});return Object.freeze(value);
 }
 function restoreRecord(p,value,plan){planRecords.set(p,Object.assign({},value||{version:1},{cached:true,selectedBreaks:signature(plan)}));}
 // Cache only the pure refinement of freshly captured native geometry. Native
 // measuring, shaping, alignment and replay still run. The hash is a bucket
 // index, never an equality test: compare every numeric input before reuse.
 // No paragraph, run, glyph object, font handle or document is retained here.
 function itemFlags(t){return (t.space?1:0)|(t.mutable?2:0)|(t.text&&t.text!=='\r'?4:0)|(t.hyphen?8:0);}
 function cacheKey(rows){
  var hash=2166136261,count=0;
  function mix(value){hash=Math.imul(hash^((value*Q)|0),16777619);}
  for(var i=0;i<rows.length;i++){
   var r=rows[i];count+=r.items.length;
   mix(r.items.length);mix(r.x);mix(r.y);mix(r.page);mix(r.em);mix(r.last?1:0);mix(r.line);mix(r.relativePage);
   for(var j=0;j<r.items.length;j++){
    var t=r.items[j];if(t.delta||!Number.isFinite(t.q)||!Number.isFinite(t.natural))return null;
    mix(t.q);mix(t.natural);mix(t.inkLeft);mix(t.inkRight);mix(itemFlags(t));
   }
  }
  // Refuse oversized entries before allocating the numeric snapshot.
  if(count*37+rows.length*64>cacheLimit)return null;
  return {key:rows.length+':'+count+':'+hash,count:count};
 }
 function cacheNumbers(rows,entry,write){
  var at=0,item=0,values=entry.values,flags=entry.flags;
  function number(value){
   value=value===undefined?NaN:value;
   if(write){values[at++]=value;return true;}
   return Object.is(values[at++],value);
  }
  for(var i=0;i<rows.length;i++){
   var r=rows[i];
   if(!number(r.items.length)||!number(r.x)||!number(r.y)||!number(r.page)||!number(r.em)||!number(r.last?1:0)||!number(r.line)||!number(r.relativePage))return false;
   for(var j=0;j<r.items.length;j++){
    var t=r.items[j],f=itemFlags(t);
    if(!number(t.q)||!number(t.natural)||!number(t.inkLeft)||!number(t.inkRight))return false;
    if(write)flags[item++]=f;else if(flags[item++]!==f)return false;
   }
  }
  return true;
 }
 function dropEntry(entry){
  var bucket=alignmentCache.get(entry.key),index=bucket.indexOf(entry);bucket.splice(index,1);
  if(!bucket.length)alignmentCache.delete(entry.key);
  var owned=ownerEntries.get(entry.owner);owned.splice(owned.indexOf(entry),1);if(!owned.length)ownerEntries.delete(entry.owner);
  cacheBytes-=entry.bytes;cacheEntries--;
 }
 function touchEntry(entry){
  var bucket=alignmentCache.get(entry.key);alignmentCache.delete(entry.key);alignmentCache.set(entry.key,bucket);
  var owned=ownerEntries.get(entry.owner);owned.splice(owned.indexOf(entry),1);owned.push(entry);
 }
 function refineCaptured(rows,paragraph,percent){
  var owner=cacheOwners.get(paragraph);if(owner===undefined){owner=++nextOwner;cacheOwners.set(paragraph,owner);}
  var owned=ownerEntries.get(owner),count=0;for(var i=0;i<rows.length;i++)count+=rows[i].items.length;
  var minimum=count*37+rows.length*64+128;
  var doc=paragraph.GetLogicDocument(),active=doc.GetCurrentParagraph&&doc.GetCurrentParagraph()===paragraph;
  // A long forward layout must not churn a small cache with hundreds of
  // one-use paragraphs. Give the editing paragraph priority; retain at most
  // two recent geometries per admitted paragraph (the edit and its Undo).
  if(!owned&&!active&&(cacheBytes+minimum>cacheLimit||cacheEntries>=cacheCount)){cacheMisses++;return refine(rows,false,percent);}
  var key=cacheKey(rows);if(key)key.key=owner+':'+percent+':'+key.key;
  var bucket=key&&alignmentCache.get(key.key);
  if(bucket)for(var i=0;i<bucket.length;i++){
   var entry=bucket[i];if(!cacheNumbers(rows,entry,false))continue;
   // Fresh native elements receive numeric deltas, never stale element IDs.
   var at=0;for(var r=0;r<rows.length;r++)for(var j=0;j<rows[r].items.length;j++)rows[r].items[j].delta=entry.deltas[at++];
   touchEntry(entry);cacheHits++;
   return JSON.parse(entry.result);
  }
  cacheMisses++;
  var result=refine(rows,false,percent);if(!key||!active&&(!owned||owned.length<2)&&cacheBytes+minimum>cacheLimit)return result;
  var entry={key:key.key,owner:owner,values:new Float64Array(rows.length*8+key.count*4),flags:new Uint8Array(key.count),deltas:new Int32Array(key.count),result:JSON.stringify(result)};
  cacheNumbers(rows,entry,true);
  var at=0;for(var r=0;r<rows.length;r++)for(var j=0;j<rows[r].items.length;j++){
   var delta=rows[r].items[j].delta||0;if((delta|0)!==delta)return result;entry.deltas[at++]=delta;
  }
  entry.bytes=entry.values.byteLength+entry.flags.byteLength+entry.deltas.byteLength+entry.result.length*2+128;
  if(entry.bytes>cacheLimit)return result;
  // Avoid serialization/admission churn for new, inactive paragraphs once
  // the actual encoded result (including diagnostics) exceeds the budget.
  if(!active&&!owned&&cacheBytes+entry.bytes>cacheLimit)return result;
  if(owned&&owned.length>=2)dropEntry(owned[0]);
  // Bucket eviction also bounds adversarial hash collisions. Geometry remains
  // a full equality check even when two inputs have the same coarse hash.
  while(cacheEntries>=cacheCount||cacheBytes+entry.bytes>cacheLimit){
   var oldest=alignmentCache.keys().next().value;dropEntry(alignmentCache.get(oldest)[0]);
  }
  bucket=alignmentCache.get(key.key)||[];bucket.push(entry);alignmentCache.delete(key.key);alignmentCache.set(key.key,bucket);
  owned=ownerEntries.get(owner)||[];owned.push(entry);ownerEntries.set(owner,owned);
  cacheBytes+=entry.bytes;cacheEntries++;return result;
 }
    function eligible(p,pr){return pr.ParagraphComposer===true&&p.Parent===p.GetLogicDocument()&&pr.Jc===3&&!pr.Bidi&&root.AscWord.ParagraphComposer.hasPlan(p)
        &&p.Content.every(function(run){return run instanceof root.AscWord.ParaRun&&run.Content.every(function(t){return t.IsText()||t.IsSpace()&&t.GetCodePoint()===32||t.IsParaEnd();});});}
    function alignmentSnapshot(p) {
        var state=nativeRecords.get(p);if(!state)return null;
        return {mode:state.mode,result:state.result&&{before:state.result.before,after:state.result.after,changed:state.result.changed,accepted:state.result.accepted,penalty:state.result.penalty,opticalBefore:state.result.opticalBefore,opticalAfter:state.result.opticalAfter},
            rows:state.rows.map(function(row){var x=row.x,items=row.items.map(function(t){var q=t.q+(t.delta||0),v={text:t.text,space:t.space,mutable:t.mutable,natural:t.natural,x:x,width:q/Q,q:q,baselineQ:t.q,deltaQ:t.delta||0,hyphen:t.hyphen,inkLeft:t.inkLeft,inkRight:t.inkRight};x+=q/Q;return v;});
                return {line:row.line,page:row.page,relativePage:row.relativePage,x:row.x,y:row.y,em:row.em,last:row.last,items:items,
                    sumQ:items.reduce(function(v,t){return v+t.q;},0),baselineSumQ:items.reduce(function(v,t){return v+t.baselineQ;},0)};})};
    }
 var api={limits:limits,select:select,refine:refine,quality:optical.quality,uniformCost:uniformCost,
  cacheRecord:cacheRecord,restoreRecord:restoreRecord,
  snapshot:function(p){return p.Get_CompiledPr2(false).ParaPr.ParagraphComposer===true?planRecords.get(p)||null:null;},alignmentSnapshot:alignmentSnapshot,
  stats:function(){return JSON.parse(JSON.stringify(Object.assign({},totals,{cacheHits:cacheHits,cacheMisses:cacheMisses,cacheBytes:cacheBytes,cacheEntries:cacheEntries})));}};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
    if(!root.AscWord)root.AscWord={};
    if(!root.AscWord.Paragraph||!root.AscWord.Paragraph.AlignRecalcState){root.AscWord.ParagraphOptical=api;return;}
    if(root.AscWord.ParagraphOptical)throw Error('Optical alignment hooks already installed');
    var PP=root.AscWord.Paragraph.prototype,AP=root.AscWord.Paragraph.AlignRecalcState.prototype;
    var originalAlign=PP.private_RecalculateLineAlign,originalElement=AP.handleBidiFlowRunElement;
    AP.handleBidiFlowRunElement=function(data,direction){
        if(!capture&&!replay)return originalElement.call(this,data,direction);
        var element=data[1],x=this.X,space=element.IsSpace&&element.IsSpace(),mutable=space&&this.SpacesSkip===0&&this.SpacesCounter>0;
        var delta=replay&&mutable&&replay.deltas.get(element)||0;
        var out=originalElement.call(this,data,direction);
        if(delta&&mutable){element.WidthVisible+=delta;this.X+=delta/Q;this.LastW+=delta/Q;}
        if(capture&&this.Paragraph===capture.paragraph){
            if(capture.run!==data[2]){
                capture.run=data[2];var size=data[2].Get_CompiledPr(false).FontSize;
                capture.em=size>0?size*25.4/72:null;
            }
            var cp=element.GetCodePoint&&element.GetCodePoint();
            var text=element.IsParaEnd()?'\r':cp===undefined?'':String.fromCodePoint(cp);
            capture.row.items.push({element:element,text:text,space:!!space,mutable:!!mutable,natural:element.GetWidth(),q:Math.round(element.GetWidthVisible()*Q),
                hyphen:!!(element.IsTemporaryHyphenAfter&&element.IsTemporaryHyphenAfter()),delta:0});
            var ink=measure(element,capture.inkCache);
            if(ink){
                var sample=capture.row.items[capture.row.items.length-1],widthScale=this.ComposerWidthScale||1;
                Object.assign(sample,ink);
                if(widthScale!==1){sample.inkLeft*=widthScale;sample.inkRight*=widthScale;}
            }
            if(capture.em!==null)capture.row.em=capture.em;
        }
        return out;
    };
    PP.private_RecalculateLineAlign=function(line,page,wrap,pr,fast){
        if(replay || root.AscWord.LastLineAdjustment?.isTrial(this))return originalAlign.apply(this,arguments);
        var doc=this.GetLogicDocument(),percent=root.AscWord.ParagraphComposer.redistribution(pr),mode='combinada';
        if(!percent){
            // The native pass already visits each paragraph. Release inactive
            // diagnostic geometry here, without another document traversal.
            if(line===0){nativeRecords.delete(this);planRecords.delete(this);}
            return originalAlign.apply(this,arguments);
        }
        if(this.Lines[line].Ranges.length!==1){nativeRecords.delete(this);return originalAlign.apply(this,arguments);}
        var epoch=doc.GetRecalcId?doc.GetRecalcId():null,state=nativeRecords.get(this);
        // Native eligibility and the style profile are unchanged within one
        // alignment pass. Recheck at its first line, never across a new pass.
        if(line===0){
            if(!eligible(this,pr)){nativeRecords.delete(this);planRecords.delete(this);return originalAlign.apply(this,arguments);}
            state={mode:mode,percent:percent,rows:[],result:null,epoch:epoch,wrap:wrap,inkCache:new Map()};nativeRecords.set(this,state);
        }
        if(!state||state.percent!==percent||state.epoch!==epoch||state.wrap!==wrap||pr.Jc!==3||pr.Bidi||!root.AscWord.ParagraphComposer.hasPlan(this)){
            nativeRecords.delete(this);planRecords.delete(this);return originalAlign.apply(this,arguments);
        }
        if(line!==state.rows.length){nativeRecords.delete(this);return originalAlign.apply(this,arguments);}
        // A later page can rebuild the plan with different optical edges.
        // Keep the geometry supplied to native alignment for this line.
        var edges=root.AscWord.ParagraphComposer.opticalEdges(this,line,0);
        var geometry={left:edges.left||0,right:edges.right||0,xStart:wrap.XStart};
        var row={line:line,relativePage:page,page:this.GetAbsolutePage(page),x:0,y:this.Pages[page].Y+this.Lines[line].Y,em:12*25.4/72,last:wrap.End===true,items:[],geometry:geometry};
        capture={paragraph:this,row:row,mode:mode,inkCache:state.inkCache,run:null,em:null};var result;
        try{result=originalAlign.call(this,line,page,wrap,pr,fast,geometry);}finally{capture=null;}
        row.x=this.Lines[line].Ranges[0].XVisible;state.rows[line]=row;
        if(!row.last||state.rows.some(function(r){return !r;}))return result;
        var start=clock();state.result=refineCaptured(state.rows,this,percent);totals.optimizationMs+=clock()-start;totals.optimizations++;totals.paragraphs++;
        if(!state.result.accepted)return result;
        var deltas=new WeakMap();state.rows.forEach(function(r){r.items.forEach(function(t){if(t.delta)deltas.set(t.element,t.delta);});});
        var savedLine=wrap.Line,savedRange=wrap.Range;start=clock();replay={deltas:deltas};
        try{for(var i=0;i<state.rows.length;i++){
            var previous=state.rows[i];
            // Plain-text single-range alignment resets page/range state on
            // each call. Unchanged rows already have their exact native result.
            // Always replay the final row to leave native cursor state intact.
            if(i===state.rows.length-1||previous.items.some(function(t){return t.delta;})){
                wrap.Line=i;wrap.Range=0;
                originalAlign.call(this,i,previous.relativePage,wrap,pr,false,previous.geometry);totals.replays++;
            }
            for(var j=0;j<previous.items.length;j++){
                var t=previous.items[j];
                if(t.element.GetWidth()!==t.natural||Math.round(t.element.GetWidthVisible()*Q)!==t.q+(t.delta||0))throw Error('Optical native-geometry invariant failed');
            }
        }}catch(error){totals.failures.push(error.message);throw error;}
        finally{replay=null;wrap.Line=savedLine;wrap.Range=savedRange;totals.replayMs+=clock()-start;}
        return result;
    };
    api.uninstall=function(){PP.private_RecalculateLineAlign=originalAlign;AP.handleBidiFlowRunElement=originalElement;planRecords=new WeakMap();nativeRecords=new WeakMap();alignmentCache.clear();ownerEntries.clear();cacheOwners=new WeakMap();cacheBytes=0;cacheEntries=0;delete root.AscWord.ParagraphOptical;};
    root.AscWord.ParagraphOptical=api;
})(typeof window!=='undefined'?window:globalThis);

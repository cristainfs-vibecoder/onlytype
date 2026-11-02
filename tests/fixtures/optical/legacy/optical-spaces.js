/* Experimental post-break optical spacing. Not part of the maintained SDK.
 * Native shaped-ink bounding boxes are a contour proxy, not raster silhouettes.
 */
(function(root){
 'use strict';
 var Q=16384,measurer=null;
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
 function optimize(rows,mode,river,scoreOnly){
  var before=scoreOnly?{score:river.score(rows)}:river.analyze(rows),none={before:before,after:before,changed:0,accepted:false};
  if((mode!=='optica'&&mode!=='combinada')||!rows.length||rows.length>128)return none;
  var data=setup(rows,river),geometry=data.geometry;if(!data.valid)return none;
  var combined=mode==='combinada',initial=diagnostics(rows,geometry,river,combined,before),coordinates=[],fields=textureFields(rows,geometry),rowCosts=rows.map(function(row,i){return rowQuality(row,geometry[i]).score;});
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
  function allowed(t,d){var next=(t.delta||0)+d;return Math.abs(next)<=Math.floor(.1*t.natural*Q)&&t.q+next>=Math.ceil(t.natural*Q-1e-7);}
  var changed=0;
  // One bounded coordinate sweep: extra passes cost more than the measured
  // interactive budget in the 111-line pilot. This is not a global optimum.
  {
   var lastRow=-1,lastCost=0;
   coordinates.forEach(function(co){var limit=Math.floor(.05*rows[co.row].em*Q),step=Math.max(1,Math.floor(Math.min(co.left.natural,co.right.natural)*Q*.05));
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
 var api={version:'optical-research-1',measure:measure,optimize:optimize,quality:function(rows,mode,river){var state=setup(rows,river);return state.valid?diagnostics(rows,state.geometry,river,mode==='combinada'):null;}};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 if(root.AscWord)root.AscWord.OpticalSpaceExperiment=api;
})(typeof window!=='undefined'?window:globalThis);

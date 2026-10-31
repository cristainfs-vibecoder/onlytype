// Frozen exact solver from SDK 1ed88c45 (before optimization cycle 2).
// Independent regression reference; do not update alongside the optimized solver.
    function envelope(states) {
        var ordered = states.slice().sort(function(a,b) { return a.ratio-b.ratio || a.cost-b.cost; });
        var hull = [], cheapest = states[0];
        for (var i=0;i<states.length;++i) if (states[i].cost < cheapest.cost) cheapest=states[i];
        for (var j=0;j<ordered.length;++j) {
            var previous=ordered[j], slope=-0.5*previous.ratio;
            var intercept=previous.cost+0.25*previous.ratio*previous.ratio;
            var entry={previous:previous,slope:slope,intercept:intercept,start:-Infinity};
            if (hull.length && hull[hull.length-1].slope === slope) continue;
            while (hull.length) {
                var last=hull[hull.length-1];
                entry.start=(last.intercept-intercept)/(slope-last.slope);
                if (entry.start > last.start) break;
                hull.pop();
            }
            if (!hull.length) entry.start=-Infinity;
            hull.push(entry);
        }
        return {cheapest:cheapest, hull:hull};
    }
    function predecessor(group,ratio,last) {
        if (last || !group.cheapest.line) return group.cheapest;
        var hull=group.hull,lo=0,hi=hull.length;
        while (lo+1<hi) { var mid=(lo+hi)>>1; if (hull[mid].start<=ratio) lo=mid; else hi=mid; }
        return hull[lo].previous;
    }
    function solve(input) {
        var points=input.points,count=points.length;
        if (count<2 || !(input.width>0) || !(input.firstWidth>0)) return null;
        var states=Array.from({length:count},function(){return [];});
        states[0].push({cost:0,ratio:0,streak:0,line:null,previous:null});
        var limit=input.hyphenLimit||0;
        for (var start=0;start<count-1;++start) {
            if (!states[start].length) continue;
            var groups=new Map();
            for (var k=0;k<states[start].length;++k) {
                var candidate=states[start][k],members=groups.get(candidate.streak);
                if (!members) { members=[]; groups.set(candidate.streak,members); }
                members.push(candidate);
            }
            groups.forEach(function(members,streak){groups.set(streak,envelope(members));});
            var capacity=start===0?input.firstWidth:input.width;
            for (var end=start+1;end<count;++end) {
                var measurement=input.measure(points[start].offset,points[end].offset);
                if (!measurement) continue;
                // Hyphen width can exceed a later end; the native collector
                // supplies a monotone lower bound before abandoning this start.
                if (measurement.width>capacity+0.001) {
                    if (measurement.minimumWidth===undefined || measurement.minimumWidth>capacity+0.001) break;
                    continue;
                }
                var last=end===count-1,slack=Math.max(0,capacity-measurement.width);
                var ratio=input.justify?(measurement.spaceWidth>0?slack/measurement.spaceWidth:10*slack/capacity):2*slack/capacity;
                var own=1+(last?0:ratio*ratio),best=null;
                groups.forEach(function(group,oldStreak) {
                    var streak=limit && points[end].hyphen?oldStreak+1:0;
                    if (limit && streak>limit) return;
                    var previous=predecessor(group,ratio,last),delta=ratio-previous.ratio;
                    var cost=previous.cost+own+(previous.line && !last?0.25*delta*delta:0);
                    var state={cost:cost,ratio:ratio,streak:streak,line:{from:points[start].offset,to:points[end].offset,
                        hyphen:!!points[end].hyphen,width:measurement.width,last:last},previous:previous};
                    if (streak) states[end].push(state);
                    else if (!best || cost<best.cost) best=state;
                });
                if (best) states[end].push(best);
            }
        }
        var finals=states[count-1];
        if (!finals.length) return null;
        var best=finals[0];
        for (var j=1;j<finals.length;++j) if (finals[j].cost<best.cost) best=finals[j];
        var lines=[],cost=best.cost;
        while (best.line) {lines.push(best.line);best=best.previous;}
        lines.reverse();
        return {lines:lines,cost:cost};
    }

export {solve};

// Native adapter measure contract from the same pre-optimization SDK.
// Used before selected same-word edge refinements in the regression corpus.
export function nativeInput(model,wrap,pr) {
 const width=wrap.XLimit-wrap.XStart-pr.Ind.Left-pr.Ind.Right,firstWidth=width-pr.Ind.FirstLine;
 return {points:model.points,width,firstWidth,justify:pr.Jc===3,hyphenLimit:wrap.autoHyphenLimit,
  measure(from,to){
   let trimmed=to;while(trimmed>from&&model.units[trimmed-1].space)trimmed--;
   let natural=model.prefix[trimmed]-model.prefix[from];natural+=(model.suffixAdjust.get(from)||0)+(model.prefixAdjust.get(to)||0);
   const hyphen=model.hyphens.get(to)||0;
   if(hyphen&&model.wordStart[to-1]>from){const wordX=model.prefix[model.wordStart[to-1]]-model.prefix[from]+(model.suffixAdjust.get(from)||0);if(wrap.XStart+wordX>=wrap.XLimit-wrap.hyphenationZone)return null;}
   return {width:natural+hyphen,spaceWidth:model.spaces[trimmed]-model.spaces[from],minimumWidth:model.prefix[trimmed]-model.prefix[from]-model.maxWord};
  }};
}

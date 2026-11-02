/* Opt-in research probe. Not included in the maintained SDK build or production.
 * Captures the native alignment and replays ONLY alignment with integer, zero-sum
 * visible-space deltas. Natural advances, text, shaping and line plans are untouched.
 */
(function(root) {
    'use strict';
    var Q=16384, modes={suave:{fraction:.05,shift:.025},moderada:{fraction:.10,shift:.05},forte:{fraction:.20,shift:.10}};
    var settings=new WeakMap(), records=new WeakMap(), sessionDefault='off', capture=null, replay=null;
    var totals={paragraphs:0,optimizations:0,replays:0,optimizationMs:0,replayMs:0,failures:[]};
    function clock(){return root.performance ? root.performance.now() : Date.now();}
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
    function regularity(row) {
        var cost=0,shift=0;
        for(var i=0;i<row.items.length;i++) {
            var t=row.items[i];
            if(t.space){cost+=.20*Math.pow((t.delta||0)/Math.max(1,t.natural*Q),2);shift+=(t.delta||0)/Q;}
            else if(t.text&&t.text!=='\r')cost+=.08*Math.pow(shift/row.em,2)/Math.max(1,t.text.length);
        }
        return cost;
    }
    function localCost(rows,rowIndex,geometry) {
        var score=regularity(rows[rowIndex]);
        for(var i=Math.max(0,rowIndex-2);i<=rowIndex&&i+2<rows.length;i++)score+=triple(rows,i,null,geometry);
        return score;
    }
    function optimize(rows,mode) {
        var profile=modes[mode],before=analyze(rows),changed=0;
        if(!profile||!before.corridors.length||rows.length>128)return {before:before,after:before,changed:0,accepted:false};
        // This scratch geometry lives only during this optimization. A trial
        // changes one row; its two unchanged neighbours keep their exact bounds.
        var geometry=rows.map(bounds),coordinates=[];
        geometry.forEach(function(spaces){spaces.forEach(function(s){s.baseLeft=s.left;s.shiftQ=0;});});
        // Only words adjacent to initially detected corridors are candidates.
        // Every trial still scores ALL corridors in its affected neighbourhood,
        // so newly created connections also count against it.
        var selected=new Set();
        before.corridors.forEach(function(c){for(var k=0;k<3;k++){
            var ri=c.start+k,spaces=geometry[ri],idx=c.indices[k];
            for(var z=Math.max(0,idx-1);z<=Math.min(spaces.length-2,idx+1);z++)selected.add(ri+':'+z);
        }});
        selected.forEach(function(key){var x=key.split(':').map(Number),row=rows[x[0]],s=geometry[x[0]];
            if(row.last)return;
            var left=s[x[1]],right=s[x[1]+1];
            if(!left||!right||!left.item.mutable||!right.item.mutable)return;
            coordinates.push({row:x[0],space:x[1],left:left.item,right:right.item,shift:0,limit:Math.floor(profile.shift*row.em*Q)});
        });
        coordinates.sort(function(a,b){return a.row-b.row||rows[a.row].items.indexOf(a.left)-rows[b.row].items.indexOf(b.left);});
        function allowed(t,d){var cap=Math.floor(profile.fraction*t.natural*Q),next=(t.delta||0)+d;
            return Math.abs(next)<=cap&&t.q+next>=Math.ceil(t.natural*Q-1e-7);}
        function move(co,d){
            co.left.delta=(co.left.delta||0)+d;co.right.delta=(co.right.delta||0)-d;
            var left=geometry[co.row][co.space],right=geometry[co.row][co.space+1];
            // A zero-sum transfer between adjacent spaces moves only these
            // two intervals. Integer prefix shifts avoid accumulated drift.
            right.shiftQ+=d;right.left=right.baseLeft+right.shiftQ/Q;
            var lw=(co.left.q+co.left.delta)/Q,rw=(co.right.q+co.right.delta)/Q;
            left.right=left.left+lw;left.center=left.left+lw/2;
            right.right=right.left+rw;right.center=right.left+rw/2;
        }
        for(var pass=0;pass<3;pass++){
        var currentRow=-1,currentValue=0;
        for(var index=0;index<coordinates.length;index++) {
            var co=coordinates[index],step=Math.max(1,Math.floor(Math.min(co.left.natural,co.right.natural)*Q*profile.fraction/(pass===0?2:4)));
            // Coordinates are ordered by row. The previous accepted trial is
            // already the exact current cost until this row changes.
            var current=co.row===currentRow?currentValue:localCost(rows,co.row,geometry),best=current,bestDelta=0;
            for(var sign=-1;sign<=1;sign+=2){var d=sign*step;
                if(Math.abs(co.shift+d)>co.limit||!allowed(co.left,d)||!allowed(co.right,-d))continue;
                move(co,d);
                var value=localCost(rows,co.row,geometry);
                move(co,-d);
                if(value<best-1e-9){best=value;bestDelta=d;}
            }
            if(bestDelta){move(co,bestDelta);co.shift+=bestDelta;changed++;}
            currentRow=co.row;currentValue=best;
        }
        }
        var after=analyze(rows),penalty=rows.reduce(function(v,r){return v+regularity(r);},0);
        var accept=after.score+penalty<before.score*.99;
        // Check the actual cumulative shift, rather than individual coordinate
        // steps, and every integer row sum before publishing any adjustment.
        rows.forEach(function(row){var sum=0;row.items.forEach(function(t){sum+=(t.delta||0);if(Math.abs(sum)>profile.shift*row.em*Q+1)accept=false;});if(sum!==0)accept=false;});
        if(!accept){rows.forEach(function(row){row.items.forEach(function(t){t.delta=0;});});after=before;changed=0;}
        return {before:before,after:after,changed:changed,accepted:accept,penalty:penalty,coordinates:coordinates.length};
    }
    function opticalMode(mode){return mode==='optica'||mode==='combinada';}
    function modeFor(doc){return settings.get(doc)||sessionDefault;}
    function eligible(p,pr){return p.Parent===p.GetLogicDocument()&&pr.Jc===3&&!pr.Bidi&&root.AscWord.ParagraphComposer.active(p)
        &&p.Content.every(function(run){return run instanceof root.AscWord.ParaRun&&run.Content.every(function(t){return t.IsText()||t.IsSpace()&&t.GetCodePoint()===32||t.IsParaEnd();});});}
    function snapshot(p) {
        var state=records.get(p);if(!state)return null;
        return {mode:state.mode,result:state.result&&{before:state.result.before,after:state.result.after,changed:state.result.changed,accepted:state.result.accepted,penalty:state.result.penalty,opticalBefore:state.result.opticalBefore,opticalAfter:state.result.opticalAfter},
            rows:state.rows.map(function(row){var x=row.x,items=row.items.map(function(t){var q=t.q+(t.delta||0),v={text:t.text,space:t.space,mutable:t.mutable,natural:t.natural,x:x,width:q/Q,q:q,baselineQ:t.q,deltaQ:t.delta||0,hyphen:t.hyphen,inkLeft:t.inkLeft,inkRight:t.inkRight};x+=q/Q;return v;});
                return {line:row.line,page:row.page,relativePage:row.relativePage,x:row.x,y:row.y,em:row.em,last:row.last,items:items,
                    sumQ:items.reduce(function(v,t){return v+t.q;},0),baselineSumQ:items.reduce(function(v,t){return v+t.baselineQ;},0)};})};
    }
    var api={version:'research-1',profiles:modes,analyze:analyze,score:score,optimize:optimize,snapshot:snapshot,bounds:bounds,riverNeighborhood:function(rows,index,geometry){var score=0;for(var i=Math.max(0,index-2);i<=index&&i+2<rows.length;i++)score+=triple(rows,i,null,geometry);return score;},
        configure:function(doc,mode){if(mode!=='off'&&mode!=='control'&&!modes[mode]&&!opticalMode(mode))throw Error('Unknown experiment intensity');settings.set(doc,mode);},
        setSessionDefault:function(mode){if(mode!=='off'&&mode!=='control'&&!modes[mode]&&!opticalMode(mode))throw Error('Unknown experiment intensity');sessionDefault=mode;},
        stats:function(){return JSON.parse(JSON.stringify(totals));}};
    if(typeof module!=='undefined'&&module.exports)module.exports=api;
    if(!root.AscWord||!root.AscWord.Paragraph||!root.AscWord.Paragraph.AlignRecalcState)return;
    if(root.AscWord.RiverExperiment)throw Error('Experimental hooks already installed');
    var PP=root.AscWord.Paragraph.prototype,AP=root.AscWord.Paragraph.AlignRecalcState.prototype;
    var originalAlign=PP.private_RecalculateLineAlign,originalElement=AP.handleBidiFlowRunElement;
    AP.handleBidiFlowRunElement=function(data,direction){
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
            if(opticalMode(capture.mode)){var ink=root.AscWord.OpticalSpaceExperiment.measure(element,capture.inkCache);if(ink)Object.assign(capture.row.items[capture.row.items.length-1],ink);}
            if(capture.em!==null)capture.row.em=capture.em;
        }
        return out;
    };
    PP.private_RecalculateLineAlign=function(line,page,wrap,pr,fast){
        var doc=this.GetLogicDocument(),mode=doc&&modeFor(doc);
        if(replay)return originalAlign.apply(this,arguments);
        if(!mode||mode==='off'){
            // The native pass already visits each paragraph. Release inactive
            // diagnostic geometry here, without another document traversal.
            if(line===0)records.delete(this);
            return originalAlign.apply(this,arguments);
        }
        if(this.Lines[line].Ranges.length!==1){records.delete(this);return originalAlign.apply(this,arguments);}
        var epoch=doc.GetRecalcId?doc.GetRecalcId():null,state=records.get(this);
        // Native eligibility and the style profile are unchanged within one
        // alignment pass. Recheck at its first line, never across a new pass.
        if(line===0){
            if(!eligible(this,pr)){records.delete(this);return originalAlign.apply(this,arguments);}
            state={mode:mode,rows:[],result:null,epoch:epoch,wrap:wrap,inkCache:new Map()};records.set(this,state);
        }
        if(!state||state.mode!==mode||state.epoch!==epoch||state.wrap!==wrap||pr.Jc!==3||pr.Bidi){
            records.delete(this);return originalAlign.apply(this,arguments);
        }
        if(line!==state.rows.length){records.delete(this);return originalAlign.apply(this,arguments);}
        var row={line:line,relativePage:page,page:this.GetAbsolutePage(page),x:0,y:this.Pages[page].Y+this.Lines[line].Y,em:12*25.4/72,last:wrap.End===true,items:[]};
        capture={paragraph:this,row:row,mode:mode,inkCache:state.inkCache,run:null,em:null};var result;
        try{result=originalAlign.apply(this,arguments);}finally{capture=null;}
        row.x=this.Lines[line].Ranges[0].XVisible;state.rows[line]=row;
        if(!row.last||state.rows.some(function(r){return !r;}))return result;
        if(mode==='control'){state.result={before:analyze(state.rows),after:analyze(state.rows),changed:0,accepted:false};return result;}
        var start=clock();state.result=opticalMode(mode)?root.AscWord.OpticalSpaceExperiment.optimize(state.rows,mode,api):optimize(state.rows,mode);totals.optimizationMs+=clock()-start;totals.optimizations++;totals.paragraphs++;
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
                originalAlign.call(this,i,previous.relativePage,wrap,pr,false);totals.replays++;
            }
            for(var j=0;j<previous.items.length;j++){
                var t=previous.items[j];
                if(t.element.GetWidth()!==t.natural||Math.round(t.element.GetWidthVisible()*Q)!==t.q+(t.delta||0))throw Error('Experimental native-geometry invariant failed');
            }
        }}catch(error){totals.failures.push(error.message);throw error;}
        finally{replay=null;wrap.Line=savedLine;wrap.Range=savedRange;totals.replayMs+=clock()-start;}
        return result;
    };
    api.uninstall=function(){PP.private_RecalculateLineAlign=originalAlign;AP.handleBidiFlowRunElement=originalElement;delete root.AscWord.RiverExperiment;};
    root.AscWord.RiverExperiment=api;
})(typeof window!=='undefined'?window:globalThis);

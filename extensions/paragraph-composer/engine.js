/* Paragraph-wide line planning for the maintained ONLYOFFICE Word SDK.
 * Uses native positions and measurements; never changes authored content.
 */
(function(window) {
    'use strict';
    var profiles = new WeakMap();
    var documents = new WeakMap();
    var paragraphs = new WeakMap();
    var name = 'ParagraphComposer';

    function decode(raw, present) {
        if (!present && (raw === null || raw === undefined)) return {enabled:false, unsupported:false};
        try {
            var value = JSON.parse(raw);
            if (value && value.version === 1 && typeof value.enabled === 'boolean')
                return {enabled:value.enabled, unsupported:false};
        } catch (error) { /* Preserve foreign/invalid metadata; use native layout. */ }
        return {enabled:false, unsupported:true};
    }
    function settings(doc) {
        var properties = doc.CustomProperties ? doc.CustomProperties.getAllProperties() : [];
        var property = null;
        for (var i = 0; i < properties.length; ++i) {
            if (properties[i].asc_getName() === name) { property = properties[i]; break; }
        }
        var previous = profiles.get(doc);
        if (previous && previous.property === property) return previous.value;
        var value = decode(property ? property.asc_getValue() : null, !!property);
        profiles.set(doc, {property:property, value:value});
        return value;
    }
    function setEnabled(doc, enabled) {
        if (typeof enabled !== 'boolean') throw Error('Invalid paragraph composer setting');
        var current = settings(doc);
        if (current.unsupported) throw Error('Configuração de composição incompatível.');
        if (current.enabled === enabled) return false;
        doc.AddCustomProperty(name, AscCommon.c_oVariantTypes.vtLpwstr,
            JSON.stringify({version:1, enabled:enabled}));
        var applied = settings(doc).enabled === enabled;
        if (applied) doc.Recalculate();
        return applied;
    }
    function documentState(doc) {
        var state = documents.get(doc);
        if (!state) { state = {profile:settings(doc), plans:0, hits:0, composed:0, shapes:0, shapeChars:0, measurements:0, points:0, shapeHits:0, planHits:0, reasons:{}}; documents.set(doc,state); }
        return state;
    }
    // Speculative widths are scoped to a native recalculation and font streams.
    // Paragraph models release their temporary planning helper after use.
    function clearMeasures(doc) { documentState(doc).measureCache = null; }
    function measureCache(doc) {
        var state=documentState(doc),epoch=doc.GetRecalcId ? doc.GetRecalcId() : null;
        // Installed Word/x2t loaders append immutable font bytes to this native
        // array. Native-stream conversion preserves those bytes. Ref + length
        // detect font completion between layout timers without a new observer.
        var streams=window.AscFonts && window.AscFonts.g_fonts_streams;
        var length=streams ? streams.length : 0;
        if (!state.measureCache || state.measureCache.epoch!==epoch
            || state.measureCache.streams!==streams || state.measureCache.length!==length)
            state.measureCache={epoch:epoch,streams:streams,length:length,formats:new Map(),widths:new Map(),plans:new Map(),planBytes:0,planCount:0,characters:0};
        return state.measureCache;
    }
    function checkMeasures(doc) { measureCache(doc); }
    function sync(doc) {
        clearMeasures(doc);
        var state = documentState(doc), profile = settings(doc);
        var changed = state.profile.enabled !== profile.enabled;
        state.profile = profile;
        if (changed) doc.RecalcInfo.Set_NeedRecalculateFromStart(true);
        return changed;
    }
    function reason(doc, key) {
        var state = documentState(doc);
        state.reasons[key] = (state.reasons[key] || 0) + 1;
    }
    function eligible(paragraph, pr, profile) {
        var doc = paragraph.GetLogicDocument();
        if (!doc || !(profile || settings(doc)).enabled || paragraph.Parent !== doc
            || paragraph.GetTopDocumentContent() !== doc || paragraph.IsTableCellContent()
            || !paragraph.Is_Inline() || paragraph.Get_SectionPr()
            || pr.Bidi || (pr.Jc !== AscCommon.align_Left && pr.Jc !== AscCommon.align_Justify)
            || pr.NumPr || paragraph.Get_FramePr && paragraph.Get_FramePr()) return false;
        var section = paragraph.Get_SectPr();
        if (!section || section.GetColumnCount() !== 1 || section.GetGutter() !== 0) return false;
        // A wrapping anchor elsewhere can affect this paragraph. Until variable
        // bands are supported, retain the native layout for such documents.
        var drawings = doc.DrawingObjects && doc.DrawingObjects.drawingObjects;
        if (drawings && drawings.some(function(d){ return d.Use_TextWrap && d.Use_TextWrap(); })) return false;
        return true;
    }
    function invalidate(paragraph) { var had = paragraphs.has(paragraph); paragraphs.delete(paragraph); return had; }
    function position(unit) {
        var pos = new AscWord.CParagraphContentPos();
        pos.Add(unit.runIndex); pos.Add(unit.index);
        return pos;
    }
    function collect(paragraph, wrap) {
        // One native paragraph end leaves exactly units.length + 1 metrics.
        // Fixed numeric storage avoids growing and copying four JS arrays.
        var capacity=0;
        for (var c=0;c<paragraph.Content.length;++c) {
            var content=paragraph.Content[c];
            if (!(content instanceof AscWord.ParaRun) || content.IsMathRun()) return null;
            capacity+=content.Content.length;
        }
        var units=[],prefix=new Float64Array(capacity),spaces=new Float64Array(capacity),endUnit=null;
        var counters=documentState(paragraph.GetLogicDocument()),cache=measureCache(paragraph.GetLogicDocument());
        function formatKey(run,textPr) {
            if (run.GetParentForm && run.GetParentForm()) return null;
            var signature=JSON.stringify([textPr,!!(run.IsUseAscFont && run.IsUseAscFont(textPr))]);
            var entry=cache.formats.get(signature);
            if (entry && entry.snapshot.IsEqual && !entry.snapshot.IsEqual(textPr)) return null;
            if (!entry) {
                if (cache.formats.size>=4096 || cache.characters+signature.length>1048576) return null;
                entry={id:cache.formats.size,snapshot:textPr.Copy ? textPr.Copy() : textPr};
                cache.formats.set(signature,entry);cache.characters+=signature.length;
            }
            return entry.id;
        }
        for (var r = 0; r < paragraph.Content.length; ++r) {
            var run = paragraph.Content[r];
            if (!(run instanceof AscWord.ParaRun) || run.IsMathRun()) return null;
            var textPr = run.Get_CompiledPr(false);
            if (textPr.CS || textPr.RTL) return null;
            run.Recalculate_MeasureContent();
            var format=formatKey(run,textPr);
            for (var i = 0; i < run.Content.length; ++i) {
                var item = run.Content[i];
                if (item.Type === para_End) { endUnit = {item:item, run:run, runIndex:r, index:i}; continue; }
                if (endUnit || item.Type !== para_Text && item.Type !== para_Space) return null;
                if (item.Type === para_Text) {
                    if (item.getBidiType() & AscBidi.FLAG.RTL) return null;
                    item.ResetTemporaryGrapheme(); item.ResetTemporaryHyphenAfter();
                } else item.ResetCondensedWidth();
                var unit = {item:item, run:run, runIndex:r, index:i, space:item.Type === para_Space, hint:textPr.RFonts.Hint, format:format};
                units.push(unit);
                prefix[units.length]=prefix[units.length-1]+item.GetWidth();
                spaces[units.length]=spaces[units.length-1]+(unit.space?item.GetWidth():0);
            }
        }
        if (!endUnit || !units.length) return null;
        if (prefix.length!==units.length+1) {
            prefix=prefix.subarray(0,units.length+1);spaces=spaces.subarray(0,units.length+1);
        }
        var points=[{offset:0,hyphen:false}],wordStart=new Uint32Array(units.length),wordEnd=new Uint32Array(units.length),start=0,maxWord=0;
        for (var j = 0; j <= units.length; ++j) {
            if (j === units.length || units[j].space) {
                for (var w = start; w < j; ++w) { wordStart[w] = start; wordEnd[w] = j; }
                maxWord = Math.max(maxWord, prefix[j] - prefix[start]); start = j + 1;
            }
        }
        var hyphens = new Map();
        for (var at = 1; at < units.length; ++at) {
            var left = units[at-1], right = units[at];
            if (right.space) continue;
            var previous = at-1;
            while (previous >= 0 && units[previous].space) --previous;
            var ordinary = (left.space && previous >= 0 && units[previous].item.CanBeAtEndOfLine() && right.item.CanBeAtBeginOfLine())
                || (!left.space && left.item.IsSpaceAfter(left.hint) && right.item.CanBeAtBeginOfLine())
                || (!left.space && right.item.IsSpaceBefore(right.hint)
                    && left.item.CanBeAtEndOfLine() && right.item.CanBeAtBeginOfLine());
            if (ordinary) points.push({offset:at, hyphen:false});
            else if (wrap.isAutoHyphenation() && left.item.isHyphenAfter()
                && !right.item.IsLigatureContinue() && left.item.CanBeAtEndOfLine() && right.item.CanBeAtBeginOfLine()) {
                hyphens.set(at, wrap.getAutoHyphenWidth(left.item,left.run));
                points.push({offset:at, hyphen:true});
            }
        }
        points.push({offset:units.length, hyphen:false});
        function shapedWidth(from,to) {
            if (from === to) return 0;
            var first=units[from],last=to===units.length ? endUnit : units[to],key=null;
            if (first.format!==null && first.run===units[to-1].run) {
                var text='';
                for (var c=from;c<to;++c) {
                    if (!units[c].item.GetCodePoint) { text=null;break; }
                    text+=String.fromCodePoint(units[c].item.GetCodePoint());
                }
                if (text!==null) key=first.format+':'+text;
            }
            if (key!==null && cache.widths.has(key)) { counters.shapeHits++;return cache.widths.get(key); }
            counters.shapes++; counters.shapeChars += to-from;
            paragraph.ShapeTextInRange(position(first),position(last));
            var width = 0;
            for (var k = from; k < to; ++k) width += units[k].item.GetWidth();
            for (var q = from; q < to; ++q) if (!units[q].space) units[q].item.ResetTemporaryGrapheme();
            if (key!==null && cache.widths.size<4096 && cache.characters+key.length<=1048576) {
                cache.widths.set(key,width);cache.characters+=key.length;
            }
            return width;
        }
        var prefixAdjust = new Map(), suffixAdjust = new Map();
        hyphens.forEach(function(_,offset) {
            var a = wordStart[offset], b = wordEnd[offset];
            prefixAdjust.set(offset,shapedWidth(a,offset) - (prefix[offset]-prefix[a]));
            suffixAdjust.set(offset,shapedWidth(offset,b) - (prefix[b]-prefix[offset]));
        });
        return {units:units, endUnit:endUnit, points:points, prefix:prefix, spaces:spaces,
            hyphens:hyphens, wordStart:wordStart, wordEnd:wordEnd, maxWord:maxWord,
            prefixAdjust:prefixAdjust, suffixAdjust:suffixAdjust, shapedWidth:shapedWidth};
    }
    function planInput(model,geometry) {
        var size=2+5*model.units.length+2*model.points.length
            +3+2*(model.hyphens.size+model.prefixAdjust.size+model.suffixAdjust.size);
        if (size*8>1048576) return null;
        var values=new Float64Array(size),at=0;
        values[at++]=model.units.length;
        for (var i=0;i<model.units.length;++i) {
            var unit=model.units[i];
            if (unit.format===null || !unit.item.GetCodePoint) return null;
            values[at++]=unit.format;values[at++]=unit.item.GetCodePoint();values[at++]=unit.space?1:0;
            values[at++]=model.prefix[i+1];values[at++]=model.spaces[i+1];
        }
        values[at++]=model.points.length;
        model.points.forEach(function(p){values[at++]=p.offset;values[at++]=p.hyphen?1:0;});
        [model.hyphens,model.prefixAdjust,model.suffixAdjust].forEach(function(map){
            values[at++]=map.size;map.forEach(function(value,key){values[at++]=key;values[at++]=value;});
        });
        var words=new Uint32Array(values.buffer),hash=2166136261;
        for (var n=0;n<words.length;++n) hash=Math.imul(hash^words[n],16777619);
        return {key:geometry+':'+size+':'+(hash>>>0),values:values};
    }
    function equalInput(a,b) {
        if (a.length!==b.length) return false;
        for (var i=0;i<a.length;++i) if (a[i]!==b[i]) return false;
        return true;
    }
    function copyPlan(plan) {
        return {lines:plan.lines.map(function(line){return Object.assign({},line);}),cost:plan.cost};
    }
    function active(paragraph) {
        var pr = paragraph.Get_CompiledPr2(false).ParaPr;
        if (!eligible(paragraph,pr)) return false;
        for (var r = 0; r < paragraph.Content.length; ++r) {
            var run = paragraph.Content[r];
            if (!(run instanceof AscWord.ParaRun)) return false;
            for (var k = 0; k < run.Content.length; ++k) {
                var type = run.Content[k].Type;
                if (type !== para_Text && type !== para_Space && type !== para_End) return false;
            }
        }
        return true;
    }
    function beginRange(paragraph, wrap, pr) {
        wrap.ComposerLine = null;
        var doc=paragraph.GetLogicDocument();
        if (!doc) return;
        var profile=settings(doc);
        if (!eligible(paragraph,pr,profile)) return;
        var state=paragraphs.get(paragraph);
        var width = wrap.XLimit - wrap.XStart - pr.Ind.Left - pr.Ind.Right;
        var firstWidth = width - pr.Ind.FirstLine;
        var key = [width,firstWidth,pr.Jc,wrap.autoHyphenation,wrap.autoHyphenLimit,wrap.hyphenationZone,wrap.XStart,wrap.XLimit].join(':');
        if (state && state.key === key && state.profile === profile) {
            documentState(doc).hits++;
        } else {
            var model = collect(paragraph,wrap);
            state = {key:key, profile:profile, model:model, plan:null};
            paragraphs.set(paragraph,state);
            if (!model) { reason(doc,'unsupported-content'); return; }
            var exact = new Map();
            var counters=documentState(doc);
            counters.points += model.points.length;
            var cache=measureCache(doc),identity=doc.Content && doc.Content.length===1 ? null : planInput(model,key),shared=null;
            var bucket=identity && cache.plans.get(identity.key);
            if (bucket) for (var b=0;b<bucket.length;++b)
                if (equalInput(identity.values,bucket[b].values)) {shared=bucket[b].plan;break;}
            if (shared) {state.plan=copyPlan(shared);counters.planHits++;}
            else {
            // Resolve point metrics once. The hot edge loop then uses numeric
            // lookups instead of repeating Map probes and trimming spaces.
            var length=model.units.length+1,endPrefix=new Float64Array(length),endSpace=new Float64Array(length);
            var startAdjust=new Float64Array(length),endAdjust=new Float64Array(length),hyphenWidth=new Float64Array(length);
            var endMinimum=new Float64Array(length),startLower=new Float64Array(length),isHyphen=new Uint8Array(length),minimum=Infinity;
            for (var p=model.points.length-1;p>=0;--p) {
                var offset=model.points[p].offset,trim=offset;
                while (trim>0 && model.units[trim-1].space) --trim;
                endPrefix[offset]=model.prefix[trim];endSpace[offset]=model.spaces[trim];
                startAdjust[offset]=model.suffixAdjust.get(offset)||0;endAdjust[offset]=model.prefixAdjust.get(offset)||0;
                hyphenWidth[offset]=model.hyphens.get(offset)||0;isHyphen[offset]=model.hyphens.has(offset)?1:0;
                var base=endPrefix[offset]+endAdjust[offset]+hyphenWidth[offset];
                var error=8*Number.EPSILON*(Math.abs(endPrefix[offset])+Math.abs(endAdjust[offset])+Math.abs(hyphenWidth[offset])+1);
                minimum=Math.min(minimum,base-error);endMinimum[offset]=minimum;
                var shift=-model.prefix[offset]+startAdjust[offset];
                startLower[offset]=shift-8*Number.EPSILON*(Math.abs(model.prefix[offset])+Math.abs(startAdjust[offset])+1);
            }
            // solve consumes this result immediately and stores only numbers.
            // One scratch value avoids one short-lived object per measured edge.
            var measuredEdge={width:0,spaceWidth:0,minimumWidth:0};
            var input = {points:model.points, width:width, firstWidth:firstWidth,
                justify:pr.Jc === AscCommon.align_Justify, hyphenLimit:wrap.autoHyphenLimit,
                measure:function(from,to) {
                    counters.measurements++;
                    var natural=endPrefix[to]-model.prefix[from];
                    if (isHyphen[from] && isHyphen[to] && model.wordStart[from]===model.wordStart[to-1]) {
                        var pair=from+':'+to;
                        natural=exact.has(pair)?exact.get(pair):natural+startAdjust[from]+endAdjust[to];
                    } else natural+=startAdjust[from]+endAdjust[to];
                    var hyphen=hyphenWidth[to];
                    if (hyphen && model.wordStart[to-1]>from) {
                        var wordX=model.prefix[model.wordStart[to-1]]-model.prefix[from]+startAdjust[from];
                        if (wrap.XStart+wordX>=wrap.XLimit-wrap.hyphenationZone) return null;
                    }
                    var measured=natural+hyphen,lower=0;
                    if (measured>(from===0?firstWidth:width)+0.001
                        && !(isHyphen[from] && to<model.wordEnd[from])) {
                        // Min over all future end metrics, never monotonicity of
                        // shaped prefixes. Unknown same-word fragments use zero.
                        lower=endMinimum[to]+startLower[from];
                        lower-=8*Number.EPSILON*(Math.abs(endMinimum[to])+Math.abs(startLower[from])+1);
                    }
                    measuredEdge.width=measured;measuredEdge.spaceWidth=endSpace[to]-model.spaces[from];measuredEdge.minimumWidth=lower;
                    return measuredEdge;
                }};
            // Shape only selected same-word fragments. If a boundary interaction
            // changes their estimate, refine that edge and solve again. Each
            // refinement records a new exact edge, so this process is finite.
            var refined;
            do {
                state.plan = solve(input); documentState(doc).plans++;
                refined = false;
                if (state.plan) state.plan.lines.forEach(function(selected) {
                    var a=selected.from,b=selected.to,pair=a+':'+b;
                    if (model.hyphens.has(a) && model.hyphens.has(b)
                        && model.wordStart[a] === model.wordStart[b-1] && !exact.has(pair)) {
                        var actual=model.shapedWidth(a,b);
                        var estimate=model.prefix[b]-model.prefix[a]+(model.suffixAdjust.get(a)||0)+(model.prefixAdjust.get(b)||0);
                        exact.set(pair,actual);
                        if (Math.abs(actual-estimate)>0.001) refined=true;
                    }
                });
            } while (refined);
            if (state.plan && identity && cache.planCount<256 && cache.planBytes+identity.values.byteLength<=1048576) {
                if (!bucket) {bucket=[];cache.plans.set(identity.key,bucket);}
                bucket.push({values:identity.values,plan:copyPlan(state.plan)});
                cache.planCount++;cache.planBytes+=identity.values.byteLength;
            }
            }
            // The speculative helper captures the slice cache and native items.
            // Only immutable numeric plan data and the native model are needed now.
            delete model.shapedWidth;
            if (!state.plan) { reason(doc,'no-feasible-plan'); return; }
        }
        if (!state.plan || wrap.RangesCount !== 0 || wrap.Range !== 0) return;
        var line = state.plan.lines[wrap.Line];
        if (!line || Math.abs((wrap.XEnd-wrap.X)-(wrap.Line === 0 ? firstWidth : width)) > 0.02) {
            reason(doc,'variable-range'); return;
        }
        wrap.ComposerLine = {line:line, model:state.model, state:state,
            endItem:line.last ? null : state.model.units[line.to].item};
    }
    function endRange(paragraph,wrap) {
        var current = wrap.ComposerLine;
        if (!current) return true;
        var line = current.line, model = current.model;
        // Match the native end-exclusive run position, including marked runs.
        var expected = line.last ? model.endUnit : model.units[line.to];
        var matched = line.last ? wrap.End === true
            : wrap.LineBreakPos.Get(0) === expected.runIndex && wrap.LineBreakPos.Get(1) === expected.index;
        if (matched && line.last) {
            var run=expected.run,localLine=wrap.Line-run.StartLine;
            var localRange=localLine===0 ? wrap.Range-run.StartRange : wrap.Range;
            matched = run.protected_GetRangeEndPos(localLine,localRange) === expected.index+1;
        }
        if (!matched) {
            reason(paragraph.GetLogicDocument(),'plan-metric-mismatch');
            current.state.plan = null; wrap.ComposerLine = null; return false;
        }
        var last = line.to;
        while (last > line.from && model.units[last-1].space) --last;
        if (model.hyphens.has(line.from)) {
            var to = Math.min(last,model.wordEnd[line.from]);
            paragraph.ShapeTextInRange(position(model.units[line.from]),position(to === model.units.length ? model.endUnit : model.units[to]));
        }
        if (line.hyphen) {
            var from = Math.max(line.from,model.wordStart[last-1]);
            paragraph.ShapeTextInRange(position(model.units[from]),position(model.units[line.to]));
            wrap.ResetLastAutoHyphen();
            wrap.LastHyphenItem = model.units[last-1].item;
            wrap.LastHyphenItem.SetTemporaryHyphenAfter(true);
        }
        var actual = 0;
        for (var i = line.from; i < last; ++i) actual += model.units[i].item.GetWidth();
        if (line.hyphen) actual += model.hyphens.get(line.to);
        if (Math.abs(actual-line.width) > 0.02 || actual > wrap.XEnd-wrap.XRange+0.02) {
            reason(paragraph.GetLogicDocument(),'fragment-metric-mismatch');
            current.state.plan = null; wrap.ComposerLine = null; return false;
        }
        documentState(paragraph.GetLogicDocument()).composed++;
        return true;
    }

    // All transitions add the same quadratic in the new spacing ratio.
    // Its lower envelope finds the exact predecessor without scanning every
    // previous line for every edge. No pruning, beam or time-based cutoff.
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
        // Relax only the nonnegative inter-line variation and hyphen streak.
        // This DAG supplies an admissible cost-to-go for every legal endpoint.
        // A feasible path supplies the upper bound; neither changes the score.
        var edges=Array.from({length:count},function(){return [];}),suffix=Array(count).fill(Infinity),next=Array(count);
        suffix[count-1]=0;
        for (var start=count-2;start>=0;--start) {
            var capacity=start===0?input.firstWidth:input.width;
            for (var end=start+1;end<count;++end) {
                var measurement=input.measure(points[start].offset,points[end].offset);
                if (!measurement) continue;
                if (measurement.width>capacity+0.001) {
                    if (measurement.minimumWidth===undefined || measurement.minimumWidth>capacity+0.001) break;
                    continue;
                }
                if (!Number.isFinite(suffix[end])) continue;
                var last=end===count-1,slack=Math.max(0,capacity-measurement.width);
                var ratio=input.justify?(measurement.spaceWidth>0?slack/measurement.spaceWidth:10*slack/capacity):2*slack/capacity;
                var own=1+(last?0:ratio*ratio),edgeIndex=edges[start].length;
                // Packed numeric edges avoid an object for every legal pair.
                edges[start].push(end,measurement.width,ratio,own);
                var relaxed=own+suffix[end];
                if (relaxed<suffix[start]) {suffix[start]=relaxed;next[start]=edgeIndex;}
            }
        }
        if (!Number.isFinite(suffix[0])) return null;
        var limit=input.hyphenLimit||0,bound=0,at=0,previousRatio=null,streak=0;
        while (at<count-1) {
            var list=edges[at],chosen=next[at];
            if (limit && points[list[chosen]].hyphen && streak>=limit) {
                chosen=-1;
                for (var e=0;e<list.length;e+=4) if (!points[list[e]].hyphen) chosen=e;
            }
            if (chosen===undefined || chosen<0) {bound=Infinity;break;}
            var to=list[chosen],ratio=list[chosen+2],own=list[chosen+3],last=to===count-1;
            var delta=ratio-previousRatio;
            bound=(bound+own)+(previousRatio!==null && !last?0.25*delta*delta:0);
            streak=points[to].hyphen?streak+1:0;
            previousRatio=ratio;at=to;
        }
        // lower > bound + error*lower is lower > bound/(1-error).
        // Compute this conservative threshold only when the bound changes,
        // instead of doing finite checks and scaling for every candidate.
        var error=8*Number.EPSILON*count;
        function threshold(value) {
            return Number.isFinite(value) && error<1 ? value/(1-error)*(1+2*Number.EPSILON) : Infinity;
        }
        var cutoff=threshold(bound);
        var states=Array.from({length:count},function(){return [];});
        states[0].push({cost:0,ratio:0,streak:0,line:null,previous:null});
        for (var start=0;start<count-1;++start) {
            if (!states[start].length) continue;
            var groups=new Map();
            for (var k=0;k<states[start].length;++k) {
                var candidate=states[start][k],members=groups.get(candidate.streak);
                if (!members) {members=[];groups.set(candidate.streak,members);}
                members.push(candidate);
            }
            groups.forEach(function(members,streak){groups.set(streak,envelope(members));});
            var list=edges[start];
            for (var ei=0;ei<list.length;ei+=4) {
                var end=list[ei],width=list[ei+1],ratio=list[ei+2],own=list[ei+3],last=end===count-1,best=null;
                groups.forEach(function(group,oldStreak) {
                    var streak=limit && points[end].hyphen?oldStreak+1:0;
                    if (limit && streak>limit) return;
                    var previous=predecessor(group,ratio,last),delta=ratio-previous.ratio;
                    var cost=previous.cost+own+(previous.line && !last?0.25*delta*delta:0);
                    if (cost+suffix[end]>cutoff) return;
                    if (last && cost<bound) {bound=cost;cutoff=threshold(bound);}
                    var state={cost:cost,ratio:ratio,streak:streak,line:{from:points[start].offset,to:points[end].offset,
                        hyphen:!!points[end].hyphen,width:width,last:last},previous:previous};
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
    window.AscWord.ParagraphComposer = {decode:decode, settings:settings, setEnabled:setEnabled, solve:solve,
        sync:sync, clearMeasures:clearMeasures, checkMeasures:checkMeasures, eligible:eligible, active:active, invalidate:invalidate, beginRange:beginRange, endRange:endRange,
        stats:function(doc){ var s=documentState(doc); return {plans:s.plans,hits:s.hits,composed:s.composed,
            shapes:s.shapes,shapeChars:s.shapeChars,shapeHits:s.shapeHits,planHits:s.planHits,measurements:s.measurements,points:s.points,reasons:Object.assign({},s.reasons)}; }};
})(window);

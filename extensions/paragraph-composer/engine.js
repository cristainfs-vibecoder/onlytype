/* Paragraph-wide line planning for the maintained ONLYOFFICE Word SDK.
 * Uses native positions and measurements; never changes authored content.
 */
(function(window) {
    'use strict';
    var documents = new WeakMap();
    var paragraphs = new WeakMap();
    var opticalMeasurer = null;
    var zeroOptical={left:0,right:0,inkLeft:0,inkRight:0};
    var styleFields = ['ParagraphComposer','OpticalMarginAlignment'];
    var valueFields = {BalanceLines:null,LastLineAdjustment:null,OpticalIntensity:40803,SpaceRedistribution:21,ComposerWidthAdjustment:9};
    var allStyleFields = styleFields.concat(Object.keys(valueFields));
    function usesValue(field) { return Object.prototype.hasOwnProperty.call(valueFields,field); }
    function validStyleValue(field, value) {
        if (field === 'BalanceLines') return !!decodeBalance(value);
        if (field === 'ComposerWidthAdjustment') return Number.isInteger(value) && value>=2 && value<=9;
        if (field === 'LastLineAdjustment') return !!(AscWord.LastLineAdjustment && AscWord.LastLineAdjustment.decode(value));
        return usesValue(field) ? Number.isInteger(value) && value>=0 && value<=valueFields[field] : typeof value === 'boolean';
    }
    var enabledProfile = {enabled:true}, disabledProfile = {enabled:false};
    var widthStep = 0.005, widthCap = 0.02, widthPenalty = 0.10;

    function decodeBalance(value) {
        if (!Number.isSafeInteger(value) || value<100000 || value>=120000) return null;
        var enabled=Math.floor(value/10000)%10,shape=Math.floor(value/1000)%10;
        var avoid=Math.floor(value/100)%10,maxLines=value%100;
        if (enabled>1 || shape>2 || avoid>1 || maxLines<2 || maxLines>10) return null;
        return {enabled:!!enabled,shape:shape,avoidShort:!!avoid,maxLines:maxLines};
    }
    function encodeBalance(profile) {
        if (!profile || typeof profile.enabled!=='boolean' || typeof profile.avoidShort!=='boolean'
            || !Number.isInteger(profile.shape) || profile.shape<0 || profile.shape>2
            || !Number.isInteger(profile.maxLines) || profile.maxLines<2 || profile.maxLines>10) return null;
        return 100000+Number(profile.enabled)*10000+profile.shape*1000+Number(profile.avoidShort)*100+profile.maxLines;
    }
    function balanceProfile(pr) {
        var profile=decodeBalance(pr.BalanceLines);
        return profile && profile.enabled
            && (pr.Jc===AscCommon.align_Left || pr.Jc===AscCommon.align_Center || pr.Jc===AscCommon.align_Right) ? profile : null;
    }
    function lineBreak(item) {
        return typeof para_NewLine!=='undefined' && item.Type===para_NewLine && item.IsLineBreak && item.IsLineBreak();
    }
    var shortWords=new Set('a o e é as os ao à às de da do das dos em no na nos nas um uma por para com que se ou nem art. n.º nº § r$'.split(' '));
    function shortBreak(before,after) {
        return shortWords.has(before.toLowerCase()) || /^\d+(?:[.,]\d+)*$/.test(before) && /^[A-Za-zÀ-ÖØ-öø-ÿ]/.test(after);
    }
    // Fixed-line-count DAG. All lines pay for slack, including the final one.
    // Shape is a width target; equal-cost paths prefer a longer
    // first line. Neither shape nor lexical penalties can add/remove a line.
    function solveBalance(input,profile) {
        if (!profile || !profile.enabled) return null;
        var points=input.points.filter(function(p){return !p.hyphen;});
        input=Object.assign({},input,{points:points,hyphenLimit:0});
        var baseline=greedy(input),n=baseline && baseline.lines.length,count=points.length;
        if (!n || n<2 || n>profile.maxLines || !(input.firstWidth>0) || !(input.width>0)) return null;
        var states=Array(count),next;
        states[0]={cost:0,first:0,previous:null,line:null};
        for (var line=0;line<n;++line) {
            next=Array(count);
            var capacity=line===0 ? input.firstWidth : input.width;
            for (var a=0;a<count-1;++a) {
                var previous=states[a];if (!previous) continue;
                for (var b=line===n-1 ? count-1 : a+1;b<count;++b) {
                    var last=b===count-1;
                    if (last !== (line===n-1) || count-1-b<n-line-1) continue;
                    var m=input.measure(points[a].offset,points[b].offset);
                    if (!m) continue;
                    if (m.width>capacity+.001) {
                        if (m.minimumWidth!==undefined && m.minimumWidth>capacity+.001) break;
                        continue;
                    }
                    // Shape moves one target: a shorter first line (1) or
                    // shorter following lines (2). Missing a target costs both ways.
                    var target=profile.shape===1 && line===0 || profile.shape===2 && line>0 ? .82 : 1;
                    var miss=target-m.width/capacity,cost=previous.cost+miss*miss;
                    if (!last && profile.avoidShort && points[b].short) cost+=.15;
                    var first=line===0 ? m.width/capacity : previous.first,old=next[b];
                    if (!old || cost<old.cost-1e-12 || Math.abs(cost-old.cost)<=1e-12 && first>old.first) {
                        next[b]={cost:cost,first:first,previous:previous,line:{from:points[a].offset,to:points[b].offset,width:m.width,hyphen:false,last:last}};
                    }
                }
            }
            states=next;
        }
        var best=states[count-1];if (!best) return null;
        var lines=[],cost=best.cost;
        while (best.line) {lines.push(best.line);best=best.previous;}
        return {lines:lines.reverse(),cost:cost};
    }
    function balanceSegments(input,profile,model) {
        var points=input.points,lines=[],cost=0,start=0,changed=false;
        // Lexical information is derived once per measured paragraph, never
        // inside the graph's edge loop. Native positions still own the text.
        function text(a,b) {
            var result='';for (var i=a;i<b;++i) {
                if (!model.units[i].item.GetCodePoint) return '';
                result+=String.fromCodePoint(model.units[i].item.GetCodePoint());
            }
            return result;
        }
        if (profile.avoidShort) points.forEach(function(point) {
            var to=point.offset,from=to,after=to;
            while (from>0 && model.units[from-1].space) --from;
            var end=from;
            while (from>0 && !model.units[from-1].space) --from;
            while (after<model.units.length && !model.units[after].space) ++after;
            point.short=shortBreak(text(from,end),text(to,after));
        });
        for (var end=1;end<points.length;++end) {
            if (!points[end].forced && end!==points.length-1) continue;
            var part=Object.assign({},input,{points:points.slice(start,end+1),firstWidth:start===0 ? input.firstWidth : input.width});
            var plan=solveBalance(part,profile);
            if (plan) changed=true;
            else {
                // Leave an out-of-limit segment entirely native, including its
                // hyphenation. Its actual line count is recorded by endRange.
                lines.push({from:points[start].offset,to:points[end].offset,native:true,manual:!!points[end].forced,last:end===points.length-1 && !points[end].forced});
                start=end;continue;
            }
            plan.lines.forEach(function(line,index) {
                line.last=end===points.length-1 && !points[end].forced && index===plan.lines.length-1;
                if (points[end].forced && index===plan.lines.length-1) line.manual=true;
                lines.push(line);
            });
            cost+=plan.cost;start=end;
        }
        if (points[points.length-1].forced) lines.push({from:model.units.length,to:model.units.length,width:0,hyphen:false,last:true});
        return changed ? {lines:lines,cost:cost} : null;
    }

    function scaleWidthForEdge(width, capacity, spaces, last, limit = widthCap) {
        if (!(width > 0)) return 1;
        var slack = capacity - width;
        if (slack < -0.001)
            return Math.max(1 - limit, 1 - widthStep * Math.ceil(-slack / (width * widthStep)));
        if (last || !(spaces > 0) || slack < width * widthStep) return 1;
        // Minimize the relaxation of spacing error and deformation for this
        // edge. One width per break keeps the existing graph size.
        var ratio = width / spaces;
        var stiffness = widthPenalty / (widthCap * widthCap);
        var preferred = slack / spaces * ratio / (ratio * ratio + stiffness);
        var steps = Math.min(Math.floor(slack / (width * widthStep)), Math.round(preferred / widthStep));
        return Math.min(1 + limit, 1 + widthStep * steps);
    }

    // Document metadata transports style rules only. Layout reads compiled
    // CParaPr, so it follows the engine's existing inheritance and history.
    function decode(raw, present, field) {
        if (!present && (raw === null || raw === undefined)) return {version:0,styles:[],unsupported:false};
        try {
            if (typeof raw !== 'string' || raw.length>2097152) throw Error('Invalid profile');
            var value=JSON.parse(raw);
            if (value && value.version===1 && !usesValue(field) && typeof value.enabled==='boolean')
                return {version:1,enabled:value.enabled,unsupported:false};
            if (!value || value.version!==2 || !Array.isArray(value.styles) || value.styles.length>10000) throw Error('Invalid style profile');
            var seen=new Set();
            if (value.styles.some(function(entry) {
                if (!entry || typeof entry.id!=='string' || !entry.id || entry.id.length>256
                    || !validStyleValue(field,usesValue(field) ? entry.value : entry.enabled) || seen.has(entry.id)) return true;
                seen.add(entry.id);return false;
            })) throw Error('Invalid style identities');
            return {version:2,styles:value.styles,unsupported:false};
        } catch (error) { return {unsupported:true}; }
    }
    function readProfile(doc, name) {
        var properties=doc.CustomProperties ? doc.CustomProperties.getAllProperties() : [];
        for (var i=0;i<properties.length;++i)
            if (properties[i].asc_getName()===name) return decode(properties[i].asc_getValue(),true,name);
        return decode(null);
    }
    function prepare(doc) {
        if (!doc.CustomProperties) return;
        var styles=doc.GetStyles().Style;
        allStyleFields.forEach(function(field) {
            var profile=readProfile(doc,field);
            if (profile.unsupported) return; // Keep foreign/invalid metadata literal.
            var entries=Object.keys(styles).sort().filter(function(id) {
                return styles[id].Get_Type()===1 && validStyleValue(field,styles[id].ParaPr[field]);
            }).map(function(id) { return usesValue(field) ? {id:id,value:styles[id].ParaPr[field]} : {id:id,enabled:styles[id].ParaPr[field]}; });
            if (!entries.length && profile.version===0) return;
            AscCommon.History.TurnOff();
            try { doc.CustomProperties.AddProperty(field,AscCommon.c_oVariantTypes.vtLpwstr,JSON.stringify({version:2,styles:entries})); }
            finally { AscCommon.History.TurnOn(); }
        });
    }
    function restore(doc, sourceStyles) {
        if (!doc.CustomProperties) return;
        var styles=doc.GetStyles();
        allStyleFields.forEach(function(field) {
            var profile=readProfile(doc,field);
            if (profile.version===0) return;
            if (profile.version===1) {
                // Legacy document activation also covered native default styles
                // that the file omitted; migrate every registered paragraph style.
                Object.keys(styles.Style).forEach(function(id) {
                    var style=styles.Style[id];
                    if (style.Get_Type()===1) style.ParaPr[field]=profile.enabled;
                });
                return;
            }
            // Deserialization precedes initial layout; no author action is made.
            Object.keys(sourceStyles).forEach(function(id) {
                var style=sourceStyles[id] && sourceStyles[id].style;
                if (style && styles.Get(style.Get_Id())===style && style.Get_Type()===1)
                    style.ParaPr[field]=undefined;
            });
            if (profile.version!==2) return;
            profile.styles.forEach(function(entry) {
                var style=sourceStyles[entry.id] && sourceStyles[entry.id].style;
                if (style && styles.Get(style.Get_Id())===style && style.Get_Type()===1)
                    style.ParaPr[field]=usesValue(field) ? entry.value : entry.enabled;
            });
        });
    }
    function configuration(pr) {
        var value=opticalIntensity(pr), width=pr.ComposerWidthAdjustment;
        return {composer:pr.ParagraphComposer===true ? enabledProfile : disabledProfile,
            optical:value ? enabledProfile : disabledProfile,intensity:value,redistribution:redistribution(pr),
            widthAdjustment:pr.ParagraphComposer===true && pr.Jc===AscCommon.align_Justify
                && validStyleValue('ComposerWidthAdjustment',width) && (width&1) ? (width>>1)*widthStep : 0};
    }
    // Low two bits enable punctuation and letters. The quotient stores both
    // percentages in base 101 so that zero and inheritance stay distinct.
    function opticalIntensity(pr) {
        if (pr.OpticalMarginAlignment!==true) return 0;
        var value=pr.OpticalIntensity;
        if (!validStyleValue('OpticalIntensity',value)) return valueFields.OpticalIntensity;
        var percentages=value>>2;
        if ((value&1) && percentages%101 || (value&2) && percentages>=101) return value;
        return 0;
    }
    function redistribution(pr) {
        if (pr.ParagraphComposer!==true) return 0;
        var value=pr.SpaceRedistribution;
        return validStyleValue('SpaceRedistribution',value) ? ((value&1) ? value>>1 : 0) : 10;
    }
    function marginScales(value) {
        return [value&1 ? ((value>>2)%101)/100 : 0,value&2 ? Math.floor((value>>2)/101)/100 : 0];
    }
    // Profile 1: conservative optical fractions of the shaped ink, bounded by
    // its advance and half an em. These are our profile, not imported tables.
    function opticalClass(text) {
        var base=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
        if (base.length!==1) return null;
        if ('\u0022\u0027\u2018\u2019\u201c\u201d\u00ab\u00bb'.indexOf(base)>=0) return [.65,.65,.85];
        if ('.:,;!\u2026'.indexOf(base)>=0) return [0,.65,.85];
        if ('([{'.indexOf(base)>=0) return [.35,0,.6];
        if (')]}'.indexOf(base)>=0) return [0,.35,.6];
        if ('-\u2010\u2011\u2013\u2014'.indexOf(base)>=0) return [.4,.4,.6];
        if ('AVWavwy'.indexOf(base)>=0) return [.08,.08,.18,1];
        if ('TFTY'.indexOf(base)>=0) return [.04,.08,.18,1];
        if ('COQGcoeq'.indexOf(base)>=0) return [.035,.035,.15,1];
        return null;
    }
    function opticalMeasure(item, cache, nativeAdvance) {
        if (!item.GetGrapheme || !item.GetCodePoint || !(item.GetWidth()>0)) return zeroOptical;
        var grapheme=item.GetGrapheme(),size=((item.Flags>>>16)&65535)/64;
        if (!(size>0) || grapheme===AscFonts.NO_GRAPHEME) return zeroOptical;
        var advance=nativeAdvance===undefined ? item.GetWidth() : nativeAdvance;
        var key=grapheme+':'+size+':'+item.GetCodePoint()+':'+advance;
        if (cache.has(key)) return cache.get(key);
        // Native grapheme buffers are immutable. Consult the scoped metric
        // cache before re-reading their code points, including zero results.
        var profile=opticalClass(String.fromCodePoint(item.GetCodePoint()));
        var cps=profile && AscFonts.GetGraphemeCodePoints(grapheme);
        if (!profile || String.fromCodePoint.apply(String,cps).normalize('NFD').replace(/[\u0300-\u036f]/g,'').length!==1) {
            if (cache.size<4096) cache.set(key,zeroOptical);
            return zeroOptical;
        }
        // Use the native canonical size: pixel quantization at the authored
        // size can erase small letter fractions. One native measurement-only
        // context preserves the editor's active font and bounds font caching
        // by loaded faces/styles rather than every authored font size.
        if (!opticalMeasurer) {
            var measurer=new AscCommon.CTextMeasurer();
            measurer.Init();
            opticalMeasurer=measurer;
        }
        var measureSize=AscFonts.MEASURE_FONTSIZE || 576;
        var box=AscFonts.GetGraphemeBBox(grapheme,measureSize,72,opticalMeasurer);
        cache.measurements=(cache.measurements||0)+1;
        var scale=size/measureSize*25.4/72;
        var min=box.minX*scale,max=box.maxX*scale,ink=max-min;
        if (!(advance>0) || !(ink>0) || !Number.isFinite(min) || !Number.isFinite(max)) throw Error('Métricas óticas inválidas.');
        var cap=Math.min(advance*profile[2],size*25.4/72*.5);
        var result={left:profile[0] ? Math.max(0,Math.min(cap,min+ink*profile[0])) : 0,
            right:profile[1] ? Math.max(0,Math.min(cap,advance-max+ink*profile[1])) : 0,inkLeft:min,inkRight:max-advance,
            category:profile[3]||0};
        if (cache.size<4096) cache.set(key,result);
        return result;
    }
    function withFontContext(callback) {
        var m=AscCommon.g_oTextMeasurer,last=m.m_oLastFont;
        var setup=[last.SetUpName,last.SetUpSize,last.SetUpStyle,last.SetUpDpi];
        var origin=m.LastFontOriginInfo,originValues=origin && Object.assign({},origin);
        var manager=m.m_oManager,gid=manager && manager.m_bStringGID;
        try {return callback();}
        finally {
            m.SetFontInternal.apply(m,setup);
            if (origin) {m.LastFontOriginInfo=origin;Object.assign(origin,originValues);}
            if (manager) manager.SetStringGID(gid);
        }
    }
    function rightEdge(units,from,to,cache) {
        var index=to-1,item=units[index].item;
        while (index>from && item.GetGrapheme && item.GetGrapheme()===AscFonts.NO_GRAPHEME
            && item.IsCombiningMark && item.IsCombiningMark()) item=units[--index].item;
        var advance=0;
        for (var i=index;i<to;++i) advance+=units[i].item.GetWidth();
        return opticalMeasure(item,cache,advance);
    }
    function leftEdge(units,from,to,cache) {
        var advance=units[from].item.GetWidth(),index=from+1;
        while (index<to) {
            var item=units[index].item;
            if (!item.GetGrapheme || item.GetGrapheme()!==AscFonts.NO_GRAPHEME || !item.IsCombiningMark || !item.IsCombiningMark()) break;
            advance+=item.GetWidth();index++;
        }
        return opticalMeasure(units[from].item,cache,advance);
    }
    function documentState(doc) {
        var state = documents.get(doc);
        if (!state) { state = { plans:0, hits:0, composed:0, shapes:0, shapeChars:0, measurements:0, opticalMeasurements:0, points:0, shapeHits:0, planHits:0, reasons:{}}; documents.set(doc,state); }
        return state;
    }
    // Speculative widths are scoped to a native recalculation and font streams.
    // Paragraph models release their temporary planning helper after use.
    function clearMeasures(doc) { var state=documentState(doc);state.measureCache=null;state.planCache=null; }
    var fonts;
    function fontEpoch() {
        var streams=window.AscFonts && window.AscFonts.g_fonts_streams;
        var length=streams ? streams.length : 0;
        if (!fonts || fonts.streams!==streams || fonts.length!==length) fonts={streams:streams,length:length};
        return fonts;
    }
    function measureCache(doc) {
        var state=documentState(doc),epoch=doc.GetRecalcId ? doc.GetRecalcId() : null;
        // Installed Word/x2t loaders append immutable font bytes to this native
        // array. Native-stream conversion preserves those bytes. Ref + length
        // detect font completion between layout timers without a new observer.
        var fonts=fontEpoch();
        // Only immutable numeric plans and format identities cross native
        // recalculations. Every lookup follows fresh native measurement and an
        // exact comparison of the complete planning input, including geometry.
        // Stable format IDs also distinguish same-width fonts whose internal
        // hyphen fragments can shape differently. Font completion expires all.
        if (!state.planCache || state.planCache.fonts!==fonts)
            state.planCache={fonts:fonts,formats:new Map(),characters:0,plans:new Map(),bytes:0,count:0};
        if (!state.measureCache || state.measureCache.epoch!==epoch
            || state.measureCache.fonts!==fonts)
            state.measureCache={epoch:epoch,fonts:fonts,formats:state.planCache.formats,planning:state.planCache,widths:new Map(),shapedEdges:new Map(),optical:new Map(),characters:state.planCache.characters};
        return state.measureCache;
    }
    function checkMeasures(doc) { measureCache(doc); }
    function sync(doc) { documentState(doc).measureCache=null; return false; }
    function reason(doc, key) {
        var state = documentState(doc);
        state.reasons[key] = (state.reasons[key] || 0) + 1;
    }
    function eligible(paragraph, pr, profile, optical, nativeLayout, balance) {
        if (balance === undefined) balance = balanceProfile(pr);
        var doc = paragraph.GetLogicDocument();
        if (!doc || (!balance && !(profile ? profile.enabled : pr.ParagraphComposer===true) && !(optical ? optical.enabled : opticalIntensity(pr))) || paragraph.Parent !== doc
            || paragraph.GetTopDocumentContent() !== doc || paragraph.IsTableCellContent()
            || !paragraph.Is_Inline() || paragraph.Get_SectionPr()
            || pr.Bidi || (!balance && pr.Jc !== AscCommon.align_Left && pr.Jc !== AscCommon.align_Justify)
            || (!balance && pr.NumPr) || paragraph.Get_FramePr && paragraph.Get_FramePr()) return false;
        var section = paragraph.Get_SectPr();
        if (!section || section.GetColumnCount() !== 1 || section.GetGutter() !== 0) return false;
        // A wrapping anchor elsewhere can affect this paragraph. Until variable
        // bands are supported, retain the native layout for such documents.
        var drawings = doc.DrawingObjects && doc.DrawingObjects.drawingObjects;
        if (!nativeLayout && drawings && drawings.some(function(d){ return wrapsBody(doc,d); })) return false;
        return true;
    }
    // A header/footer object whose wrap band stays outside the page's body
    // frame (such as a logo above the top margin) never yields body ranges.
    function wrapsBody(doc, drawing) {
        if (!drawing.Use_TextWrap || !drawing.Use_TextWrap()) return false;
        if (!drawing.isHdrFtrChild || !drawing.isHdrFtrChild(false)) return true;
        var bounds=drawing.GraphicObj && drawing.GraphicObj.bounds,distance=drawing.Distance || {};
        var frame=Number.isInteger(drawing.PageNum) && doc.GetPageContentFrame && doc.GetPageContentFrame(drawing.PageNum);
        if (!bounds || !frame || ![bounds.t,bounds.b,frame.Y,frame.YLimit].every(Number.isFinite)) return true;
        return bounds.b+(distance.B||0)>frame.Y && bounds.t-(distance.T||0)<frame.YLimit;
    }
    function invalidate(paragraph) { var had = paragraphs.has(paragraph); paragraphs.delete(paragraph); return had; }
    function position(unit) {
        var pos = new AscWord.CParagraphContentPos();
        if (unit.runPath) unit.runPath.forEach(function(index){pos.Add(index);});
        else pos.Add(unit.runIndex);
        pos.Add(unit.index);
        return pos;
    }
    // Bookmarks (such as the TOC's _Toc anchors) and comment marks only record
    // their position during native layout; they take no width on the line.
    function zeroWidthMark(item) {
        return AscWord.CParagraphBookmark && item instanceof AscWord.CParagraphBookmark
            || AscCommon.ParaComment && item instanceof AscCommon.ParaComment;
    }
    function visitRuns(content, callback, path) {
        for (var i=0;i<content.length;++i) {
            var item=content[i];
            if (item instanceof AscWord.ParaRun) {
                if (item.IsMathRun() || callback(item,i,path ? path.concat(i) : null)===false) return false;
            } else if (AscWord.ParaHyperlink && item instanceof AscWord.ParaHyperlink) {
                if (!visitRuns(item.Content,callback,path ? path.concat(i) : [i])) return false;
            } else if (!zeroWidthMark(item)) return false;
        }
        return true;
    }
    function endnoteReference(item) {
        return AscWord.CRunEndnoteReference && item instanceof AscWord.CRunEndnoteReference;
    }
    function collect(paragraph, wrap, optical, intensity, preserved, adjustWidth, balance) {
        // One native paragraph end leaves exactly units.length + 1 metrics.
        // Fixed numeric storage avoids growing and copying four JS arrays.
        var capacity=0,runs=[];
        if (!visitRuns(paragraph.Content,function(run,index,path){
            capacity+=run.Content.length;runs.push({run:run,index:index,path:path});
        })) return null;
        var units=[],references=[],referenceRuns=new Set(),prefix=new Float64Array(capacity),spaces=new Float64Array(capacity),endUnit=null,condensable=true;
        // The author text is immutable during this planning pass. Index UTF-16
        // slices once instead of rebuilding every speculative hyphen fragment.
        var authorText='',textOffsets=new Uint32Array(capacity);
        var counters=documentState(paragraph.GetLogicDocument()),cache=measureCache(paragraph.GetLogicDocument());
        var opticalBefore=cache.optical.measurements||0;
        var scales=optical ? marginScales(intensity) : null;
        function scale(edge) { return scales[edge.category]||0; }
        function formatKey(run,textPr) {
            if (run.GetParentForm && run.GetParentForm()) return null;
            var signature=JSON.stringify([textPr,!!(run.IsUseAscFont && run.IsUseAscFont(textPr))]);
            var entry=cache.formats.get(signature);
            if (entry && entry.snapshot.IsEqual && !entry.snapshot.IsEqual(textPr)) return null;
            if (!entry) {
                if (cache.formats.size>=4096 || cache.characters+signature.length>1048576) return null;
                entry={id:cache.formats.size,snapshot:textPr.Copy ? textPr.Copy() : textPr};
                cache.formats.set(signature,entry);cache.characters+=signature.length;cache.planning.characters+=signature.length;
            }
            return entry.id;
        }
        for (var r = 0; r < runs.length; ++r) {
            var entry=runs[r],run=entry.run;
            var textPr = run.Get_CompiledPr(false);
            // The native shaper applies last-line tracking in both the trial
            // paragraph and the actual layout. Key cached fragments by the
            // same style, including that temporary spacing.
            if (adjustWidth && AscWord.LastLineAdjustment) textPr = AscWord.LastLineAdjustment.textPr(run,textPr);
            if (textPr.CS || textPr.RTL) return null;
            run.Recalculate_MeasureContent();
            var format=formatKey(run,textPr);
            for (var i = 0; i < run.Content.length; ++i) {
                var item = run.Content[i];
                if (item.Type === para_End) { endUnit = {item:item, run:run, runIndex:entry.index, runPath:entry.path, index:i}; continue; }
                var reference=endnoteReference(item),manual=balance && lineBreak(item);
                if (endUnit || item.Type !== para_Text && item.Type !== para_Space && !reference && !manual) return null;
                if (item.Type === para_Text) {
                    if (item.getBidiType() & AscBidi.FLAG.RTL) return null;
                    if (preserved && (item.IsTemporary() || item.IsTemporaryHyphenAfter()))
                        preserved.text.push([item, item.SaveRecalculateObject()]);
                    item.ResetTemporaryGrapheme(); item.ResetTemporaryHyphenAfter();
                } else if (item.Type === para_Space) {
                    if (preserved && item.Width !== item.WidthOrigin)
                        preserved.spaces.push([item, item.Width]);
                    item.ResetCondensedWidth();
                    // Native condensation scales WidthOrigin, not script gaps
                    // or balanced CJK spaces. Keep those contexts unchanged.
                    if (!Number.isFinite(item.WidthOrigin) || Math.abs(item.GetWidth()-item.WidthOrigin/AscWord.TEXTWIDTH_DIVIDER)>1e-9) condensable=false;
                }
                var unit = {item:item, run:run, runIndex:entry.index, runPath:entry.path, index:i, space:item.Type === para_Space || !!manual, manual:!!manual, hint:textPr.RFonts.Hint, format:format};
                if (reference) {unit.referenceWidth=item.GetWidth();unit.offset=units.length;references.push(unit);referenceRuns.add(run);}
                units.push(unit);
                if (authorText!==null) authorText=manual ? authorText+'\n' : item.GetCodePoint ? authorText+String.fromCodePoint(item.GetCodePoint()) : null;
                textOffsets[units.length]=authorText===null ? 0 : authorText.length;
                prefix[units.length]=prefix[units.length-1]+(manual ? 0 : item.GetWidth());
                spaces[units.length]=spaces[units.length-1]+(unit.space && !manual?item.GetWidth():0);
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
            if (left.manual) { points.push({offset:at,hyphen:false,forced:true});continue; }
            if (right.space) continue;
            if (endnoteReference(right.item)) continue;
            if (right.item.IsCombiningMark && right.item.IsCombiningMark()) continue;
            var previous = at-1;
            while (previous >= 0 && units[previous].space && !units[previous].manual) --previous;
            var ordinary = (left.space && previous >= 0 && !units[previous].manual && units[previous].item.CanBeAtEndOfLine() && right.item.CanBeAtBeginOfLine())
                || (!left.space && left.item.IsSpaceAfter(left.hint) && right.item.CanBeAtBeginOfLine())
                || (!left.space && right.item.IsSpaceBefore(right.hint)
                    && left.item.CanBeAtEndOfLine() && right.item.CanBeAtBeginOfLine());
            if (ordinary) points.push({offset:at, hyphen:false});
            else if (!balance && wrap.isAutoHyphenation() && left.item.isHyphenAfter()
                && !right.item.IsLigatureContinue() && left.item.CanBeAtEndOfLine() && right.item.CanBeAtBeginOfLine()) {
                // Native getAutoHyphenWidth depends only on the compiled run
                // font/size once these text/hyphen guards have succeeded.
                var widthKey=left.format===null ? null : 'hyphen:'+left.format;
                var hyphenWidth=widthKey===null ? undefined : cache.widths.get(widthKey);
                if (hyphenWidth===undefined) {
                    hyphenWidth=wrap.getAutoHyphenWidth(left.item,left.run);
                    if (widthKey!==null && cache.widths.size<4096 && cache.characters+widthKey.length<=1048576) {
                        cache.widths.set(widthKey,hyphenWidth);cache.characters+=widthKey.length;
                    }
                }
                hyphens.set(at,hyphenWidth);
                points.push({offset:at, hyphen:true});
            }
        }
        points.push({offset:units.length, hyphen:false,forced:!!units[units.length-1].manual});
        function shapedWidth(from,to,borders) {
            if (from === to) return 0;
            var first=units[from],last=to===units.length ? endUnit : units[to],key=null;
            // A reference inherits GetCodePoint()=0, but its advance changes
            // with native numbering. Such runs cannot use text-only keys.
            if (authorText!==null && first.format!==null && first.run===units[to-1].run && !referenceRuns.has(first.run))
                key=first.format+':'+authorText.slice(textOffsets[from],textOffsets[to]);
            var needEdges=optical && !!borders;
            var cachedWidth=key===null ? undefined : cache.widths.get(key);
            var cachedEdges=needEdges && key!==null ? cache.shapedEdges.get(key) : null;
            if (cachedWidth!==undefined && (!needEdges || cachedEdges)) {
                counters.shapeHits++;
                if (needEdges) assignEdges(borders,cachedEdges);
                return cachedWidth;
            }
            counters.shapes++; counters.shapeChars += to-from;
            paragraph.ShapeTextInRange(position(first),position(last));
            var width = 0;
            for (var k = from; k < to; ++k) width += units[k].item.GetWidth();
            var firstEdge=needEdges ? leftEdge(units,from,to,cache.optical) : null;
            var lastEdge=needEdges ? rightEdge(units,from,to,cache.optical) : null;
            var edges=needEdges ? {first:firstEdge,last:lastEdge} : null;
            if (borders && edges) assignEdges(borders,edges);
            for (var q = from; q < to; ++q) if (units[q].item.Type===para_Text) units[q].item.ResetTemporaryGrapheme();
            if (key!==null && cache.widths.size<4096 && cache.characters+key.length<=1048576) {
                cache.widths.set(key,width);cache.characters+=key.length;
                if (edges) cache.shapedEdges.set(key,edges);
            }
            return width;
        }
        function assignEdges(target,edges) {
            target.left=edges.first.left*scale(edges.first); target.inkLeft=edges.first.inkLeft;
            target.right=edges.last.right*scale(edges.last); target.inkRight=edges.last.inkRight;
        }
        var prefixAdjust = new Map(), suffixAdjust = new Map(),suffixOptical = new Map();
        hyphens.forEach(function(_,offset) {
            var a = wordStart[offset], b = wordEnd[offset];
            prefixAdjust.set(offset,shapedWidth(a,offset) - (prefix[offset]-prefix[a]));
            var borders={};
            suffixAdjust.set(offset,shapedWidth(offset,b,borders) - (prefix[b]-prefix[offset]));
            if (optical) suffixOptical.set(offset,borders);
        });
        var opticalLeft=new Float64Array(units.length+1),opticalRight=new Float64Array(units.length+1);
        var opticalLeftInk=new Float64Array(units.length+1),opticalRightInk=new Float64Array(units.length+1);
        if (optical) points.forEach(function(point) {
            var offset=point.offset,trim=offset;
            if (offset<units.length && !units[offset].space) {var first=leftEdge(units,offset,units.length,cache.optical);opticalLeft[offset]=first.left*scale(first);opticalLeftInk[offset]=first.inkLeft;}
            while (trim>0 && units[trim-1].space) --trim;
            if (trim>0 && !point.hyphen) {var last=rightEdge(units,0,trim,cache.optical);opticalRight[offset]=last.right*scale(last);opticalRightInk[offset]=last.inkRight;}
            else if (trim>0 && point.hyphen) {
                var unit=units[trim-1],advance=hyphens.get(offset);
                var edgeKey=unit.format===null ? null : 'hyphen:'+unit.format+':'+(unit.item.Flags>>>16)+':'+advance;
                var hyphenEdge=edgeKey===null ? undefined : cache.optical.get(edgeKey);
                if (hyphenEdge===undefined) {
                    var textPr=unit.run.Get_CompiledPr(false),info=textPr.GetFontInfo(AscWord.fontslot_ASCII);
                    hyphenEdge=withFontContext(function() {
                        var measurer=AscCommon.g_oTextMeasurer;
                        var glyph=measurer.GetGraphemeByUnicode(45,info.Name,info.Style);
                        return opticalMeasure({GetCodePoint:function(){return 45;},GetGrapheme:function(){return glyph;},
                            GetWidth:function(){return advance;},Flags:unit.item.Flags},cache.optical);
                    });
                    if (edgeKey!==null && cache.optical.size<4096) cache.optical.set(edgeKey,hyphenEdge);
                }
                opticalRight[offset]=hyphenEdge.right*scale(hyphenEdge);opticalRightInk[offset]=hyphenEdge.inkRight;
            }
        });
        if (optical) suffixOptical.forEach(function(edge,offset){opticalLeft[offset]=edge.left;opticalLeftInk[offset]=edge.inkLeft;});
        counters.opticalMeasurements+=(cache.optical.measurements||0)-opticalBefore;
        return {units:units, references:references, endUnit:endUnit, points:points, prefix:prefix, spaces:spaces, condensable:condensable,opticalLeft:opticalLeft,opticalRight:opticalRight,opticalLeftInk:opticalLeftInk,opticalRightInk:opticalRightInk,
            hyphens:hyphens, wordStart:wordStart, wordEnd:wordEnd, maxWord:maxWord,
            prefixAdjust:prefixAdjust, suffixAdjust:suffixAdjust, shapedWidth:shapedWidth};
    }
    function planInput(model,geometry) {
        var size=2+3*model.units.length+4*model.points.length
            +3+2*(model.hyphens.size+model.prefixAdjust.size+model.suffixAdjust.size);
        if (size*8>1048576) return null;
        var values=new Float64Array(size),at=0;
        values[at++]=model.units.length;
        for (var i=0;i<model.units.length;++i) {
            var unit=model.units[i];
            if (unit.format===null || !unit.manual && !unit.item.GetCodePoint) return null;
            // Format IDs are bounded to 0..4095. Pack the two small native
            // integers and space/nested flags exactly (well below 2^53), leaving
            // more of the same one-MiB budget for the pre-edit/Undo pair.
            values[at++]=(unit.manual ? 10 : unit.item.GetCodePoint())*16384+unit.format*4+(unit.space?2:0)+(unit.runPath?1:0);
            values[at++]=model.prefix[i+1];values[at++]=model.spaces[i+1];
        }
        values[at++]=model.points.length;
        model.points.forEach(function(p){values[at++]=p.offset;values[at++]=p.forced?2:p.hyphen?1:0;values[at++]=model.opticalLeft[p.offset];values[at++]=model.opticalRight[p.offset];});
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
        var balance=balanceProfile(pr);
        return visitRuns(paragraph.Content,function(run) {
            for (var k = 0; k < run.Content.length; ++k) {
                var type = run.Content[k].Type;
                if (type !== para_Text && type !== para_Space && type !== para_End && !endnoteReference(run.Content[k]) && !(balance && lineBreak(run.Content[k]))) return false;
            }
        });
    }
    function canRecalculateSinglePage(paragraph, nativeLayout) {
        var doc = paragraph.Parent;
        if (paragraph.Pages.length !== 1 || paragraph.Pages[0].StartLine !== 0 || !paragraph.Lines.length
            || doc.FullRecalc.Id !== null || doc.IsTrackRevisions()) return false;

        return visitRuns(paragraph.Content, function(run, index, path) {
            if (path || run.GetReviewType() !== reviewtype_Common || run.HavePrChange()) return false;
            for (var i = 0; i < run.Content.length; ++i) {
                var item = run.Content[i];
                // Native trials support inline drawings; owned floating objects
                // still require document-level flow negotiation.
                if (item.Type !== para_Text && item.Type !== para_Space && item.Type !== para_End
                    && !(nativeLayout && item.Type === para_Drawing && item.Is_Inline())) return false;
                if (item.Type === para_Text && (item.getBidiType() & AscBidi.FLAG.RTL)) return false;
            }
        });
    }
    function hasPlan(paragraph) {
        var state=paragraphs.get(paragraph);
        return !!(state && (state.balance || state.profile.enabled) && state.plan && !state.measuringReferences);
    }
    function balanceFallback(paragraph,wrap,pr,key,numberingWidth) {
        beginRange(paragraph,wrap,pr,true);
        var state=paragraphs.get(paragraph);
        if (!state) {state={profile:disabledProfile,optical:disabledProfile,plan:null};paragraphs.set(paragraph,state);}
        state.balanceFallbackKey=key;state.numberingWidth=numberingWidth;
    }
    function beginRange(paragraph, wrap, pr, skipBalance, numberingWidth) {
        wrap.ComposerLine = null;
        var doc=paragraph.GetLogicDocument();
        if (!doc) return;
        var config=configuration(pr),profile=config.composer,optical=config.optical;
        var balance=skipBalance ? null : balanceProfile(pr);
        if (balance) { optical=disabledProfile;config.redistribution=0;config.widthAdjustment=0; }
        if (!eligible(paragraph,pr,profile,optical,false,balance)) { paragraphs.delete(paragraph); return; }
        var state=paragraphs.get(paragraph);
        if (state && state.measuringReferences) return;
        var width = wrap.XLimit - wrap.XStart - pr.Ind.Left - pr.Ind.Right;
        var firstWidth = width - pr.Ind.FirstLine;
        if (balance && pr.NumPr) {
            // The first run supplies the freshly measured marker AND suffix.
            // Never plan from paragraph.Numbering left over from an older pass.
            if (wrap.Line===0 && numberingWidth===undefined) return;
            if (numberingWidth===undefined) numberingWidth=state && state.numberingWidth;
            if (!Number.isFinite(numberingWidth) || numberingWidth<0) return;
            firstWidth-=numberingWidth;
        }
        var pageWidth=optical.enabled ? paragraph.Get_SectPr().GetPageWidth() : 0;
        var leftFirst=Math.max(0,wrap.XStart+pr.Ind.Left+pr.Ind.FirstLine),leftLater=Math.max(0,wrap.XStart+pr.Ind.Left);
        var rightLimit=Math.max(0,pageWidth-wrap.XLimit+pr.Ind.Right);
        var condensed=!balance && !!(wrap.IsCondensedSpaces && wrap.IsCondensedSpaces()
            && !(paragraph.IsBalanceSingleByteDoubleByteWidth && paragraph.IsBalanceSingleByteDoubleByteWidth()));
        var optics=config.redistribution ? window.AscWord.ParagraphOptical : null;
        var integrated=!!optics;
        var originX=wrap.XStart+pr.Ind.Left;
        var originY=wrap.Line===0 ? wrap.Y : state && state.originY;
        var yLimit=wrap.Line===0 ? wrap.YLimit : state && state.yLimit;
        var key = [width,firstWidth,pr.Jc,wrap.autoHyphenation,wrap.autoHyphenLimit,wrap.hyphenationZone,wrap.XStart,wrap.XLimit,profile.enabled,config.intensity,config.redistribution,pageWidth,condensed,config.widthAdjustment].join(':');
        if (balance) key+=':balance:'+pr.BalanceLines;
        if (integrated) key+=':optical-v1:'+[
            pr.Spacing && pr.Spacing.LineRule,pr.Spacing && pr.Spacing.Line,
            pr.Ind.Left,pr.Ind.Right,pr.Ind.FirstLine,
            originX,originY,yLimit].join(':');
        if (balance && state && state.balanceFallbackKey===key) return balanceFallback(paragraph,wrap,pr,key,numberingWidth);
        if (state && state.key === key && state.profile === profile && state.optical === optical) {
            documentState(doc).hits++;
        } else {
            // A change of page origin can require a new plan in the middle of
            // a paragraph. Measure unwrapped text without clearing native
            // shaping, hyphens or space widths on the pages already laid out.
            var preserved = wrap.Line > 0 ? {text:[], spaces:[]} : null;
            try {
                var model = collect(paragraph,wrap,optical.enabled,config.intensity,preserved,config.widthAdjustment,balance);
                state = {key:key, balance:balance, lineMap:[0], numberingWidth:numberingWidth, profile:profile, optical:optical, model:model, plan:null,leftFirst:leftFirst,leftLater:leftLater,rightLimit:rightLimit,originY:originY,yLimit:yLimit};
                paragraphs.set(paragraph,state);
                if (!model) { reason(doc,'unsupported-content'); return; }
                var allowCondense=condensed && model.condensable;
                var adjustWidth=model.references.length ? 0 : config.widthAdjustment;
                if (optical.enabled) model.points.forEach(function(point) {
                    var at=point.offset;model.opticalLeft[at]=Math.min(model.opticalLeft[at],Math.max(0,(at===0?leftFirst:leftLater)+Math.min(0,model.opticalLeftInk[at])));
                    model.opticalRight[at]=Math.min(model.opticalRight[at],Math.max(0,rightLimit-Math.max(0,model.opticalRightInk[at])));
                });
                var exact = new Map(),exactOptical = new Map();
                var counters=documentState(doc);
                counters.points += model.points.length;
                var cache=measureCache(doc),planning=cache.planning,identity=planInput(model,key+':'+allowCondense),shared=null,sharedRecord=null;
                // The quota belongs to the shared cache generation. An OFF
                // paragraph must not shrink it after active tracking promoted it.
                if (!planning.tracking && AscWord.LastLineAdjustment && AscWord.LastLineAdjustment.active(pr)) planning.tracking=true;
                var bucket=identity && planning.plans.get(identity.key);
                if (bucket) for (var b=0;b<bucket.length;++b)
                    if (equalInput(identity.values,bucket[b].values)) {shared=bucket[b].plan;sharedRecord=bucket[b].optical;break;}
                if (shared) {
                    state.plan=copyPlan(shared);counters.planHits++;
                    if (integrated) optics.restoreRecord(paragraph,sharedRecord,state.plan);
                }
                else {
                // Resolve point metrics once. The hot edge loop then uses numeric
                // lookups instead of repeating Map probes and trimming spaces.
                var length=model.units.length+1,endPrefix=new Float64Array(length),endSpace=new Float64Array(length);
                var startAdjust=new Float64Array(length),endAdjust=new Float64Array(length),hyphenWidth=new Float64Array(length);
                var endMinimum=new Float64Array(length),startLower=new Float64Array(length),isHyphen=new Uint8Array(length),endWordStart=new Uint32Array(length),minimum=Infinity;
                var wordBoundary=0;
                model.points.forEach(function(point){endWordStart[point.offset]=wordBoundary;if(!point.hyphen)wordBoundary=point.offset;});
                for (var p=model.points.length-1;p>=0;--p) {
                    var offset=model.points[p].offset,trim=offset;
                    while (trim>0 && model.units[trim-1].space) --trim;
                    endPrefix[offset]=model.prefix[trim];endSpace[offset]=model.spaces[trim];
                    endWordStart[offset]=trim>0 ? Math.max(model.wordStart[trim-1],endWordStart[offset]) : 0;
                    startAdjust[offset]=model.suffixAdjust.get(offset)||0;endAdjust[offset]=model.prefixAdjust.get(offset)||0;
                    hyphenWidth[offset]=model.hyphens.get(offset)||0;isHyphen[offset]=model.hyphens.has(offset)?1:0;
                    var base=endPrefix[offset]+endAdjust[offset]+hyphenWidth[offset]-model.opticalRight[offset]-(allowCondense ? .25*endSpace[offset] : 0);
                    var error=8*Number.EPSILON*(Math.abs(endPrefix[offset])+Math.abs(endAdjust[offset])+Math.abs(hyphenWidth[offset])+1);
                    minimum=Math.min(minimum,base-error);endMinimum[offset]=minimum;
                    var shift=-model.prefix[offset]+startAdjust[offset]-model.opticalLeft[offset]+(allowCondense ? .25*model.spaces[offset] : 0);
                    startLower[offset]=shift-8*Number.EPSILON*(Math.abs(model.prefix[offset])+Math.abs(startAdjust[offset])+1);
                }
                // solve consumes this result immediately and stores only numbers.
                // One scratch value avoids one short-lived object per measured edge.
                var measuredEdge={width:0,spaceWidth:0,minimumWidth:0,naturalWidth:undefined,widthScale:1,widthPenalty:0};
                var input = {points:model.points, width:width, firstWidth:firstWidth,
                    originX:originX,availableHeight:Number.isFinite(originY)&&Number.isFinite(yLimit)?yLimit-originY:undefined,
                    justify:pr.Jc === AscCommon.align_Justify, hyphenLimit:wrap.autoHyphenLimit, widthAdjustment:adjustWidth,
                    measure:function(from,to) {
                        counters.measurements++;
                        var natural=endPrefix[to]-model.prefix[from];
                        if (balance) natural=Math.max(0,natural);
                        if (isHyphen[from] && isHyphen[to] && model.wordStart[from]===model.wordStart[to-1]) {
                            var pair=from+':'+to;
                            natural=exact.has(pair)?exact.get(pair):natural+startAdjust[from]+endAdjust[to];
                        } else natural+=startAdjust[from]+endAdjust[to];
                        var hyphen=hyphenWidth[to];
                        if (hyphen && model.wordStart[to-1]>from) {
                            var wordX=model.prefix[model.wordStart[to-1]]-model.prefix[from]+startAdjust[from];
                            if (wrap.XStart+wordX>=wrap.XLimit-wrap.hyphenationZone) return null;
                        }
                        var left=model.opticalLeft[from];
                        if (optical.enabled && exactOptical.size && exactOptical.has(from+':'+to)) left=exactOptical.get(from+':'+to);
                        var measured=natural+hyphen-left-model.opticalRight[to],lower=0;
                        if (measured>(from===0?firstWidth:width)+0.001
                            && !(isHyphen[from] && to<model.wordEnd[from])) {
                            // Min over all future end metrics, never monotonicity of
                            // shaped prefixes. Unknown same-word fragments use zero.
                            lower=endMinimum[to]+startLower[from];
                            lower-=8*Number.EPSILON*(Math.abs(endMinimum[to])+Math.abs(startLower[from])+1);
                        }
                        var spaceWidth=endSpace[to]-model.spaces[from],capacity=from===0?firstWidth:width,fitWidth=measured;
                        // Reuse Word15's existing policy at the selected endpoint.
                        // The last native word segment controls its native limit;
                        // this is not an unconditional 25% permission. The run
                        // pass remains responsible for applying the contraction.
                        if (allowCondense && measured>capacity+.001 && spaceWidth>0) {
                            var wordFrom=Math.max(from,endWordStart[to]);
                            var firstEnd=wordFrom+1;
                            while(firstEnd<to && (model.units[firstEnd].item.IsLigatureContinue && model.units[firstEnd].item.IsLigatureContinue()
                                || model.units[firstEnd].item.IsCombiningMark && model.units[firstEnd].item.IsCombiningMark())) firstEnd++;
                            var firstGraphemeExtent=model.prefix[firstEnd]-model.prefix[from]+(startAdjust[from]||0)-left-model.opticalRight[to];
                            var last=to;while(last>wordFrom && model.units[last-1].space) last--;
                            // Native !Word checks the first grapheme without
                            // trying contraction. Only subsequent text can invoke
                            // tryCondenseSpaces; include its preceding SpaceLen.
                            if (firstGraphemeExtent<=capacity+.001 && firstEnd<last && model.units[last-1].item.Type===para_Text) {
                                var beforeWord=wordFrom;while(beforeWord>from && model.units[beforeWord-1].space) beforeWord--;
                                var wordWidth=endPrefix[to]-model.prefix[beforeWord]+endAdjust[to]+hyphen+(wordFrom===from?startAdjust[from]:0);
                                var reduction=.25*Math.min(12.5,wordWidth)/12.5*spaceWidth;
                                if (measured-reduction<capacity-.001) fitWidth=capacity;
                            }
                        }
                        var widthScale = 1, scalePenalty = 0;
                        if (adjustWidth) {
                            // Preserve native space condensation when it already
                            // fits. A scaled edge always uses one consistent width.
                            if (fitWidth === measured) {
                                widthScale = scaleWidthForEdge(measured, capacity, spaceWidth, to===model.units.length, adjustWidth);
                                fitWidth = measured *= widthScale;
                                spaceWidth *= widthScale;
                                var deformation = (widthScale - 1) / widthCap;
                                scalePenalty = widthPenalty * deformation * deformation;
                            }
                            if (lower > 0) lower *= 1 - adjustWidth;
                        }
                        measuredEdge.width=fitWidth;measuredEdge.spaceWidth=spaceWidth;measuredEdge.minimumWidth=lower;
                        measuredEdge.naturalWidth=allowCondense ? measured : undefined;
                        measuredEdge.widthScale=widthScale;measuredEdge.widthPenalty=scalePenalty;
                        return measuredEdge;
                    }};
                // Shape only selected same-word fragments. If a boundary interaction
                // changes their estimate, refine that edge and solve again. Each
                // refinement records a new exact edge, so this process is finite.
                var refined;
                do {
                    state.plan = balance ? balanceSegments(input,balance,model) : profile.enabled ? solve(input) : greedy(input); documentState(doc).plans++;
                    if (balance && !state.plan) return balanceFallback(paragraph,wrap,pr,key,numberingWidth);
                    if (state.plan && profile.enabled && integrated)
                        state.plan=optics.select(input,model,paragraph,state.plan,solve,config.redistribution);
                    refined = false;
                    if (state.plan) state.plan.lines.forEach(function(selected) {
                        var a=selected.from,b=selected.to,pair=a+':'+b;
                        if (model.hyphens.has(a) && model.hyphens.has(b)
                            && model.wordStart[a] === model.wordStart[b-1] && !exact.has(pair)) {
                            var borders={},actual=model.shapedWidth(a,b,borders);
                            var estimate=model.prefix[b]-model.prefix[a]+(model.suffixAdjust.get(a)||0)+(model.prefixAdjust.get(b)||0);
                            exact.set(pair,actual);
                            var actualLeft=optical.enabled ? Math.min(borders.left,Math.max(0,(a===0?leftFirst:leftLater)+Math.min(0,borders.inkLeft))) : 0;
                            if (optical.enabled) exactOptical.set(pair,actualLeft);
                            if (Math.abs(actual-estimate)>0.001 || optical.enabled && Math.abs(actualLeft-model.opticalLeft[a])>.001) refined=true;
                        }
                    });
                } while (refined);
                if (state.plan && optical.enabled) state.plan.lines.forEach(function(line) {
                    var pair=line.from+':'+line.to, scale=line.widthScale||1;
                    line.left=(exactOptical.has(pair)?exactOptical.get(pair):model.opticalLeft[line.from])*scale;
                    line.right=model.opticalRight[line.to]*scale;
                });
                if (state.plan && allowCondense) state.plan.lines.forEach(function(line){line.condense=line.width>(line.from===0?firstWidth:width)+.001;});
                if (state.plan && identity) {
                    // Rotate the bounded numeric cache instead of retaining only
                    // the first edits for the lifetime of a long-lived document.
                    var opticalRecord=integrated ? optics.cacheRecord(paragraph) : null;
                    var payloadBytes=identity.values.byteLength+(opticalRecord ? JSON.stringify(opticalRecord).length*2 : 0);
                    // Active tracking adds native spacing/page-origin and edit variants.
                    // Keep their bounded working set without rotating on every page.
                    var budget=planning.tracking ? 4194304 : 1048576;
                    if (planning.count>=(planning.tracking ? 512 : 256) || planning.bytes+payloadBytes>budget) {
                        planning.plans.clear();planning.bytes=0;planning.count=0;bucket=null;
                    }
                    if (payloadBytes<=budget) {
                        if (!bucket) {bucket=[];planning.plans.set(identity.key,bucket);}
                        bucket.push({values:identity.values,plan:copyPlan(state.plan),optical:opticalRecord});
                        planning.count++;planning.bytes+=payloadBytes;
                    }
                }
                }
                // The speculative helper captures the slice cache and native items.
                // Only immutable numeric plan data and the native model are needed now.
                delete model.shapedWidth;
                if (!state.plan) { reason(doc,'no-feasible-plan'); return; }
            } finally {
                if (preserved) {
                    preserved.text.forEach(function(entry){entry[0].LoadRecalculateObject(entry[1]);});
                    preserved.spaces.forEach(function(entry){entry[0].Width=entry[1];});
                }
            }
        }
        if (!state.plan || wrap.RangesCount !== 0 || wrap.Range !== 0) return;
        if (balance && wrap.Line===0) state.lineMap=[0];
        var line = state.plan.lines[balance ? state.lineMap[wrap.Line] : wrap.Line];
        if (line && line.native) return;
        if (!line || Math.abs((wrap.XEnd-wrap.X)-(wrap.Line === 0 ? firstWidth+(numberingWidth||0) : width)) > 0.02) {
            reason(doc,'variable-range'); return;
        }
        wrap.ComposerLine = {line:line, model:state.model, state:state,
            endItem:line.last || line.manual ? null : state.model.units[line.to].item};
    }
    function restartPage(paragraph,page) {
        var state=paragraphs.get(paragraph);
        if (!state || !state.rewindReferences) return false;
        if (page>0) return true;
        state.measuringReferences=false;state.rewindReferences=false;state.key=null;
        return false;
    }
    function endRange(paragraph,wrap) {
        var current = wrap.ComposerLine;
        if (!current) {
            var pending=paragraphs.get(paragraph);
            if (pending && pending.measuringReferences && wrap.End) {pending.rewindReferences=true;return false;}
            if (pending && pending.balance && pending.plan) {
                var index=pending.lineMap[wrap.Line],native=pending.plan.lines[index];
                if (native && native.native) {
                    var consumed=native.manual && consumedBreak(pending.model,native,wrap);
                    pending.lineMap[wrap.Line+1]=index+(consumed ? 1 : 0);
                }
            }
            return true;
        }
        var line = current.line, model = current.model;
        // Match the native end-exclusive run position, including marked runs.
        var expected = line.last ? model.endUnit : model.units[line.to];
        // Inspect only references reached by this line, rather than all notes
        // on every line. Native numbering remains responsible for their widths.
        var lo=0,hi=model.references.length;
        while (lo<hi) {var mid=(lo+hi)>>>1;if (model.references[mid].offset<line.from) lo=mid+1;else hi=mid;}
        for (var ref=lo;ref<model.references.length && model.references[ref].offset<line.to;++ref) {
            var unit=model.references[ref];
            if (unit.item.GetWidth()===unit.referenceWidth) continue;
            // Finish the native paragraph before replacing the plan. Restarting
            // for each newly numbered reference repeats all preceding lines.
            current.state.measuringReferences=true;current.state.plan=null;wrap.ComposerLine=null;
            if (wrap.End) {current.state.rewindReferences=true;return false;}
            return true;
        }
        var matched = line.last ? wrap.End === true : !line.manual && wrap.LineBreakPos.IsEqual(position(expected));
        if (line.manual) matched=consumedBreak(model,line,wrap);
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
        var effective=actual*(line.widthScale||1)-(line.left||0)-(line.right||0);
        var verified=effective;
        if (line.condense) for (var j=line.from;j<last;++j)
            if (model.units[j].space) verified+=model.prefix[j+1]-model.prefix[j]-model.units[j].item.GetWidth();
        if (Math.abs(verified-line.width) > 0.02 || effective > wrap.XEnd-wrap.XRange+0.02) {
            reason(paragraph.GetLogicDocument(),'fragment-metric-mismatch');
            current.state.plan = null; wrap.ComposerLine = null; return false;
        }
        if (line.widthScale && line.widthScale !== 1)
            paragraph.Lines[wrap.Line].Ranges[wrap.Range].ComposerWidthScale = line.widthScale;
        if (current.state.balance) current.state.lineMap[wrap.Line+1]=current.state.lineMap[wrap.Line]+1;
        documentState(paragraph.GetLogicDocument()).composed++;
        return true;
    }
    function consumedBreak(model,line,wrap) {
        var boundary=model.units[line.to-1],local=wrap.Line-boundary.run.StartLine;
        return wrap.BreakLine===true && boundary.run.protected_GetRangeEndPos(local,local===0 ? wrap.Range-boundary.run.StartRange : wrap.Range)===boundary.index+1;
    }
    function opticalEdges(paragraph,line,range) {
        var state=paragraphs.get(paragraph),selected=state && state.optical.enabled && state.plan && range===0 && state.plan.lines[line];
        return selected || {left:0,right:0};
    }
    function greedy(input) {
        var points=input.points,at=0,lines=[],streak=0;
        while (at<points.length-1) {
            var capacity=at===0?input.firstWidth:input.width,best=null;
            for (var end=at+1;end<points.length;++end) {
                var m=input.measure(points[at].offset,points[end].offset);
                if (!m) continue;
                if (m.width>capacity+.001) {
                    if (m.minimumWidth!==undefined && m.minimumWidth>capacity+.001) break;
                    continue;
                }
                if (input.hyphenLimit && points[end].hyphen && streak>=input.hyphenLimit) continue;
                best={from:points[at].offset,to:points[end].offset,width:m.naturalWidth===undefined?m.width:m.naturalWidth,hyphen:!!points[end].hyphen,last:end===points.length-1,index:end};
            }
            if (!best) return null;
            at=best.index;delete best.index;streak=best.hyphen?streak+1:0;lines.push(best);
        }
        return {lines:lines,cost:0};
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
                var naturalWidth=measurement.naturalWidth===undefined?measurement.width:measurement.naturalWidth;
                var last=end===count-1,slack=measurement.naturalWidth===undefined?Math.max(0,capacity-naturalWidth):capacity-naturalWidth;
                var ratio=input.justify?(measurement.spaceWidth>0?slack/measurement.spaceWidth:10*slack/capacity):2*slack/capacity;
                var penalty=input.edgePenalty ? input.edgePenalty(points[start].offset,points[end].offset,last) : 0;
                if (!(penalty>=0) || !Number.isFinite(penalty)) throw Error('Invalid optical edge penalty');
                // An edge-only nonnegative term changes neither the transition
                // quadratic nor the admissibility of the freshly built suffix.
                var own=1+(last?0:ratio*ratio)+penalty+(measurement.widthPenalty||0),edgeIndex=edges[start].length;
                // Packed numeric edges avoid an object for every legal pair.
                edges[start].push(end,naturalWidth,ratio,own);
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
        if (input.widthAdjustment) lines.forEach(function(line) {
            var measurement = input.measure(line.from,line.to);
            if (measurement.widthScale !== 1) line.widthScale = measurement.widthScale;
        });
        return {lines:lines,cost:cost};
    }
    window.AscWord.BalanceLines = {decode:decodeBalance,encode:encodeBalance};
    window.AscWord.OpticalMarginAlignment = {measure:opticalMeasure};
    // The pure solve/greedy/fitWidth entry points are also unit-test hooks.
    window.AscWord.ParagraphComposer = {decode:decode, prepare:prepare, restore:restore, compatible:function(doc,field){return allStyleFields.indexOf(field)>=0 && !readProfile(doc,field).unsupported;}, configuration:configuration, redistribution:redistribution, fitWidth:scaleWidthForEdge, solve:solve,greedy:greedy,solveBalance:solveBalance,opticalEdges:opticalEdges,
        sync:sync, clearMeasures:clearMeasures, checkMeasures:checkMeasures, eligible:eligible, active:active, canRecalculateSinglePage:canRecalculateSinglePage, hasPlan:hasPlan, invalidate:invalidate, beginRange:beginRange, endRange:endRange, restartPage:restartPage,
        fontEpoch:fontEpoch, numbering:function(paragraph,wrap,pr,width){
            if (wrap.Line===0 && pr.NumPr && balanceProfile(pr)) beginRange(paragraph,wrap,pr,false,width);
        },
        // Read-only diagnostics for layout/performance tests.
        stats:function(doc){ var s=documentState(doc); return {plans:s.plans,hits:s.hits,composed:s.composed,
            shapes:s.shapes,shapeChars:s.shapeChars,shapeHits:s.shapeHits,planHits:s.planHits,measurements:s.measurements,opticalMeasurements:s.opticalMeasurements,points:s.points,
            planCacheBytes:s.planCache ? s.planCache.bytes : 0,planCacheCount:s.planCache ? s.planCache.count : 0,reasons:Object.assign({},s.reasons)}; }};
})(window);

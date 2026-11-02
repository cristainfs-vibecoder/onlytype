(function(){
 const api=Asc.editor,doc=api.WordControl.m_oLogicDocument,optics=AscWord.ParagraphOptical;
 if(!optics||typeof optics.uninstall!=='function')throw Error('Compiled optical adapter missing');
 const PP=AscWord.Paragraph.prototype,AP=AscWord.Paragraph.AlignRecalcState.prototype;
 const compiledAlign=PP.private_RecalculateLineAlign,compiledElement=AP.handleBidiFlowRunElement;
 let nativeAlign=null,nativeElement=null,target=null,lastStop=null,lastPhases=[],lastStamp=null,paintLog=[],action=null,draws=0;
 const control=api.WordControl,originalPaint=control.OnPaint,originalDraw=doc.DrawPage;
 function watchedPaint(){const start=performance.now(),before=draws;try{return originalPaint.apply(this,arguments);}finally{paintLog.push({start,end:performance.now(),draws:draws-before,action:action&&{...action},history:AscCommon.History.Index});}}
 function watchedDraw(){draws++;return originalDraw.apply(this,arguments);}
 const ps=()=>doc.Content.filter(p=>p.GetText),frame=()=>new Promise(resolve=>requestAnimationFrame(stamp=>{lastStamp=stamp;resolve(stamp);}));
 async function settle(){const t=performance.now();while(doc.FullRecalc.Id!==null){if(performance.now()-t>60000)throw Error('Recalc timeout');await frame();}await frame();await frame();}
 function direct(content){return content.map(item=>[item.Pr,item.Content&&!(item instanceof AscWord.ParaRun)?direct(item.Content):null]);}
 const authoring=()=>JSON.stringify({paragraphs:doc.GetAllParagraphs({All:true}).map(p=>[p.GetText(),p.Pr,direct(p.Content)]),styles:Object.entries(doc.GetStyles().Style).map(([id,s])=>[id,s.Name,s.BasedOn,s.Next,s.ParaPr,s.TextPr]),sections:doc.SectionsInfo.Elements.map(e=>[e.SectPr.PageSize,e.SectPr.PageMargins,e.SectPr.GutterRTL])});
 const initial=authoring(),history=AscCommon.History.Index;
 function invariant(){if(authoring()!==initial||AscCommon.History.Index!==history)throw Error('Authoring/history drift');}
 async function fingerprint(){
  const values=[];let elements=0;
  function items(content){for(const t of content){if(t.GetWidthVisible){elements++;values.push(Math.round(t.GetWidthVisible()*16384),t.GetCodePoint?.()||0,t.IsTemporaryHyphenAfter?.()?1:0);}if(Array.isArray(t.Content))items(t.Content);}}
  for(const p of ps()){items(p.Content);values.push(p.Lines.length);for(const l of p.Lines){values.push(Math.round(l.Y*1e5));for(const r of l.Ranges)values.push(Math.round(r.XVisible*1e5),Math.round(r.XEnd*1e5),r.StartPos,r.EndPos);}for(const page of p.Pages)values.push(Math.round(page.X*1e5),Math.round(page.Y*1e5),page.StartLine,page.EndLine);}
  const bytes=new Uint32Array(values),hash=await crypto.subtle.digest('SHA-256',bytes);return {sha256:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join(''),elements,pages:doc.GetPagesCount()};
 }
 async function phase(i){const stamp=await frame(),delay=[0,4,8,12][i%4];if(delay)await new Promise(r=>setTimeout(r,delay));return {stamp,delay,start:performance.now()};}
 const legacyFrame=()=>new Promise(requestAnimationFrame);
 return {settle,fingerprint,lastStop:()=>lastStop,phases:()=>lastPhases,paints:()=>paintLog,authoringBytes:()=>initial.length,
 observePaint(value){paintLog=[];if(value){control.OnPaint=watchedPaint;doc.DrawPage=watchedDraw;}else{control.OnPaint=originalPaint;doc.DrawPage=originalDraw;}},
 async arm(value){
  if(value==='A'){
   if(AscWord.ParagraphOptical===optics){optics.uninstall();nativeAlign=PP.private_RecalculateLineAlign;nativeElement=AP.handleBidiFlowRunElement;}
   if(AscWord.ParagraphOptical)throw Error('Unexpected optical module');
  }else if(value==='B'){
   if(!AscWord.ParagraphOptical){if(PP.private_RecalculateLineAlign!==nativeAlign||AP.handleBidiFlowRunElement!==nativeElement)throw Error('Native hooks changed');PP.private_RecalculateLineAlign=compiledAlign;AP.handleBidiFlowRunElement=compiledElement;AscWord.ParagraphOptical=optics;}
   if(AscWord.ParagraphOptical!==optics)throw Error('Unexpected optical module');
  }else throw Error('Unknown benchmark arm');
  AscWord.ParagraphComposer.clearMeasures(doc);ps().forEach(p=>AscWord.ParagraphComposer.invalidate(p));const t=performance.now();doc.RecalculateFromStart(true);const syncMs=performance.now()-t;await settle();
  // Inspect only the first eligible largest paragraph, not snapshots of the
  // entire document merely to pick the benchmark target.
  if(value==='B'&&!target)target=ps().map(p=>({p,length:p.GetText().length})).sort((a,b)=>b.length-a.length).find(v=>optics.alignmentSnapshot(v.p))?.p;
  invariant();return {arm:value,pages:doc.GetPagesCount(),syncMs,totalMs:performance.now()-t};
 },
 summary(){const paragraphs=ps();return {pages:doc.GetPagesCount(),paragraphs:paragraphs.length,changes:AscWord.ParagraphOptical?paragraphs.filter(p=>optics.snapshot(p)?.changed).length:0,authoringUnchanged:authoring()===initial,historyUnchanged:AscCommon.History.Index===history,failures:optics.stats().failures};},
 plans(){return ps().map((p,index)=>({index,plan:AscWord.ParagraphOptical?optics.snapshot(p):null}));},
 capture(start=0,count=4){return ps().slice(start,start+count).map((p,i)=>({index:start+i,plan:AscWord.ParagraphOptical?optics.snapshot(p):null,snapshot:AscWord.ParagraphOptical?optics.alignmentSnapshot(p):AscWord.RiverExperiment?.snapshot(p)}));},
 // Preserve the previous phase-locked timing path, including no settle after
 // its two warmups. This is a separate measurement, never replaced by the
 // instrumented/phase-sampled path below.
 async legacyEdit(n=20,unique=false){if(!target)throw Error('Missing target');const out=[];
  for(let i=0;i<n;i++){target.Document_SetThisElementCurrent(false);target.MoveCursorToStartPos(false);if(doc.GetCurrentParagraph()!==target)throw Error('Wrong target');const before=target.GetText();let t=performance.now();api.asc_AddText(unique?String.fromCharCode(97+i)+' ':'x');const edit=performance.now()-t;await legacyFrame();await legacyFrame();const editPaint=performance.now()-t;if(target.GetText()===before)throw Error('Lost edit');t=performance.now();api.Undo();const undo=performance.now()-t;await legacyFrame();await legacyFrame();const undoPaint=performance.now()-t;if(target.GetText()!==before)throw Error('Undo mismatch');if(Math.max(editPaint,undoPaint)>1000)throw Error('Safety latency stop');if(performance.memory?.usedJSHeapSize>1073741824){lastStop={kind:'heap',heap:performance.memory.usedJSHeapSize,samples:out.concat([[edit,undo,editPaint,undoPaint]])};throw Error('Heap stop');}out.push([edit,undo,editPaint,undoPaint]);}
  if(n>=20)await settle();invariant();return out;
 },
 async edit(n=20,unique=false,balanced=false,padding=0){if(!target)throw Error('Missing target');if(!(padding>=0&&padding<=16))throw Error('Diagnostic padding limit');const out=[];lastStop=null;lastPhases=[];
  for(let i=0;i<n;i++){
   target.Document_SetThisElementCurrent(false);target.MoveCursorToStartPos(false);if(doc.GetCurrentParagraph()!==target)throw Error('Wrong target');const before=target.GetText();
   lastPhases.push({action:'edit',...(balanced?await phase(i):{stamp:lastStamp,delay:null,start:performance.now()})});let t=performance.now();action={kind:'edit',index:i,start:t};api.asc_AddText(unique?String.fromCharCode(97+i)+' ':'x');if(padding){const until=performance.now()+padding;while(performance.now()<until){}}const edit=performance.now()-t;const f1=await frame(),f2=await frame(),editPaint=performance.now()-t;lastPhases.at(-1).pendingAfterTwoRAF=doc.FullRecalc.Id!==null;
   if(target.GetText()===before)throw Error('Lost edit');lastPhases.push({action:'undo',...(balanced?await phase(i+2):{stamp:lastStamp,delay:null,start:performance.now()})});
   t=performance.now();action={kind:'undo',index:i,start:t};api.Undo();if(padding){const until=performance.now()+padding;while(performance.now()<until){}}const undo=performance.now()-t;const u1=await frame(),u2=await frame(),undoPaint=performance.now()-t;lastPhases.at(-1).pendingAfterTwoRAF=doc.FullRecalc.Id!==null;
   if(target.GetText()!==before)throw Error('Undo mismatch');out.push([edit,undo,editPaint,undoPaint]);
   if(Math.max(editPaint,undoPaint)>1000||performance.memory?.usedJSHeapSize>1073741824){lastStop={kind:'safety',heap:performance.memory?.usedJSHeapSize,samples:out,frames:[f1,f2,u1,u2]};throw Error('Safety stop');}
  }
  await settle();invariant();return out;
 }
 };
})()

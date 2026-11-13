import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { loadWheelZoomAssets } from '../extensions/wheel-zoom/assets.mjs';

const { patched: assets } = await loadWheelZoomAssets();
const patched = assets['DocumentHolder.js'].toString('utf8');

function harness(level=100) {
  const callbacks=[],calls=[],paints=[],timers=new Map();
  let timerId=0;
  let props;
  const word={
    m_nZoomValue:level,bInit_word_control:true,m_bIsScroll:false,
    NoneRepaintPages:false, m_bIsFullRepaint:false,
    m_oDrawingDocument:{m_lDrawingFirst:0,m_lDrawingEnd:0,m_arrPages:[{drawingPage:{cachedImage:{image:{width:5000,height:7000}},IsRecalculate:false}}]},
    m_oEditor:{HtmlElement:{width:2704,height:920}},
    OnScroll(){this.m_bIsScroll=true;},
    CanAdvanceVerticalScrollPaint:()=>true,
    CanPaintViewportZoomPreview(){return this.m_oDrawingDocument.m_arrPages.every(p=>p.drawingPage.cachedImage);},
    PaintPendingScroll(){paints.push([this.m_nZoomValue,this.NoneRepaintPages]);this.m_bIsScroll=false;},
  };
  const setZoom=n=>{word.m_nZoomValue=n;word.m_bIsScroll=true;calls.push(n);};
  const api={WordControl:word,bInit_word_control:true,zoom:setZoom,
    zoomIn:()=>setZoom(word.m_nZoomValue+10),zoomOut:()=>setZoom(word.m_nZoomValue-10),
    isLongAction:()=>false};
  const document={hidden:false};
  vm.runInNewContext(patched,{
    define(_deps,run){run();},DE:{Controllers:{}},
    Backbone:{Controller:{extend(x){props=x;}}},
    requestAnimationFrame:f=>callbacks.push(f),
    document,
    setTimeout:f=>{timers.set(++timerId,f);return timerId;},clearTimeout:id=>timers.delete(id),
    _:{defer:()=>{},isUndefined:x=>x===undefined},
  });
  const controller={api};
  function wheel(n, opts={}) {
    const event={ctrlKey:true,wheelDelta:n,wheelDeltaY:n,
      preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;},...opts};
    props.handleDocumentWheel.call(controller,event);
    return event;
  }
  const frame=()=>{for(const f of callbacks.splice(0))f();};
  const settle=()=>{for(const [id,f] of [...timers]){if(timers.delete(id))f();}if(word.m_bIsScroll)word.PaintPendingScroll();};
  return {word,api,document,wheel,frame,settle,calls,paints,timers};
}

test('large zooms use the cached page during the gesture, then draw at final resolution once',()=>{
  const h=harness(400);
  h.wheel(120);h.frame();
  h.wheel(120);h.frame();
  assert.deepEqual(h.paints,[[420,true],[441,true]]);
  assert.equal(h.word.NoneRepaintPages,false);
  h.settle();
  assert.deepEqual(h.paints,[[420,true],[441,true],[441,false]]);
  h.settle();
  assert.equal(h.paints.length,3);
});

test('small zoom previews every step and rasterizes only the final size',()=>{
  const low=harness(100);low.word.m_oDrawingDocument.m_arrPages[0].drawingPage.cachedImage.image={width:1600,height:2200};low.wheel(120);low.frame();low.settle();
  assert.deepEqual(low.paints,[[105,true],[105,false]]);
});

test('missing or uncovered images use the normal renderer',()=>{
  const missing=harness(400);
  missing.word.m_oDrawingDocument.m_arrPages[0].drawingPage.cachedImage=null;
  missing.wheel(120);missing.frame();missing.settle();
  assert.deepEqual(missing.paints,[[420,false]]);
  const uncovered=harness(400);
  uncovered.word.CanPaintViewportZoomPreview=()=>false;
  uncovered.wheel(120);uncovered.frame();uncovered.settle();
  assert.deepEqual(uncovered.paints,[[420,false]]);
});

test('a pulse below the next integer zoom keeps the preview alive',()=>{
  const h=harness(100);
  h.wheel(120);h.frame();
  const oldTimers=[...h.timers.keys()];
  h.wheel(1);h.frame();
  assert.equal(oldTimers.length,2);
  assert.ok(oldTimers.every(id=>!h.timers.has(id)));
  assert.equal(h.timers.size,2);
  assert.deepEqual(h.paints,[[105,true]]);
  h.settle();
  assert.deepEqual(h.paints,[[105,true],[105,false]]);
});

test('a temporarily frozen editor still finalizes the last applied zoom',()=>{
  const h=harness();
  h.wheel(120);h.frame();
  assert.deepEqual(h.paints,[[105,true]]);
  h.wheel(120);
  h.word.DrawingFreeze=true;h.frame();
  h.word.DrawingFreeze=false;h.settle();
  assert.deepEqual(h.calls,[105]);
  assert.deepEqual(h.paints,[[105,true],[105,false]]);
  h.wheel(120);h.frame();
  assert.deepEqual(h.calls,[105,110]);
});

test('a hidden window can finalize the last zoom even if the queued frame never runs',()=>{
  const h=harness();
  h.wheel(120);h.frame();
  h.wheel(120);
  h.document.hidden=true;
  h.settle();
  assert.deepEqual(h.calls,[105]);
  assert.deepEqual(h.paints,[[105,true],[105,false]]);
});

test('normal zoom during a preview takes ownership of the final paint',()=>{
  const h=harness(400);
  h.wheel(120);h.frame();h.api.zoom(175);h.settle();
  assert.deepEqual(h.paints,[[420,true],[175,false]]);
});

test('pulses in one frame make one proportional, native zoom and paint',()=>{
  const h=harness();
  for(let i=0;i<4;i++)assert.equal(h.wheel(30).prevented,true);
  assert.deepEqual(h.calls,[]);
  h.frame();
  assert.deepEqual(h.calls,[105]);
  assert.deepEqual(h.paints,[[105,true]]);
  h.frame();
  assert.deepEqual(h.calls,[105]);
});

test('a small pulse advances less than a full notch and fractional motion accumulates',()=>{
  const h=harness();
  h.wheel(30);h.frame();
  assert.deepEqual(h.calls,[101]);
  for(let i=0;i<45;i++){h.wheel(1);h.frame();}
  assert.ok(h.word.m_nZoomValue>=103 && h.word.m_nZoomValue<=104);
});

test('opposing pulses cancel, an ordinary wheel passes through and external zoom wins',()=>{
  const h=harness();
  h.wheel(120);h.wheel(-120);h.frame();
  assert.deepEqual(h.calls,[]);
  assert.equal(harness().wheel(120,{ctrlKey:false}).prevented,undefined);
  assert.equal(h.wheel(120,{altKey:true}).prevented,undefined);
  h.wheel(120);h.api.zoom(75);h.frame();
  assert.deepEqual(h.calls,[75]);
});

test('zoom bounds, input fallback and hidden-window cleanup',()=>{
  const h=harness(499);
  h.wheel(360);h.frame();
  assert.deepEqual(h.calls,[500]);
  h.wheel(120);h.frame();
  assert.deepEqual(h.calls,[500]);
  h.wheel(undefined,{deltaY:3,deltaMode:1});h.frame();
  assert.equal(h.calls.at(-1),476);
  h.wheel(-120);h.document.hidden=true;h.frame();
  assert.equal(h.calls.length,2);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { loadWheelZoomAssets } from '../extensions/wheel-zoom/assets.mjs';

const { patched: assets } = await loadWheelZoomAssets();
const patched = assets['DocumentHolder.js'].toString('utf8');

function harness(level=100) {
  const callbacks=[],calls=[],paints=[],timers=new Map();
  const gestures=new Map();
  let timerId=0;
  let timestamp=0;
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
    window:{webkit:{messageHandlers:{desktopReady:{}}}},
    document,
    Common:{NotificationCenter:{on() {}}},
    setTimeout:f=>{timers.set(++timerId,f);return timerId;},clearTimeout:id=>timers.delete(id),
    _:{defer:()=>{},isUndefined:x=>x===undefined,bind:(fn, owner)=>fn.bind(owner)},
  });
  const view={el:{addEventListener(name,handler){gestures.set(name,handler);}},render(){return this;}};
  const controller={...props,api,onAfterRender(){},createView(){return view;}};
  controller.onLaunch();
  const gesture = (name, timeStamp) => gestures.get(name)?.({isTrusted:true,timeStamp});
  function wheel(n, opts={}) {
    const event={isTrusted:true,ctrlKey:true,deltaMode:0,wheelDelta:n,wheelDeltaY:n,
      preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;},...opts};
    props.handleDocumentWheel.call(controller,event);
    return event;
  }
  const frame=()=>{timestamp+=16;for(const f of callbacks.splice(0))f(timestamp);};
  const settle=()=>{for(const [id,f] of [...timers]){if(timers.delete(id))f();}if(word.m_bIsScroll)word.PaintPendingScroll();};
  return {word,api,document,wheel,gesture,frame,settle,calls,paints,timers,callbacks};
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

test('a fast trackpad pinch has more zoom per pixel than a slow pinch',()=>{
  const slow=harness(), fast=harness(), shrinking=harness();
  for (const editor of [slow,fast,shrinking]) editor.gesture('gesturestart',10);
  for (let i=0;i<4;i++) {
    slow.gesture('gesturechange',20+i*10);
    slow.wheel(30,{deltaY:-10,timeStamp:20+i*10});
  }
  fast.gesture('gesturechange',20);
  fast.wheel(120,{deltaY:-40,timeStamp:20});
  shrinking.gesture('gesturechange',20);
  shrinking.wheel(-120,{deltaY:40,timeStamp:20});
  slow.frame();fast.frame();shrinking.frame();
  assert.ok(slow.word.m_nZoomValue>=105 && slow.word.m_nZoomValue<=107);
  assert.ok(fast.word.m_nZoomValue>=130);
  assert.ok(shrinking.word.m_nZoomValue<=76);
});

function releasePinch(h, deltaY, end=32) {
  h.gesture('gesturestart',0);
  h.gesture('gesturechange',16);
  h.wheel(-deltaY*3,{deltaY,timeStamp:16});
  h.frame();
  h.gesture('gestureend',end);
  return h.word.m_nZoomValue;
}

test('a quick release continues in either direction and redraws once when settled',()=>{
  for (const direction of [1,-1]) {
    const h=harness(200);
    const release=releasePinch(h,-30*direction);
    for(let i=0;i<23;i++)h.frame();
    const nearPreviousEnd=h.word.m_nZoomValue;
    for(let i=0;i<17;i++)h.frame();
    assert.ok((h.word.m_nZoomValue-nearPreviousEnd)*direction>0);
    const tailRatio=h.word.m_nZoomValue/release;
    const ratio=direction===1 ? tailRatio : 1/tailRatio;
    assert.ok(ratio>=1.37 && ratio<=1.50);
    assert.ok(h.paints.every(([,preview])=>preview));
    h.settle();
    assert.equal(h.paints.filter(([,preview])=>!preview).length,1);
  }
});

test('small and stale pinches stop on release and a new gesture can brake inertia',()=>{
  for (const [delta,end] of [[-3,32],[-30,120]]) {
    const h=harness();
    const release=releasePinch(h,delta,end);
    for(let i=0;i<15;i++)h.frame();
    assert.equal(h.word.m_nZoomValue,release);
  }
  const h=harness();
  const release=releasePinch(h,-30);
  h.gesture('gesturestart',40);
  for(let i=0;i<15;i++)h.frame();
  assert.equal(h.word.m_nZoomValue,release);
});

test('ending a trackpad pinch restores the ordinary wheel zoom gain',()=>{
  const h=harness();
  h.gesture('gesturestart',10);
  h.gesture('gestureend',30);
  h.wheel(120,{deltaY:-40,timeStamp:100});h.frame();
  assert.deepEqual(h.calls,[105]);
  assert.equal(harness().wheel(120,{ctrlKey:false,deltaY:-40,timeStamp:110}).prevented,undefined);
});

test('a pinch stops scheduling frames at either zoom limit',()=>{
  for (const [level, delta, limit] of [[480,-30,500],[55,30,50]]) {
    const h=harness(level);
    assert.equal(releasePinch(h,delta),limit);
    if (h.callbacks.length) h.frame();
    assert.equal(h.callbacks.length,0);
    h.settle();
    assert.deepEqual(h.paints,[[limit,true],[limit,false]]);
  }
});

test('an interrupted inertia preview is repainted even if the next frame never runs',()=>{
  for (const runNextFrame of [false,true]) {
    const h=harness(200);
    releasePinch(h,-30);
    h.frame();
    const last=h.word.m_nZoomValue;
    h.document.hidden=true;
    if (runNextFrame) h.frame();
    h.settle();
    assert.deepEqual(h.paints.at(-1),[last,false]);
    assert.equal(h.paints.filter(([,preview])=>!preview).length,1);
  }
});

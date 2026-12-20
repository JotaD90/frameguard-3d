import test from 'node:test';
import assert from 'node:assert/strict';
import {FrameGuard,identifyRenderer,summarizeFrames,readThreeCounters,compareReports,reportMarkdown} from '../src/index.js';
const gl=(name)=>({canvas:{width:800,height:450},VERSION:1,getExtension:()=>({UNMASKED_VENDOR_WEBGL:2,UNMASKED_RENDERER_WEBGL:3}),getParameter:k=>({1:'WebGL 2',2:'Vendor',3:name})[k]});
test('software takes precedence over hardware string',()=>assert.equal(identifyRenderer(gl('ANGLE NVIDIA SwiftShader')).classification,'software'));
test('GPU and masked context',()=>{assert.equal(identifyRenderer(gl('NVIDIA RTX 3070')).classification,'likely-hardware');assert.equal(identifyRenderer(null).classification,'unknown');assert.equal(identifyRenderer({getExtension:()=>null}).classification,'unknown');});
test('frame metrics use elapsed-time mean and slowest 1%',()=>{const r=summarizeFrames([...Array(99).fill(10),100]);assert.equal(r.meanFps,91.743);assert.equal(r.onePercentLowFps,10);assert.equal(r.p99Ms,10);assert.equal(r.stutters,1);});
test('empty and invalid samples do not invent FPS',()=>{assert.equal(summarizeFrames([0,-1,NaN]).meanFps,null);assert.throws(()=>summarizeFrames([],{stutterMs:60,freezeMs:20}));});
test('warm-up, visibility reset, sample cap and freeze',()=>{const f=new FrameGuard({warmupFrames:1,maxFrames:2}).start();[0,16,32].forEach(t=>f.frame(t));f.frame(900,{hidden:true});f.frame(1000);f.frame(1300);f.frame(1400);const r=f.stop();assert.equal(r.timing.sampleCount,2);assert.equal(r.timing.freezes,1);assert.equal(r.quality.saturated,true);assert.equal(r.quality.skippedHidden,1);});
test('visibility reset excludes unobserved background gap',()=>{const f=new FrameGuard({warmupFrames:0}).start();f.frame(0);f.frame(16);f.resetClock();f.frame(5000);f.frame(5016);assert.equal(f.stop().timing.maxMs,16);});
test('three counters preserve zero and unknown',()=>{const r=readThreeCounters({info:{render:{calls:0,triangles:12},memory:{textures:3}}});assert.equal(r.drawCalls,0);assert.equal(r.triangles,12);assert.equal(r.geometries,null);});
test('counter failures do not abort measurement',()=>{const f=new FrameGuard({warmupFrames:0,counters:()=>{throw Error('test')}}).start();f.frame(0);f.frame(10);assert.equal(f.stop().quality.counterErrors,1);});
function fixture(ms=16,engine='NVIDIA RTX 3070'){const f=new FrameGuard({gl:gl(engine),scenario:'route',settings:'high',warmupFrames:0}).start();for(let i=0;i<401;i++)f.frame(i*ms);const r=f.stop();r.environment.devicePixelRatio=1;r.endEnvironment.devicePixelRatio=1;r.environment.userAgent=r.endEnvironment.userAgent='test-UA';return r;}
test('comparison accepts equivalent controlled metadata',()=>{const a=fixture(),b=fixture(14);assert.equal(compareReports(a,b).changes.meanFpsPercent,14.286);});
test('comparison rejects mismatched software, settings, dimensions, and missing metadata',()=>{const a=fixture(),b=structuredClone(a);b.graphics.renderer='SwiftShader';b.graphics.classification='software';b.metadata.settings='low';b.environment.width=1024;b.metadata.scenario='';const c=compareReports(a,b);assert.equal(c.compatible,false);assert.equal(c.changes,null);assert.ok(c.blockers.length>=4);});
test('markdown includes warnings and real metric values',()=>{const r=fixture();assert.match(reportMarkdown(r),/Average FPS: 62.5/);assert.match(reportMarkdown(r),/not GPU execution timings/);});

test('equivalent software results are explicitly relative',()=>{
  const a=fixture(16,'SwiftShader'),b=fixture(15,'SwiftShader');
  const c=compareReports(a,b);assert.equal(c.compatible,true);assert.match(c.notes.join(' '),/relative only/);
});
test('controller blocks captures with missing old integrity evidence',()=>{
  const a=fixture(),b=structuredClone(a);delete b.quality.contextLost;
  assert.match(compareReports(a,b).blockers.join(' '),/Legacy report/);
});
test('valid-looking import with inconsistent FPS is rejected',()=>{
  const a=fixture(),b=structuredClone(a);b.timing.meanFps*=3;
  assert.throws(()=>compareReports(a,b),/inconsistent timing/);
});
test('missing timing values, counters, environment and quality are rejected',()=>{
  const a=fixture();
  for(const key of ['timing','counters','environment','endEnvironment','quality','graphics','metadata','warnings']){
    const b=structuredClone(a);delete b[key];assert.throws(()=>compareReports(a,b),/Invalid FrameGuard report/);
  }
  for(const x of [undefined, '400', -1, NaN, 0]) {
    const b=structuredClone(a); b.timing.sampleCount=x;assert.throws(()=>compareReports(a,b));
  }
});
test('resize and return is still an invalid capture',()=>{
  const ctx=gl('NVIDIA RTX 3070'),f=new FrameGuard({gl:ctx,scenario:'route',settings:'high',warmupFrames:0}).start();
  for(let i=0;i<401;i++){ctx.canvas.width=i===100?1024:800;f.frame(i*16);}
  const r=f.stop();assert.equal(r.environment.width,r.endEnvironment.width);
  assert.equal(r.quality.environmentChanged,true);assert.match(compareReports(r,r).blockers.join(' '),/Environment changed/);
});
test('context loss invalidates a run, and restart restores the clean baseline',()=>{
  let lost=false;const ctx=gl('NVIDIA RTX 3070');ctx.isContextLost=()=>lost;
  const f=new FrameGuard({gl:ctx,warmupFrames:0}).start(); f.frame(0);f.frame(16);
  lost=true;assert.equal(f.frame(32),false);const r=f.stop();
  assert.equal(r.quality.contextLost,true);assert.match(compareReports(r,r).blockers.join(' '),/context lost/);
  lost=false;f.start();f.frame(0);f.frame(16);
  assert.equal(f.stop().quality.contextLost,false);
});
test('post-stop resolution change is not part of the finished report',()=>{
  const ctx=gl('NVIDIA RTX 3070'),f=new FrameGuard({gl:ctx,warmupFrames:0}).start();
  f.frame(0);f.frame(16);assert.equal(f.stop().endEnvironment.width,800);
  ctx.canvas.width=1111;assert.equal(f.report().endEnvironment.width,800);
});
test('environment field order does not affect comparison',()=>{
  const a=fixture(),b=structuredClone(a);b.endEnvironment=Object.fromEntries(Object.entries(b.endEnvironment).reverse());
  assert.equal(compareReports(a,b).compatible,true);
});
test('software families and masked hardware are conservatively distinguished',()=>{
  for(const name of ['llvmpipe','Microsoft Basic Render Driver','ANGLE WARP','Mesa swrast','GDI Generic','lavapipe'])
    assert.equal(identifyRenderer(gl(name)).classification,'software');
  const ctx=gl('Generic WebGL Renderer');const p=ctx.getParameter;
  ctx.getParameter=k=>k===2?'Intel':p(k);assert.equal(identifyRenderer(ctx).classification,'unknown');
});
test('zero-sized and unknown render stats block comparisons',()=>{
  const a=fixture();a.environment.width=a.endEnvironment.width=0;
  assert.match(compareReports(a,a).blockers.join(' '),/width unknown/);
});
test('different durations and interruptions suppress numerical deltas',()=>{
  const a=fixture(),b=fixture(9);b.quality.clockResets=1;
  const c=compareReports(a,b);assert.equal(c.changes,null);
  assert.match(c.blockers.join(' '),/durations/);assert.match(c.blockers.join(' '),/Interrupted/);
});
test('empty own report can still be exported and produces no comparison delta',()=>{
  const r=new FrameGuard().start().stop();assert.match(reportMarkdown(r),/Average FPS: unknown/);
  assert.equal(compareReports(r,r).changes,null);
});
test('Markdown marks imported text as literal, not a link or markup',()=>{
  const r=fixture();r.metadata.build='[name](example) <tag>\nNext';
  assert.match(reportMarkdown(r),/&#91;name&#93;&#40;example&#41; &#60;tag&#62; Next/);
});
test('bounded sampling and bounded counter keys',()=>{
  assert.throws(()=>new FrameGuard({maxFrames:300001}));
  const counters=Object.fromEntries(Array.from({length:80},(_,i)=>['counter'+i,i]));
  const f=new FrameGuard({warmupFrames:0,counters:()=>counters}).start();
  f.frame(0);f.frame(16);assert.equal(Object.keys(f.stop().counters).length,64);
});

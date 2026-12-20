// FrameGuard 3D: dependency-free, browser-first benchmark helpers.
const finite = n => typeof n === 'number' && Number.isFinite(n);
const rounded = n => n == null ? null : Math.round(n * 1000) / 1000;
const average = a => a.length ? a.reduce((s,n)=>s+n,0)/a.length : null;
const quantile = (a,p) => a.length ? a[Math.ceil(a.length*p)-1] : null;
const MAX_FRAMES=300_000, MAX_COUNTERS=64;
const sameEnv=(a,b)=>['width','height','devicePixelRatio','userAgent'].every(k=>a?.[k]===b?.[k]);
const VERSION = '0.1.0';
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software rasteriz(?:er|ation)|software renderer|microsoft basic render driver|\bwarp\b|\bgdi generic\b|lavapipe|mesa offscreen|swrast|openswr/i;
const HARDWARE = /nvidia|geforce|radeon|amd|intel|apple gpu|apple m[1-9]|adreno|mali|powervr|tegra/i;
export function identifyRenderer(gl) {
  let vendor=null, renderer=null, debugAvailable=false, api='unknown';
  if(gl) {
    try { api=String(gl.getParameter(gl.VERSION) || 'unknown'); } catch {}
    try {
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      if(ext) {
        vendor=String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)||'')||null;
        renderer=String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)||'')||null;
        debugAvailable=true;
      }
    } catch {}
  }
  const evidence=[vendor,renderer].filter(Boolean).join(' ');
  return {vendor,renderer,api,debugAvailable,classification: SOFTWARE.test(evidence)?'software':HARDWARE.test(renderer??'')?'likely-hardware':'unknown'};
}
export function summarizeFrames(samples, {stutterMs=50, freezeMs=250}={}) {
  if(!finite(stutterMs)||!finite(freezeMs)||stutterMs<=0||freezeMs<stutterMs) throw new RangeError('Invalid frame thresholds');
  const a=Array.from(samples).filter(n=>finite(n)&&n>=.001&&n<=Number.MAX_SAFE_INTEGER/MAX_FRAMES).sort((a,b)=>a-b);
  const count=a.length, mean=average(a), slowest=a.slice(-Math.ceil(count*.01));
  const slowMean=average(slowest);
  return {sampleCount:count,elapsedMs:rounded(a.reduce((s,n)=>s+n,0)),meanFrameMs:rounded(mean),meanFps:rounded(mean?1000/mean:null),onePercentLowFps:rounded(slowMean?1000/slowMean:null),p50Ms:rounded(quantile(a,.50)),p95Ms:rounded(quantile(a,.95)),p99Ms:rounded(quantile(a,.99)),maxMs:rounded(count?a[count-1]:null),stutters:a.filter(n=>n>=stutterMs).length,freezes:a.filter(n=>n>=freezeMs).length,stutterMs,freezeMs};
}
// These are renderer.info counters, NOT VRAM estimates or unique scene geometry.
export function readThreeCounters(renderer) {
  const i=renderer?.info;
  if(!i) return null;
  const fields={drawCalls:i.render?.calls,triangles:i.render?.triangles,points:i.render?.points,lines:i.render?.lines,geometries:i.memory?.geometries,textures:i.memory?.textures,programs:Array.isArray(i.programs)?i.programs.length:null};
  return Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,finite(v)&&v>=0?v:null]));
}
export class FrameGuard {
  constructor({gl=null,renderer=null,counters=null,scenario='',build='',settings='',warmupFrames=60,maxFrames=30000,stutterMs=50,freezeMs=250}={}) {
    if(!Number.isInteger(maxFrames)||maxFrames<1||maxFrames>MAX_FRAMES||!Number.isInteger(warmupFrames)||warmupFrames<0) throw new RangeError('Invalid sample limits');
    summarizeFrames([],{stutterMs,freezeMs});
    this.gl=gl; this.renderer=renderer; this.counterReader=counters||(renderer?()=>readThreeCounters(renderer):null);
    this.meta={scenario,build,settings}; this.warmupFrames=warmupFrames; this.maxFrames=maxFrames; this.thresholds={stutterMs,freezeMs};
    this.running=false; this.start(); this.running=false;
  }
  start(){
    this.samples=[]; this.counterStats=new Map(); this.environmentChanged=false; this.contextLost=false; this.finalEnvironment=null; this.previous=null; this.warmupRemaining=this.warmupFrames; this.skippedHidden=0; this.clockResets=0; this.invalidTimestamps=0; this.counterErrors=0; this.saturated=false; this.running=true;
    this.startedAt=new Date().toISOString();
    let gl=this.gl; try {gl ||= this.renderer?.getContext?.();} catch {}
    this.activeGl=gl; this.graphics=identifyRenderer(gl); this.environment=this.snapshotEnvironment(); return this;
  }
  snapshotEnvironment(){
    const canvas=this.renderer?.domElement||this.activeGl?.canvas;
    return {userAgent:globalThis.navigator?.userAgent??null,devicePixelRatio:globalThis.devicePixelRatio??null,width:canvas?.width??null,height:canvas?.height??null};
  }
  observeEnvironment(){
    const canvas=this.renderer?.domElement||this.activeGl?.canvas;
    if((canvas?.width??null)!==this.environment.width||(canvas?.height??null)!==this.environment.height||
       (globalThis.devicePixelRatio??null)!==this.environment.devicePixelRatio)this.environmentChanged=true;
    if(this.activeGl?.isContextLost?.())this.markContextLost();
  }
  markContextLost(){if(this.running){this.contextLost=true;this.previous=null;}}
  // Call once after the final render of each frame, passing the rAF timestamp.
  frame(timestamp=globalThis.performance.now(),{hidden=globalThis.document?.hidden??false}={}){
    if(!this.running)return false;
    this.observeEnvironment();
    if(this.saturated||this.contextLost)return false;
    if(hidden){this.previous=null;this.skippedHidden++;return false;}
    if(!finite(timestamp)){this.previous=null;this.invalidTimestamps++;return false;}
    const prev=this.previous; this.previous=timestamp;
    if(prev===null)return false;
    const delta=timestamp-prev;
    if(!finite(delta)||delta<.001||delta>Number.MAX_SAFE_INTEGER/MAX_FRAMES){this.previous=null;this.invalidTimestamps++;return false;}
    if(this.warmupRemaining>0){this.warmupRemaining--;return false;}
    this.samples.push(delta);
    if(this.counterReader){
      try { for(const [k,v] of Object.entries(this.counterReader()||{})){
        if(!finite(v)||v<0||v>Number.MAX_SAFE_INTEGER/MAX_FRAMES||!k||k.length>80)continue;
        let s=this.counterStats.get(k);
        if(!s){if(this.counterStats.size>=MAX_COUNTERS)continue;s={count:0,sum:0,peak:0};this.counterStats.set(k,s);}
        s.count++;s.sum+=v;s.peak=Math.max(s.peak,v);
      }} catch { this.counterErrors++; }
    }
    if(this.samples.length>=this.maxFrames)this.saturated=true;
    return true;
  }
  // Call on visibilitychange to exclude hidden gaps even if no hidden rAF occurs.
  resetClock(){if(this.running){this.previous=null;this.clockResets++;}}
  stop(){if(this.running){this.observeEnvironment();this.finalEnvironment=this.snapshotEnvironment();this.running=false;}return this.report();}
  report(){
    const current=this.finalEnvironment??this.snapshotEnvironment(), timing=summarizeFrames(this.samples,this.thresholds);
    const warnings=[];
    if(this.graphics.classification==='software')warnings.push('Software rendering detected. Do not extrapolate absolute FPS to a hardware GPU.');
    if(this.graphics.classification==='unknown')warnings.push('GPU classification unknown; renderer identity may be hidden.');
    if(timing.sampleCount<300)warnings.push('Short run: fewer than 300 measured frame intervals.');
    if(this.skippedHidden||this.clockResets)warnings.push('Hidden frames were excluded.');
    if(this.invalidTimestamps)warnings.push('Invalid or non-increasing frame timestamps were excluded.');
    if(this.counterErrors)warnings.push('Some counter reads failed.');
    if(this.saturated)warnings.push('Sample cap reached; subsequent frames were not recorded.');
    const environmentChanged=this.environmentChanged||!sameEnv(current,this.environment);
    if(environmentChanged)warnings.push('Canvas or environment changed during capture; comparison is unreliable.');
    if(this.contextLost)warnings.push('WebGL context was lost; this capture is invalid.');
    return {schemaVersion:1,toolVersion:VERSION,startedAt:this.startedAt,metadata:{...this.meta},graphics:{...this.graphics},environment:{...this.environment},endEnvironment:{...current},warmupFrames:this.warmupFrames,timing,counters:Object.fromEntries([...this.counterStats].map(([k,s])=>[k,{mean:rounded(s.sum/s.count),peak:s.peak,samples:s.count}])),quality:{skippedHidden:this.skippedHidden,clockResets:this.clockResets,invalidTimestamps:this.invalidTimestamps,counterErrors:this.counterErrors,saturated:this.saturated,environmentChanged,contextLost:this.contextLost},warnings};
  }
}

const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const size=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const numberOrNull=n=>n===null||(finite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER);
const stringOrNull=s=>s===null||(typeof s==='string'&&s.length<=4096);
// Structure and basic consistency only; reports cannot attest workload or authorship.
export function validateReport(r){
  const valid=(ok,name)=>{if(!ok)throw new TypeError('Invalid FrameGuard report: '+name);};
  valid(record(r)&&r.schemaVersion===1&&typeof r.toolVersion==='string'&&r.toolVersion.length<=64,'schema/version');
  valid(typeof r.startedAt==='string'&&r.startedAt.length<=64&&finite(Date.parse(r.startedAt)),'startedAt');
  valid(record(r.metadata)&&['scenario','build','settings'].every(k=>stringOrNull(r.metadata[k])),'metadata');
  const g=r.graphics;
  valid(record(g)&&['vendor','renderer','api'].every(k=>stringOrNull(g[k]))&&
    ['software','likely-hardware','unknown'].includes(g.classification)&&typeof g.debugAvailable==='boolean','graphics');
  valid((g.classification==='software')===SOFTWARE.test([g.vendor,g.renderer].filter(Boolean).join(' ')) &&
    (g.classification!=='likely-hardware'||HARDWARE.test(g.renderer??'')),'renderer classification');
  for(const e of [r.environment,r.endEnvironment])
    valid(record(e)&&['width','height'].every(k=>e[k]===null||size(e[k],1_000_000))&&
      numberOrNull(e.devicePixelRatio)&&stringOrNull(e.userAgent),'environment');
  const t=r.timing,n=t?.sampleCount,keys=['meanFrameMs','meanFps','onePercentLowFps','p50Ms','p95Ms','p99Ms','maxMs'];
  valid(record(t)&&size(n,MAX_FRAMES)&&size(r.warmupFrames,Number.MAX_SAFE_INTEGER)&&
    finite(t.elapsedMs)&&t.elapsedMs>=0&&t.elapsedMs<=Number.MAX_SAFE_INTEGER&&keys.every(k=>numberOrNull(t[k]))&&
    finite(t.stutterMs)&&t.stutterMs>0&&finite(t.freezeMs)&&t.freezeMs>=t.stutterMs&&
    size(t.stutters,n)&&size(t.freezes,t.stutters),'timing');
  if(n){
    valid(keys.every(k=>t[k]!==null)&&t.elapsedMs>0&&t.meanFrameMs>0&&
      t.onePercentLowFps<=t.meanFps&&t.p50Ms<=t.p95Ms&&t.p95Ms<=t.p99Ms&&t.p99Ms<=t.maxMs&&
      t.meanFrameMs<=t.maxMs&&Math.abs(t.meanFrameMs-t.elapsedMs/n)<=.001&&
      Math.abs(t.meanFps-1000*n/t.elapsedMs)<=.001+1000*n*.001/t.elapsedMs**2,'inconsistent timing');
  } else valid(t.elapsedMs===0&&keys.every(k=>t[k]===null),'empty timing');
  const q=r.quality;
  valid(record(q)&&['skippedHidden','clockResets','invalidTimestamps','counterErrors'].every(k=>size(q[k],Number.MAX_SAFE_INTEGER))&&
    typeof q.saturated==='boolean'&&['environmentChanged','contextLost'].every(k=>q[k]===undefined||typeof q[k]==='boolean'),'quality');
  valid(record(r.counters)&&Object.keys(r.counters).length<=MAX_COUNTERS&&Object.entries(r.counters).every(([k,c])=>
    k.length>0&&k.length<=80&&record(c)&&finite(c.mean)&&c.mean>=0&&finite(c.peak)&&c.peak>=0&&
    c.mean<=c.peak+.00051&&size(c.samples,n)&&c.samples>0),'counters');
  valid(Array.isArray(r.warnings)&&r.warnings.length<=64&&r.warnings.every(x=>typeof x==='string'&&x.length<=4096),'warnings');
  return r;
}
export function compareReports(before,after){
  validateReport(before); validateReport(after);
  const blockers=[],notes=[];
  const same=(label,a,b)=>{if(a==null||b==null||a===0||b===0||(typeof a==='string'&&(!a.trim()||a==='unknown'))||(typeof b==='string'&&(!b.trim()||b==='unknown')))blockers.push(`${label} unknown`);else if(a!==b)blockers.push(`${label} differs`);};
  same('Scenario',before.metadata?.scenario,after.metadata?.scenario);
  same('Settings',before.metadata?.settings,after.metadata?.settings);
  for(const key of ['vendor','renderer','api','classification'])same(`Graphics ${key}`,before.graphics?.[key],after.graphics?.[key]);
  if(before.graphics?.classification==='unknown'||after.graphics?.classification==='unknown')blockers.push('Unverified renderer classification');
  for(const key of ['width','height','devicePixelRatio','userAgent'])same(key,before.environment?.[key],after.environment?.[key]);
  for(const key of ['stutterMs','freezeMs'])same(key,before.timing[key],after.timing[key]);
  if(before.warmupFrames!==after.warmupFrames)blockers.push('Warm-up frames differ');
  for(const r of [before,after]){
    if(r.quality.environmentChanged||!sameEnv(r.environment,r.endEnvironment))blockers.push('Environment changed within a run');
    if(r.quality.contextLost)blockers.push('Graphics context lost');
    if(r.quality.environmentChanged===undefined||r.quality.contextLost===undefined)blockers.push('Legacy report lacks capture-integrity evidence; record again');
    if(r.timing.sampleCount<300||!finite(r.timing.meanFps)||r.timing.meanFps<=0)blockers.push('Insufficient samples');
    if(r.quality?.invalidTimestamps||r.quality?.skippedHidden||r.quality?.clockResets||r.quality?.saturated)blockers.push('Interrupted or capped capture');
  }
  const durationRatio=Math.min(before.timing.elapsedMs,after.timing.elapsedMs)/Math.max(before.timing.elapsedMs,after.timing.elapsedMs);
  if(!finite(durationRatio)||durationRatio<.8)blockers.push('Capture durations differ by more than 20% of the longer run');
  if(before.quality.counterErrors||after.quality.counterErrors)notes.push('Some counter reads failed; do not compare renderer counters.');
  if(before.graphics?.classification==='software'||after.graphics?.classification==='software')notes.push('Software-to-software comparisons are relative only, not hardware performance predictions.');
  notes.push('Matching metadata does not prove identical drivers, clocks, refresh rate, thermal state, workload or background load. Repeat controlled runs.');
  const pct=(a,b)=>finite(a)&&a>0&&finite(b)?rounded((b-a)/a*100):null;
  const compatible=blockers.length===0;
  return {compatible,blockers:[...new Set(blockers)],notes,changes:compatible?{meanFpsPercent:pct(before.timing.meanFps,after.timing.meanFps),onePercentLowFpsPercent:pct(before.timing.onePercentLowFps,after.timing.onePercentLowFps),p95FrameMsPercent:pct(before.timing.p95Ms,after.timing.p95Ms)}:null};
}
const safe=v=>String(v??'unknown').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/[&<>\[\]()\x60!|\\]/g,c=>'&#'+c.charCodeAt(0)+';');
export function reportMarkdown(r){
  validateReport(r);
  const t=r.timing;
  return ['# FrameGuard 3D benchmark',`- Schema: ${safe(r.schemaVersion)}`,`- Scenario: ${safe(r.metadata?.scenario)}`,`- Build: ${safe(r.metadata?.build)}`,`- Settings: ${safe(r.metadata?.settings)}`,`- Renderer: ${safe(r.graphics?.renderer)} (${safe(r.graphics?.classification)})`,`- API: ${safe(r.graphics?.api)}`,`- Canvas: ${safe(r.environment?.width)} × ${safe(r.environment?.height)}; DPR ${safe(r.environment?.devicePixelRatio)}`,`- Browser: ${safe(r.environment?.userAgent)}`,`- Measured intervals: ${t.sampleCount}; duration: ${t.elapsedMs} ms; warm-up: ${r.warmupFrames}`,`- Average FPS: ${safe(t.meanFps)}`,`- 1% low FPS: ${safe(t.onePercentLowFps)}`,`- P50 / P95 / P99: ${safe(t.p50Ms)} / ${safe(t.p95Ms)} / ${safe(t.p99Ms)} ms`,`- Maximum: ${safe(t.maxMs)} ms`,`- Stutters ≥ ${t.stutterMs} ms: ${t.stutters}; freezes ≥ ${t.freezeMs} ms: ${t.freezes}`,'','## Renderer counters','| Counter | Mean | Peak | Samples |','|---|---:|---:|---:|',...Object.entries(r.counters||{}).map(([k,v])=>`| ${safe(k)} | ${v.mean} | ${v.peak} | ${v.samples} |`),'','## Warnings',...(r.warnings?.length?r.warnings.map(x=>`- ${safe(x)}`):['- None detected by the tool.']),'','Frame intervals are not GPU execution timings. Do not infer bottlenecks from these metrics alone.',''].join('\n');
}

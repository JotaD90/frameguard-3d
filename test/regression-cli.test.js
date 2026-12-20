import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FrameGuard } from '../src/index.js';

const cli = fileURLToPath(new URL('../scripts/check-regression.mjs', import.meta.url));

function synthetic(ms=16, renderer='ANGLE (NVIDIA RTX test fixture)', metadata={}) {
  const ext = {UNMASKED_VENDOR_WEBGL:1, UNMASKED_RENDERER_WEBGL:2};
  const gl = {canvas:{width:1280,height:720},VERSION:3,
    getExtension:()=>ext,getParameter:key=>[null,'Fixture vendor',renderer,'WebGL 2.0'][key]};
  const cap = new FrameGuard({gl,warmupFrames:0,scenario:'loop',settings:'fixed',...metadata}).start();
  for(let i=0;i<=400;i++) cap.frame(i*ms);
  const r = cap.stop();
  r.environment.userAgent=r.endEnvironment.userAgent='fixture';
  r.environment.devicePixelRatio=r.endEnvironment.devicePixelRatio=1;
  return r;
}
function run(t,a,b,...args) {
  const dir=mkdtempSync(join(tmpdir(),'fg-gate-'));
  const base=join(dir,'before.json'), next=join(dir,'after.json');
  t.after(()=>{ unlinkSync(base); unlinkSync(next); rmdirSync(dir); });
  writeFileSync(base,typeof a==='string'?a:JSON.stringify(a));
  writeFileSync(next,typeof b==='string'?b:JSON.stringify(b));
  const result=spawnSync(process.execPath,[cli,base,next,...args],{encoding:'utf8'});
  assert.equal(result.stderr,'');
  assert.equal(result.error,undefined);
  return [result.status,JSON.parse(result.stdout)];
}

test('CLI passes comparable reports and accepts a build-label change', t=>{
  const [code,r]=run(t,synthetic(),synthetic(16,undefined,{build:'candidate'}));
  assert.equal(code,0); assert.equal(r.status,'passed'); assert.equal(r.evidence,'likely-hardware');
  assert.deepEqual(r.changes,{meanFpsPercent:0,onePercentLowFpsPercent:0,p95FrameMsPercent:0});
});
test('CLI flags actual degradation with metric directions and reports limits', t=>{
  const [code,r]=run(t,synthetic(),synthetic(18));
  assert.equal(code,1);
  assert.deepEqual(r.regressions.map(x=>x.metric),['meanFpsDropPercent','onePercentLowDropPercent','p95FrameMsRisePercent']);
});
test('CLI passes improvements and accepts explicit boundaries', t=>{
  let [code]=run(t,synthetic(),synthetic(15),'--max-fps-drop','0','--max-low-drop','0','--max-p95-rise','0');
  assert.equal(code,0);
  [code]=run(t,synthetic(20),synthetic(22),'--max-fps-drop','20','--max-low-drop','20','--max-p95-rise','10');
  assert.equal(code,0);
});
test('CLI never emits deltas for differing workloads or software versus hardware',t=>{
  for(const other of [synthetic(16,undefined,{settings:'different'}),synthetic(16,'SwiftShader')]){
    const [code,r]=run(t,synthetic(),other,'--allow-software');
    assert.equal(code,2); assert.equal(r.changes,null);
  }
});
test('CLI requires explicit opt-in even for matching software reports',t=>{
  const sw=synthetic(16,'SwiftShader');
  const [blocked,r]=run(t,sw,sw);
  assert.equal(blocked,2); assert.equal(r.changes,null);
  const [passed,allowed]=run(t,sw,sw,'--allow-software');
  assert.equal(passed,0); assert.equal(allowed.evidence,'software-relative');
});
test('CLI reports interrupted captures as blocked, not regressions',t=>{
  const interrupted=synthetic(); interrupted.quality.clockResets=1;
  const [code,r]=run(t,synthetic(),interrupted);
  assert.equal(code,2); assert.equal(r.changes,null);
});
test('CLI reports malformed, malformed-structure, oversized inputs and invalid budgets',t=>{
  for(const [input,args] of [['{',[]],[{},[]],[' '.repeat(1024*1024+1),[]],[synthetic(),['--max-fps-drop','101']]]){
    const [code,r]=run(t,synthetic(),input,...args);
    assert.equal(code,3); assert.equal(r.status,'invalid'); assert.equal(r.changes,null);
  }
});

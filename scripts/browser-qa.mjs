
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {createDemoServer} from '../demo/server.js';
const require=createRequire(import.meta.url);
const {chromium,devices}=require(process.env.FG_PLAYWRIGHT||'playwright');
const output=resolve(process.env.FG_OUTPUT||'.qa/evidence');
await mkdir(output,{recursive:true});
const server=createDemoServer();
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const evidence={checks:[],captures:{},externalRequests:[]};
const contexts=[], browsers=[];
const launch=async args=>{
 const b=await chromium.launch({executablePath:process.env.FG_CHROME||undefined,headless:true,args});
 browsers.push(b);return b;
};
const create=async (browser,opt={})=>{
 const c=await browser.newContext({...opt,acceptDownloads:true});contexts.push(c);
 const errors=[];
 await c.route('**/*',async r=>{
  const u=new URL(r.request().url());if(u.origin!==origin){evidence.externalRequests.push(u.origin);return r.abort();}
  if(u.pathname==='/qa/three.html')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><title>Three integration QA</title>'});
  if(u.pathname==='/qa/adapter.js')return r.fulfill({contentType:'text/javascript',body:await readFile(new URL('../examples/three-integration.js',import.meta.url),'utf8')});
  if(u.pathname.startsWith('/qa/three/')){
    const name=u.pathname.split('/').pop();
    if(!/^three(?:\.module|\.core)?\.js$/.test(name))return r.abort();
    return r.fulfill({contentType:'text/javascript',body:await readFile(join(process.env.FG_THREE,name),'utf8')});
  }
  if(u.pathname.startsWith('/frameguard-3d/')){
    const relative=u.pathname.slice('/frameguard-3d'.length);
    if(relative==='/')return r.fulfill({contentType:'text/html',body:await readFile(new URL('../index.html',import.meta.url),'utf8')});
    const response=await r.fetch({url:origin+relative});
    return r.fulfill({response});
  }
  return r.continue();
 });
 const p=await c.newPage();
 p.on('pageerror',e=>errors.push(e.message));p.on('response',x=>{if(x.status()>=400)errors.push(x.status()+' '+x.url());});
 return {p,errors};
};
const get=async (p,name)=>{
 const download=p.waitForEvent('download');await p.locator('#'+name).click();const d=await download;
 return readFile(await d.path(),'utf8');
};
const capture=async (p,name)=>{
 await p.locator('#start').click();
 await p.waitForFunction(()=>document.querySelector('#status').textContent==='Capture complete',{},{timeout:35000});
 const report=JSON.parse(await get(p,'json'));assert.ok(report.timing.sampleCount>0);
 evidence.captures[name]={graphics:report.graphics,timing:report.timing,quality:report.quality};
 return report;
};
try{
 const sw=await launch(['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);
 evidence.browser=sw.version();
 const {p,errors}=await create(sw,{viewport:{width:1280,height:900}});
 await p.goto(origin+'/demo/');
 const a=await capture(p,'baselineSoftware');
 assert.equal(a.graphics.classification,'software');assert.match(a.graphics.renderer,/SwiftShader/i);
 const md=await get(p,'md');assert.match(md,/Software rendering detected/);assert.match(md,/FrameGuard 3D benchmark/);
 await p.locator('#base').click();
 await p.locator('#load').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"schemaVersion":1}')});
 await p.waitForFunction(()=>document.querySelector('#comparison').textContent.includes('Invalid report'));
 await p.locator('#load').setInputFiles({name:'baseline.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(a))});
 await p.waitForFunction(()=>document.querySelector('#comparison').textContent.includes('Baseline loaded'));
 await p.locator('#build').fill('second');
 const b=await capture(p,'secondSoftware');
 await p.locator('#compare').click();
 assert.match(await p.locator('#comparison').innerText(),/^COMPARABLE/);
 assert.ok(b.timing.sampleCount>=300);
 await p.screenshot({path:join(output,'desktop.png'),fullPage:true});
 await p.locator('#work').selectOption('500');
 await p.locator('#stall').check();
 const x=await capture(p,'differentWorkloadAndStall');
 assert.ok(x.timing.stutters>0);await p.locator('#compare').click();
 assert.match(await p.locator('#comparison').innerText(),/^NOT COMPARABLE/);
 assert.match(await p.locator('#comparison').innerText(),/Settings differs/);
 evidence.checks.push('Real SwiftShader, capture, JSON and Markdown, import/reject invalid file, matched and mismatched workloads, injected stalls');
 const loss=await p.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl');return !!gl.getExtension('WEBGL_lose_context');});
 if(loss){
   await p.locator('#start').click();
   await p.evaluate(()=>document.querySelector('canvas').getContext('webgl').getExtension('WEBGL_lose_context').loseContext());
   await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('Context lost'));
   const r=JSON.parse(await get(p,'json'));assert.equal(r.quality.contextLost,true);
   evidence.checks.push('Real WebGL context-loss event stopped and invalidated capture');
 }
 assert.deepEqual(errors,[]);
 const {p:mobile,errors:mErrors}=await create(sw,devices['iPhone 13']);
 await mobile.goto(origin+'/frameguard-3d/');
 await mobile.getByRole('link',{name:'Open the benchmark demo'}).tap();
 assert.equal(await mobile.locator('#start').isEnabled(),true);
 assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await mobile.locator('#start').tap();
 await mobile.waitForFunction(()=>document.querySelector('#status').textContent==='Recording…');
 await mobile.locator('#stop').tap();
 assert.equal(await mobile.locator('#json').isEnabled(),true);
 await mobile.screenshot({path:join(output,'mobile.png'),fullPage:true});
 assert.deepEqual(mErrors,[]);
 evidence.checks.push('390px touch layout, capture/stop and project-subpath static URLs');
 if(process.env.FG_THREE){
  const {p:t,errors:tErrors}=await create(sw);
  await t.goto(origin+'/qa/three.html');
  const counters=await t.evaluate(async()=>{
    const three=await import('/qa/three/three.module.js');
    const {attachFrameGuard}=await import('/qa/adapter.js');
    const renderer=new three.WebGLRenderer();renderer.setSize(256,144);renderer.info.autoReset=false;
    const scene=new three.Scene(),camera=new three.PerspectiveCamera(60,256/144,.1,10);
    camera.position.z=3;
    const geometry=new three.BoxGeometry(),material=new three.MeshBasicMaterial({color:0x42cfa4});
    scene.add(new three.Mesh(geometry,material));
    const capture=attachFrameGuard(renderer);
    for(let i=0;i<91;i++){
      renderer.info.reset();renderer.render(scene,camera);renderer.render(scene,camera);capture.frame(i*16);
    }
    const report=capture.finish().report;
    material.dispose();geometry.dispose();renderer.dispose();
    return {revision:three.REVISION,timing:report.timing,counters:report.counters,graphics:report.graphics};
  });
  assert.equal(counters.counters.drawCalls.mean,2);
  assert.equal(counters.counters.triangles.mean,24);
  assert.equal(counters.timing.sampleCount,30);
  assert.deepEqual(tErrors,[]);
  evidence.three=counters;
  evidence.checks.push('Actual Three.js WebGLRenderer and adapter, two passes per interval');
 }
 const none=await launch(['--disable-webgl']);
 const {p:n,errors:nErrors}=await create(none);await n.goto(origin+'/demo/');
 assert.equal(await n.locator('#start').isDisabled(),true);
 assert.match(await n.locator('#warnings').innerText(),/WebGL unavailable/);
 assert.deepEqual(nErrors,[]);evidence.checks.push('WebGL unavailable fallback');
 try{
  const gpu=await launch(['--enable-gpu','--use-angle=d3d11']);
  const {p:h,errors:hErrors}=await create(gpu,{viewport:{width:1280,height:900}});await h.goto(origin+'/demo/');
  evidence.hardwareProbe=await h.evaluate(async()=>{
   const {identifyRenderer}=await import('/src/index.js');
   return identifyRenderer(document.querySelector('canvas').getContext('webgl'));
  });
  if(evidence.hardwareProbe.classification==='likely-hardware'){
   const hw=await capture(h,'differentRenderer');
   assert.equal(hw.graphics.classification,'likely-hardware');
   await h.locator('#load').setInputFiles({name:'software.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(a))});
   await h.waitForFunction(()=>document.querySelector('#comparison').textContent.includes('Baseline loaded'));
   await h.locator('#compare').click();
   assert.match(await h.locator('#comparison').innerText(),/^NOT COMPARABLE/);
   assert.match(await h.locator('#comparison').innerText(),/Graphics classification differs/);
   assert.deepEqual(hErrors,[]);
   evidence.checks.push('Actual AMD D3D11 report versus SwiftShader: comparison blocked');
  }
 }catch(e){if(evidence.hardwareProbe?.classification==='likely-hardware')throw e;evidence.hardwareProbe={error:e.message.split('\n')[0]};}
 assert.deepEqual(evidence.externalRequests,[]);
 evidence.passed=true;
}catch(e){evidence.error=e.stack;process.exitCode=1;}
finally{
 await Promise.all(contexts.map(c=>c.close().catch(()=>{})));
 await Promise.all(browsers.map(b=>b.close().catch(()=>{})));
 await new Promise(r=>server.close(r));
 await writeFile(join(output,'browser-report.json'),JSON.stringify(evidence,null,2));
 console.log(JSON.stringify(evidence,null,2));
}

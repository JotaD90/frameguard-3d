import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoServer} from '../demo/server.js';

test('loopback demo serves its allowlisted assets and nothing else',async t=>{
  const server=createDemoServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const root=await fetch(base,{redirect:'manual'});
  assert.equal(root.status,200);assert.match(await root.text(),/Open the benchmark demo/);
  const redirect=await fetch(base+'/demo',{redirect:'manual'});
  assert.equal(redirect.status,302);assert.equal(redirect.headers.get('location'),'/demo/');
  for(const path of ['/demo/','/demo/app.js','/demo/espresso.js','/demo/style.css','/src/index.js']){
    const r=await fetch(base+path); assert.equal(r.status,200,path);
    assert.equal(r.headers.get('x-content-type-options'),'nosniff');const body=await r.text();
    if(path==='/demo/') assert.match(body,/<button id="start" disabled>/);
  }
  assert.equal(await (await fetch(base+'/demo/',{method:'HEAD'})).text(),'');
  assert.equal((await fetch(base+'/demo/',{method:'POST'})).status,405);
  assert.equal((await fetch(base+'/package.json')).status,404);
});
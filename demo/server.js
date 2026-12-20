import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';

const files=new Map([
  ['/', ['index.html','text/html']],
  ['/index.html', ['index.html','text/html']],
  ['/README.md', ['README.md','text/plain']],
  ['/README.es.md', ['README.es.md','text/plain']],
  ['/docs/USAGE.md', ['docs/USAGE.md','text/plain']],
  ['/docs/media/benchmark-lab.webp', ['docs/media/benchmark-lab.webp','image/webp']],
  ['/demo/', ['demo/index.html','text/html']],
  ['/demo/index.html', ['demo/index.html','text/html']],
  ['/demo/espresso.js', ['demo/espresso.js','text/javascript']],
  ['/demo/app.js', ['demo/app.js','text/javascript']],
  ['/demo/style.css', ['demo/style.css','text/css']],
  ['/src/index.js', ['src/index.js','text/javascript']]
]);

export function createDemoServer(){
  return createServer(async(req,res)=>{
    const send=(status,body='',headers={})=>{
      res.writeHead(status,{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});
      res.end(req.method==='HEAD'?undefined:body);
    };
    if(!['GET','HEAD'].includes(req.method))return send(405,'Method not allowed',{Allow:'GET, HEAD'});
    // Only the files needed by the demo are served, never arbitrary project paths.
    const path=(req.url??'').split('?')[0];
    if(path==='/demo')return send(302,'',{Location:'/demo/'});
    const entry=files.get(path);
    if(!entry)return send(404,'Not found');
    try{
      const body=await readFile(new URL('../'+entry[0],import.meta.url));
      send(200,body,{'Content-Type':entry[1].startsWith('text/')?entry[1]+'; charset=utf-8':entry[1]});
    }catch{send(404,'Not found');}
  });
}
if(process.argv[1]&&new URL(import.meta.url).pathname.endsWith('/demo/server.js')){
  const {pathToFileURL}=await import('node:url');
  if(pathToFileURL(process.argv[1]).href===import.meta.url)
    createDemoServer().listen(4173,'127.0.0.1',()=>console.log('FrameGuard demo: http://127.0.0.1:4173/demo/'));
}

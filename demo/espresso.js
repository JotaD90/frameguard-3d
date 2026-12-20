// Original demo fixture: no third-party meshes, textures, fonts or runtime libraries.
export function makeEspressoScene(gl,canvas){
  const vs=`
  attribute vec3 pos,normal,albedo;
  uniform vec3 shift;
  uniform vec2 angle;
  uniform float scale,aspect;
  varying vec3 n,col;
  void main(){
    float c=angle.x,s=angle.y;
    vec3 p=pos*scale+shift;
    p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
    p=vec3(p.x,.92*p.y-.39*p.z,.39*p.y+.92*p.z);
    vec3 r=vec3(c*normal.x+s*normal.z,normal.y,-s*normal.x+c*normal.z);
    n=vec3(r.x,.92*r.y-.39*r.z,.39*r.y+.92*r.z);
    col=albedo;
    gl_Position=vec4(p.x/(2.25*aspect),(p.y+.04)/2.25,-p.z/9.,1.);
  }`;
  const fs=`
  precision mediump float;
  varying vec3 n,col;
  void main(){
    vec3 nn=normalize(n), l=normalize(vec3(-.6,.8,.55));
    float diff=max(dot(nn,l),0.);
    float edge=max(dot(nn,normalize(vec3(.8,.3,-.4))),0.);
    float spec=pow(max(dot(nn,normalize(l+vec3(0.,0.,1.))),0.),30.);
    float top=.09*max(0.,nn.y);
    gl_FragColor=vec4(min(vec3(1.),col*(.54+.51*diff+.12*edge+top)+spec*.16),1.);
  }`;
  const shader=(type,source)=>{
    const sh=gl.createShader(type);
    gl.shaderSource(sh,source);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  const p=gl.createProgram();
  gl.attachShader(p,shader(gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const attr=['pos','normal','albedo'].map(a=>gl.getAttribLocation(p,a));
  const u=Object.fromEntries(['shift','angle','scale','aspect'].map(a=>[a,gl.getUniformLocation(p,a)]));
  let mesh=[];
  const rgb=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255);
  const c={blue:rgb('193844'),panel:rgb('15262e'),metal:rgb('95a9ab'),dark:rgb('26353b'),pale:rgb('f2e7d2'),warm:rgb('ffc477'),coffee:rgb('a96328'),mint:rgb('81f0d7'),water:rgb('37757b')};
  function tri(a,b,c,co){
    const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const len=Math.hypot(...n); if(len<1e-8)return;
    const k=n.map(x=>x/len);
    for(const x of [a,b,c])mesh.push(...x,...k,...co);
  }
  function quad(a,b,c,d,co){tri(a,b,c,co);tri(a,c,d,co);}
  function box(x,y,z,w,h,d,r,co){
    const path=[];
    for(const [cx,cz,start] of [[w/2-r,d/2-r,0],[-w/2+r,d/2-r,Math.PI/2],[-w/2+r,-d/2+r,Math.PI],[w/2-r,-d/2+r,Math.PI*1.5]]){
      for(let j=0;j<=4;j++){const a=start+j*Math.PI/8;path.push([x+cx+r*Math.cos(a),z+cz+r*Math.sin(a)]);}
    }
    const a=path.map(([px,pz])=>[px,y-h/2,pz]),b=path.map(([px,pz])=>[px,y+h/2,pz]);
    for(let i=0;i<a.length;i++){const j=(i+1)%a.length;quad(a[i],b[i],b[j],a[j],co);tri([x,y+h/2,z],b[j],b[i],co);tri([x,y-h/2,z],a[i],a[j],co);}
  }
  function lathe(x,z,rings,co,count=40){
    const ring=(r,y,i)=>[x+r*Math.cos(i*2*Math.PI/count),y,z+r*Math.sin(i*2*Math.PI/count)];
    for(let j=1;j<rings.length;j++)for(let i=0;i<count;i++){
      const a=rings[j-1],b=rings[j];
      quad(ring(...a,i),ring(...b,i),ring(...b,i+1),ring(...a,i+1),co);
    }
  }
  function handle(x,y,z,co){
    const ring=(i,j)=>{
      const a=-1.24+(i/24)*2.48,b=j*2*Math.PI/10;
      return [x+(.19+.042*Math.cos(b))*Math.cos(a),y+(.22+.042*Math.cos(b))*Math.sin(a),z+.042*Math.sin(b)];
    };
    for(let i=0;i<24;i++)for(let j=0;j<10;j++)quad(ring(i,j),ring(i+1,j),ring(i+1,j+1),ring(i,j+1),co);
  }
  // Instrument platform, folded housing, water tank, group and controls.
  lathe(0,0,[[0,-1.49],[1.84,-1.49],[1.84,-1.34],[1.77,-1.27],[0,-1.27]],c.panel,72);
  for(let i=0;i<52;i++){
    const a=i/52*Math.PI*2;
    box(1.7*Math.cos(a),-1.258,1.7*Math.sin(a),.035,.018,.035,.01,i%13===0?c.warm:c.blue);
  }
  box(0,-1.15,0,2.52,.23,1.98,.16,c.dark);
  box(0,-1.01,0,2.44,.085,1.92,.13,c.metal);
  box(0,-.96,.29,1.62,.06,1.12,.1,c.panel);
  for(let i=0;i<16;i++)box(-.74+i*.098,-.921,.29,.047,.035,1.,.017,c.metal);
  box(-.36,.00,-.66,1.57,2.00,.55,.16,c.blue);
  for(let i=0;i<12;i++)box(-1.04+i*.12,.02,-.947,.036,1.72,.035,.012,c.dark);
  box(.89,-.016,-.38,.49,1.84,.77,.13,c.water);
  box(.89,.936,-.38,.54,.11,.80,.15,c.dark);
  for(let i=0;i<6;i++)box(1.145,-.58+i*.175,-.15,.016,.018,.13,.005,c.mint);
  box(-.23,.90,.05,1.91,.54,1.95,.23,c.metal);
  box(-.23,.687,.06,1.79,.16,1.83,.19,c.dark);
  box(-.22,.96,1.025,1.45,.22,.07,.032,c.panel);
  box(-.31,.96,1.073,.45,.13,.023,.01,c.water);
  for(let i=0;i<5;i++)box(-.48+i*.082,.96,1.091,.042,.049,.016,.004,i<3?c.mint:c.blue);
  for(let i=0;i<3;i++)box(.10+i*.18,.957,1.072,.106,.10,.045,.02,i===2?c.warm:c.pale);
  lathe(-.31,.43,[[.28,.65],[.28,.52],[.24,.47],[.21,.39],[.1,.39],[.1,.27],[.05,.23],[0,.23]],c.metal);
  box(-.31,.47,.86,.14,.10,.51,.04,c.dark);
  // Hollow ceramic cup, coffee surface and handle.
  lathe(-.31,.45,[[0,-.903],[.18,-.903],[.19,-.865],[.205,-.81],[.26,-.46],[.253,-.425],[.221,-.423],[.215,-.452],[.177,-.78],[.141,-.825],[0,-.825]],c.pale,64);
  lathe(-.31,.45,[[.212,-.494],[0,-.494]],c.coffee,48);
  handle(-.1,-.66,.45,c.pale);
  const dataA=new Float32Array(mesh);
  mesh=[];
  box(0,0,0,.065,.044,.065,.016,c.water);
  const dataB=new Float32Array(mesh);
  const make=data=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);return {b,n:data.length/9};};
  const main=make(dataA),pod=make(dataB);
  const use=m=>{
    gl.bindBuffer(gl.ARRAY_BUFFER,m.b);
    attr.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,i*12);});
  };
  return (t,count)=>{
    gl.useProgram(p);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(.027,.049,.079,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const a=.43+Math.sin(t*.00065)*.55;
    gl.uniform2f(u.angle,Math.cos(a),Math.sin(a));
    gl.uniform1f(u.aspect,canvas.width/canvas.height);
    gl.uniform1f(u.scale,1.31);
    gl.uniform3f(u.shift,0,.18,0);use(main);
    gl.drawArrays(gl.TRIANGLES,0,main.n);
    use(pod);gl.uniform1f(u.scale,1);
    for(let i=1;i<count;i++){
      const s=i*2.399963;
      const r=2.55+(i%13)*.11;
      gl.uniform3f(u.shift,Math.cos(s)*r,-1.39+((i%5)*.021),Math.sin(s)*r);
      gl.drawArrays(gl.TRIANGLES,0,pod.n);
    }
    return {drawCalls:count,triangles:(main.n+pod.n*(count-1))/3};
  };
}

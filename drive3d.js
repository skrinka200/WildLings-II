'use strict';
// A small WebGL renderer for the driving game. All geometry is generated locally.
function createDriveRenderer(canvas, world) {
  const gl = canvas.getContext('webgl', {antialias:true, alpha:false});
  if (!gl) return null;
  const vertex = `
    attribute vec3 position;
    attribute vec3 color;
    uniform mat4 viewProjection;
    uniform mat4 model;
    uniform vec3 eye;
    varying mediump vec3 tint;
    varying mediump float distanceToEye;
    void main() {
      vec4 p = model * vec4(position, 1.0);
      gl_Position = viewProjection * p;
      tint = color;
      distanceToEye = distance(p.xyz, eye);
    }`;
  const fragment = `
    precision mediump float;
    varying mediump vec3 tint;
    varying mediump float distanceToEye;
    void main() {
      float fog = smoothstep(480.0, 1550.0, distanceToEye) * 0.88;
      gl_FragColor = vec4(mix(tint, vec3(0.65, 0.83, 0.91), fog), 1.0);
    }`;
  function shader(type, source) {
    const s=gl.createShader(type); gl.shaderSource(s,source); gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) { const msg=gl.getShaderInfoLog(s); gl.deleteShader(s); throw Error(msg); }
    return s;
  }
  let vs,fs,program;
  try {
    vs=shader(gl.VERTEX_SHADER,vertex); fs=shader(gl.FRAGMENT_SHADER,fragment);
    program=gl.createProgram(); gl.attachShader(program,vs); gl.attachShader(program,fs); gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  } catch(error) {
    if(vs)gl.deleteShader(vs); if(fs)gl.deleteShader(fs); if(program)gl.deleteProgram(program);
    console.warn('3D renderer unavailable',error); return null;
  }
  gl.deleteShader(vs); gl.deleteShader(fs);
  const sub=(a,b)=>a.map((v,i)=>v-b[i]), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n);};
  const sun=norm([-.45,.85,.36]), colors=new Map();
  function rgb(hex) {
    if(!colors.has(hex)) colors.set(hex,[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
    return colors.get(hex);
  }
  function mesh() {
    const data=[];
    function tri(a,b,c,hex) {
      const normal=norm(cross(sub(b,a),sub(c,a)));
      const light=.60+.40*Math.max(0,dot(normal,sun));
      const col=rgb(hex).map(v=>Math.min(1,v*light));
      for(const p of [a,b,c]) data.push(...p,...col);
    }
    function quad(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col);}
    function floor(x,z,w,d,y,col){quad([x,y,z],[x,y,z+d],[x+w,y,z+d],[x+w,y,z],col);}
    function box(x,y,z,w,h,d,col) {
      const X=x+w,Y=y+h,Z=z+d;
      quad([x,Y,z],[x,Y,Z],[X,Y,Z],[X,Y,z],col);
      quad([x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z],col);
      quad([X,y,z],[x,y,z],[x,Y,z],[X,Y,z],col);
      quad([x,y,z],[x,y,Z],[x,Y,Z],[x,Y,z],col);
      quad([X,y,Z],[X,y,z],[X,Y,z],[X,Y,Z],col);
    }
    function cone(x,y,z,r,h,col,top=0,n=9) {
      for(let i=0;i<n;i++) {
        const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;
        const p=[x+Math.cos(a)*r,y,z+Math.sin(a)*r],q=[x+Math.cos(b)*r,y,z+Math.sin(b)*r];
        const u=[x+Math.cos(a)*top,y+h,z+Math.sin(a)*top],v=[x+Math.cos(b)*top,y+h,z+Math.sin(b)*top];
        quad(q,p,u,v,col);
        if(top) tri([x,y+h,z],v,u,col);
      }
    }
    return {data,tri,quad,floor,box,cone};
  }
  const land=mesh(), {floor,box,cone,quad,tri}=land;
  const {W,H,road,roadsX,roadsY,buildings}=world;
  floor(0,0,W,H,0,'#83ba71');
  let seed=8123;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const nearRoad=(x,z,pad=0)=>roadsX.some(v=>Math.abs(v-x)<road/2+pad)||roadsY.some(v=>Math.abs(v-z)<road/2+pad);
  for(let i=0;i<1900;i++) {
    const x=random()*W,z=random()*H;
    if(!nearRoad(x,z,22)) floor(x,z,3+random()*11,2+random()*7,.18,random()<.5?'#78ad67':'#91c47b');
  }
  roadsX.forEach(x=>floor(x-road/2-13,0,road+26,H,.4,'#c7c7ae'));
  roadsY.forEach(z=>floor(0,z-road/2-13,W,road+26,.5,'#c7c7ae'));
  roadsX.forEach(x=>floor(x-road/2,0,road,H,.8,'#515b62'));
  roadsY.forEach(z=>floor(0,z-road/2,W,road,.9,'#515b62'));
  roadsX.forEach(x=>{
    for(let z=0;z<H;z+=39) if(!roadsY.some(v=>Math.abs(v-z)<road/2+22)) {
      floor(x-1.6,z,3.2,19,1.2,'#e7d28a');
      floor(x-road/2+4,z,2,39,1.2,'#d7d9c8');floor(x+road/2-6,z,2,39,1.2,'#d7d9c8');
    }
  });
  roadsY.forEach(z=>{
    for(let x=0;x<W;x+=39) if(!roadsX.some(v=>Math.abs(v-x)<road/2+22)) {
      floor(x,z-1.6,19,3.2,1.3,'#e7d28a');
      floor(x,z-road/2+4,39,2,1.3,'#d7d9c8');floor(x,z+road/2-6,39,2,1.3,'#d7d9c8');
    }
  });
  roadsX.forEach(x=>roadsY.forEach(z=>{
    for(let n=-3;n<=3;n++) {
      floor(x+n*12-3,z-road/2-10,6,8,1.4,'#e0e1d3');
      floor(x+n*12-3,z+road/2+2,6,8,1.4,'#e0e1d3');
    }
  }));
  floor(1060,478,54,252,1.5,'#b7b7aa');
  for(let z=482;z<680;z+=18) floor(1060,z,54,1,1.6,'#a5a599');
  const roofs=['#a95642','#587c9b','#867044','#776b88','#577d69'];
  buildings.forEach(([x,z,w,d,name],i)=>{
    const h=name==='Domov'?47:35+(i%4)*6, roof=roofs[i%roofs.length], y=h+2, peak=y+19;
    floor(x+5,z+8,w+8,d+5,1.7,'#577e4d');
    floor(x-5,z-5,w+10,d+10,1.8,'#d3c9ae');
    box(x,2,z,w,h,d,'#e3ceaa');
    const l=x-4,r=x+w+4,f=z-4,b=z+d+4,m=z+d/2;
    quad([l,y,f],[l,peak,m],[r,peak,m],[r,y,f],roof);
    quad([r,y,b],[r,peak,m],[l,peak,m],[l,y,b],roof);
    tri([l,y,b],[l,peak,m],[l,y,f],roof);tri([r,y,f],[r,peak,m],[r,y,b],roof);
    for(let k=1;k<5;k++) {
      const t=k/5,zz=f+(m-f)*t,yy=y+(peak-y)*t+.15;
      quad([l,yy,zz],[l,yy+.5,zz+.8],[r,yy+.5,zz+.8],[r,yy,zz],'#ba8973');
    }
    box(x+w*.72,y+4,z+d*.33,12,17,12,'#b7a294');
    box(x+w*.72-2,y+20,z+d*.33-2,16,3,16,'#76675c');
    box(x+w*.42,2,z+d+.05,18,26,1,'#75533c');
    box(x+w*.42+13,13,z+d+1.1,2,2,1,'#e9c977');
    for(let xx=x+10;xx<x+w-20;xx+=31) if(Math.abs(xx-(x+w*.42))>16) {
      box(xx,15,z+d+.1,17,17,1,'#685d49');box(xx+2,17,z+d+1.2,13,12,1,'#9ccbd4');
      box(xx+8,17,z+d+2.2,1,12,1,'#e4d7b6');
    }
    for(let zz=z+13;zz<z+d-20;zz+=30) {
      box(x+w+.1,15,zz,1,17,17,'#685d49');box(x+w+1.2,17,zz+2,1,12,13,'#9ccbd4');
    }
  });
  for(let i=0;i<450;i++) {
    const x=18+random()*(W-36),z=18+random()*(H-36);
    if(nearRoad(x,z,24)||buildings.some(([bx,bz,bw,bd])=>x>bx-22&&x<bx+bw+22&&z>bz-22&&z<bz+bd+22)||
      (x>1040&&x<1135&&z>460&&z<730)) continue;
    const h=32+random()*22,r=12+random()*7;
    floor(x-r*.8+3,z-r*.7+4,r*1.6,r*1.4,1.1,'#62965b');
    box(x-3,1,z-3,6,h*.5,6,'#72503a');
    if(i%2) {
      cone(x,h*.27,z,r,h*.62,'#39864a',r*.22);
      cone(x,h*.58,z,r*.8,h*.5,'#58a352');
    } else {
      cone(x,h*.32,z,r*.7,h*.18,'#438e49',r);
      cone(x,h*.50,z,r,h*.35,'#58a352',r*.65);
      cone(x,h*.85,z,r*.65,h*.2,'#72b65d');
    }
  }
  // A raised golden marker identifies the home driveway.
  cone(1087,2,550,13,2,'#e9bd50',13,16);
  cone(1087,4,550,5,21,'#e9bd50',0,8);
  const carMesh=mesh();
  carMesh.floor(-23,-14,46,28,2.1,'#435346');
  carMesh.box(-21,5,-11,42,10,22,'#d94835');
  carMesh.box(-19,13,-10,38,5,20,'#ed5c42');
  carMesh.quad([9,18,-9],[3,29,-8],[3,29,8],[9,18,9],'#9fd7e4');
  carMesh.quad([-15,18,9],[-11,28,8],[-11,28,-8],[-15,18,-9],'#83bccd');
  carMesh.box(-11,28,-8,14,2,16,'#f37152');
  for(const z of [-9,8]) {
    carMesh.quad([-14,18,z],[-10,27,z],[2,27,z],[8,18,z],'#82b5c5');
    carMesh.box(-4,18,z,2,10,1,'#de503a');
  }
  function wheel(x,z) {
    const n=10,r=6,y=8,depth=4;
    for(let i=0;i<n;i++) {
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      const p=[x+Math.cos(a)*r,y+Math.sin(a)*r,z],q=[x+Math.cos(b)*r,y+Math.sin(b)*r,z];
      carMesh.quad(p,q,[q[0],q[1],z+depth],[p[0],p[1],z+depth],'#263039');
      carMesh.tri([x,y,z+depth], [p[0],p[1],z+depth],[q[0],q[1],z+depth],'#36434a');
    }
  }
  for(const x of [-14,13]) {wheel(x,-14);wheel(x,10);}
  carMesh.box(20,9,-9,2,4,5,'#ffe79b');carMesh.box(20,9,4,2,4,5,'#ffe79b');
  carMesh.box(-22,9,-9,2,4,5,'#af3028');carMesh.box(-22,9,4,2,4,5,'#af3028');
  function upload(data) {
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    return {buffer,count:data.length/6};
  }
  const scenery=upload(land.data), carBuffer=upload(carMesh.data);
  const pos=gl.getAttribLocation(program,'position'), col=gl.getAttribLocation(program,'color');
  const vp=gl.getUniformLocation(program,'viewProjection'), model=gl.getUniformLocation(program,'model'), eyeLoc=gl.getUniformLocation(program,'eye');
  const identity=Float32Array.from({length:16},(_,i)=>i%5===0?1:0);
  function multiply(a,b) {
    const out=new Float32Array(16);
    for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)out[c*4+r]+=a[k*4+r]*b[c*4+k];
    return out;
  }
  function view(eye,target) {
    const z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);
    return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
  }
  function perspective(aspect) {
    const f=1/Math.tan(58*Math.PI/360),near=3,far=2200;
    return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]);
  }
  function drawMesh(m,transform) {
    gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer);gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(col);
    gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(col,3,gl.FLOAT,false,24,12);
    gl.uniformMatrix4fv(model,false,transform);gl.drawArrays(gl.TRIANGLES,0,m.count);
  }
  let camera=null;
  return {
    draw(car,dt,w,h,dpr) {
      const width=Math.max(1,Math.round(w*dpr)),height=Math.max(1,Math.round(h*dpr));
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      gl.viewport(0,0,width,height);gl.clearColor(.65,.83,.91,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.useProgram(program);
      const forward=[Math.cos(car.a),Math.sin(car.a)];
      const desired=[car.x-forward[0]*165,105+Math.abs(car.v)*.08,car.y-forward[1]*165];
      if(!camera)camera=desired;
      const blend=1-Math.exp(-7*Math.max(dt,.016));camera=camera.map((v,i)=>v+(desired[i]-v)*blend);
      const target=[car.x+forward[0]*43,15,car.y+forward[1]*43];
      gl.uniformMatrix4fv(vp,false,multiply(perspective(w/h),view(camera,target)));
      gl.uniform3fv(eyeLoc,camera);drawMesh(scenery,identity);
      const a=car.a,cs=Math.cos(a),sn=Math.sin(a);
      const transform=new Float32Array([cs,0,sn,0,0,1,0,0,-sn,0,cs,0,car.x,0,car.y,1]);
      drawMesh(carBuffer,transform);
    },
    resetCamera(){camera=null;},
    dispose(){gl.deleteBuffer(scenery.buffer);gl.deleteBuffer(carBuffer.buffer);gl.deleteProgram(program);}
  };
}



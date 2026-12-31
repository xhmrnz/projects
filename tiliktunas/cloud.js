// The third axis is intensity, not measured depth.
function pixels(image,size=170,highlight=false){
 const canvas=document.createElement('canvas');
 const ratio=size/Math.max(image.naturalWidth,image.naturalHeight);
 canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
 canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
 const ctx=canvas.getContext('2d');
 ctx.drawImage(image,0,0,canvas.width,canvas.height);
 const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
 const {data}=frame;
 const leaf=[160,255,75,90],other=[6,19,29,185];
 let green=0, count=0;
 const points=[];
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<128){
   if(highlight)data.fill(0,i,i+4);
   continue;
  }
  const r=data[i],g=data[i+1],b=data[i+2];
  const isGreen=g>r*1.06&&g>b*1.08&&g>42;
  if(isGreen)green++;
  if(highlight)data.set(isGreen?leaf:other,i);
  count++;
  points.push([(i/4%canvas.width-canvas.width/2)/size,(canvas.height/2-Math.floor(i/4/canvas.width))/size,((r+2*g+b)/1020-.5)*.35,r,g,b]);
 }
 const result={points,green:(100*green/(count||1)).toFixed(1)};
 if(highlight)result.mask=frame;
 return result;
}

function loadThree(local){
 const embedded=window.inlineAssets?.['three.js'];
 return import(embedded||(local?'./three.js':'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js'));
}

function mountCloud(root,image,local,onRenderer){
 const {points}=pixels(image);
 const view=document.createElement('canvas'),ctx=view.getContext('2d');
 const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 let active=true,angle=.34,tilt=.1,frame=null,last=0,drag=null,dirty=true;
 let renderer,geometry,material,drawWebGL;

 function drawCanvas(w,h){
  if(view.width!==w||view.height!==h){view.width=w;view.height=h}
  else ctx.clearRect(0,0,w,h);
  const k=Math.min(w,h)*.81,d=Math.max(1,k/160);
  const c=Math.cos(angle),s=Math.sin(angle),ct=Math.cos(tilt),st=Math.sin(tilt);
  for(const [x,y,z,r,g,b] of points){
   ctx.fillStyle='rgb('+r+','+g+','+b+')';
   ctx.fillRect(w/2+k*(x*c+z*s),h/2-k*(y*ct-(z*c-x*s)*st),d,d);
  }
 }

 function disposeWebGL(lost=false){
  if(!renderer)return;
  renderer.domElement.removeEventListener('webglcontextlost',contextLost);
  geometry?.dispose();
  material?.dispose();
  renderer.dispose();
  if(!lost)renderer.forceContextLoss();
  renderer=geometry=material=drawWebGL=null;
 }
 function contextLost(){
  disposeWebGL(true);
  requestDraw();
 }

 // Publish the renderer only after its first successful frame.
 function paint(w,h){
  if(drawWebGL){
   try{drawWebGL(w,h)}
   catch{disposeWebGL()}
  }
  if(!drawWebGL)drawCanvas(w,h);
  const mode=drawWebGL?'webgl':'canvas';
  if(root.dataset.renderer===mode)return;
  root.replaceChildren(drawWebGL?renderer.domElement:view);
  root.dataset.renderer=mode;
  onRenderer?.(drawWebGL?'Three.js · WebGL':'Canvas 2D');
 }
 function requestDraw(){
  dirty=true;
  if(active&&frame===null)frame=requestAnimationFrame(tick);
 }
 function tick(time){
  frame=null;
  if(!active)return;
  const w=root.clientWidth,h=root.clientHeight;
  if(!w||!h)return;
  if(animate&&!drag)frame=requestAnimationFrame(tick);
  if(!dirty&&(!animate||drag||time-last<(renderer?33:85)))return;
  dirty=false;last=time;
  if(animate&&!drag)angle+=renderer ? .004 : .009;
  paint(w,h);
 }
 const resize=new ResizeObserver(requestDraw);
 resize.observe(root);
 requestDraw();

 root.onpointerdown=e=>{
  if(drag)return;
  root.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};
 };
 root.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  angle+=(e.clientX-drag.x)*.009;
  tilt=Math.max(-1.5,Math.min(1.5,tilt+(e.clientY-drag.y)*.009));
  drag.x=e.clientX;drag.y=e.clientY;
  requestDraw();
 };
 root.onpointerup=root.onpointercancel=root.onlostpointercapture=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  drag=null;
  requestDraw();
 };

 loadThree(local).then(T=>{
  if(!active)return;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,8);
  camera.position.z=3;
  renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.domElement.addEventListener('webglcontextlost',contextLost);
  geometry=new T.BufferGeometry();
  const positions=[],colors=[],color=new T.Color();
  for(const [x,y,z,r,g,b] of points){
   positions.push(x,y,z);
   color.setRGB(r/255,g/255,b/255,T.SRGBColorSpace);
   colors.push(color.r,color.g,color.b);
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  material=new T.PointsMaterial({vertexColors:true,sizeAttenuation:false});
  const model=new T.Points(geometry,material);
  scene.add(model);
  drawWebGL=(w,h)=>{
   const scale=Math.min(w,h)*.81;
   camera.right=w/(2*scale);camera.left=-camera.right;
   camera.top=h/(2*scale);camera.bottom=-camera.top;
   camera.updateProjectionMatrix();
   model.rotation.set(tilt,angle,0,'XYZ');
   if(renderer.domElement.width!==w||renderer.domElement.height!==h)renderer.setSize(w,h,false);
   material.size=Math.max(1,scale/165);
   renderer.render(scene,camera);
  };
  requestDraw();
 }).catch(()=>{if(active)disposeWebGL()});

 return ()=>{
  if(!active)return;
  active=false;
  if(frame!==null)cancelAnimationFrame(frame);
  resize.disconnect();
  disposeWebGL();
  root.replaceChildren();
  delete root.dataset.renderer;
  root.onpointerdown=root.onpointermove=root.onpointerup=root.onpointercancel=root.onlostpointercapture=null;
 };
}

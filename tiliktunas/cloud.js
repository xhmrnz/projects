// Green share of a picture, with an optional overlay that marks it.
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
 }
 const result={green:(100*green/(count||1)).toFixed(1)};
 if(highlight)result.mask=frame;
 return result;
}

function loadThree(local){
 const embedded=window.inlineAssets?.['three.js'];
 return import(embedded||(local?'./three.js':'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js'));
}

function samplePicture(image,size){
 const canvas=document.createElement('canvas'),ratio=size/Math.max(image.naturalWidth,image.naturalHeight);
 canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
 canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
 const ctx=canvas.getContext('2d');
 ctx.drawImage(image,0,0,canvas.width,canvas.height);
 return ctx.getImageData(0,0,canvas.width,canvas.height);
}
function mountCloud(root,image,local,onRenderer){
 const {points,round}=shapePoints(samplePicture(image,SHAPE_SIZE));
 const view=document.createElement('canvas'),ctx=view.getContext('2d');
 // A photo has no back, so it only turns as far as its relief still reads as a picture.
 const limit=round?Infinity:.7,lean=round?1.5:.5;
 let heading=1,picture,near;
 const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 let active=true,angle=.34,tilt=.1,frame=null,last=0,drag=null,dirty=true;
 let renderer,geometry,material,drawWebGL;

 function drawCanvas(w,h){
  if(!picture||view.width!==w||view.height!==h){
   view.width=w;view.height=h;
   picture=ctx.createImageData(w,h);
   near=new Float32Array(w*h);
  }
  const {data}=picture;
  data.fill(0);
  near.fill(-9);
  const k=Math.min(w,h)*.81,d=Math.max(1,Math.ceil(k/SHAPE_SIZE));
  const c=Math.cos(angle),s=Math.sin(angle),ct=Math.cos(tilt),st=Math.sin(tilt);
  // Keep the closest point per pixel so leaves in front cover what is behind them.
  for(const [x,y,z,r,g,b] of points){
   const back=z*c-x*s,front=back*ct+y*st;
   const left=Math.round(w/2+k*(x*c+z*s)),top=Math.round(h/2-k*(y*ct-back*st));
   for(let py=Math.max(0,top);py<Math.min(h,top+d);py++)for(let px=Math.max(0,left);px<Math.min(w,left+d);px++){
    const i=py*w+px;
    if(near[i]>=front)continue;
    near[i]=front;
    data[i*4]=r;data[i*4+1]=g;data[i*4+2]=b;data[i*4+3]=255;
   }
  }
  ctx.putImageData(picture,0,0);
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
  if(!dirty&&(!animate||drag||time-last<(renderer?33:50)))return;
  dirty=false;last=time;
  if(animate&&!drag){
   if(Math.abs(angle)>=limit*.7)heading=-Math.sign(angle);
   angle+=heading*(renderer ? .006 : .009);
  }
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
  angle=Math.max(-limit,Math.min(limit,angle+(e.clientX-drag.x)*.009));
  tilt=Math.max(-lean,Math.min(lean,tilt+(e.clientY-drag.y)*.009));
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
  renderer.setPixelRatio(Math.min(2,globalThis.devicePixelRatio||1));
  let size='';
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
   if(size!==w+'x'+h){renderer.setSize(w,h,false);size=w+'x'+h}
   material.size=Math.max(1,scale/SHAPE_SIZE*1.35);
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

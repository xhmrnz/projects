// The original photo stays untouched. All derived canvases use analysis pixels.
function createSegmentation(){
 const view=$('#segmenter'),canvas=$('#segCanvas'),ctx=canvas.getContext('2d');
 const source=document.createElement('canvas'),cutout=document.createElement('canvas');
 const binary=document.createElement('canvas'),contour=document.createElement('canvas');
 const surface=$('.segSurface'),frame=$('#segFrame');
 const slider=$('#segSensitivity'),split=$('#segSplit'),modes=[...view.querySelectorAll('[data-view]')];
 const back=$('#segBack'),apply=$('#segApply'),hint=$('#segHint');
 const number=value=>value.toLocaleString(uiLocale());
 const dimensions=({width,height})=>number(width)+' × '+number(height)+' px';
 let worker,url,job=0,deadline,debounce,options,result,mode,previousFocus;
 const meter=createMeasurement(canvas,draw,()=>{if(options)setControls(!!result)});

 function createWorker(){
  if(!window.inlineAssets)return new Worker('segment-worker.js');
  if(!assets['opencv.js.gz']||!assets['segment-core.js']||!assets['segment-worker.js'])throw Error();
  const bytes=['self.cvArchive=',JSON.stringify(assets['opencv.js.gz']),';\n',
   assets['segment-core.js'],'\n',assets['aruco.js'],'\n',assets['segment-worker.js']];
  url=URL.createObjectURL(new Blob(bytes,{type:'text/javascript'}));
  return new Worker(url);
 }
 function release(){
  job++;
  clearTimeout(deadline);
  clearTimeout(debounce);
  if(worker){
   worker.onmessage=worker.onerror=worker.onmessageerror=null;
   worker.terminate();
  }
  worker=null;
  if(url)URL.revokeObjectURL(url);
  url=null;
 }
 function close(restore=false){
  if(view.hidden)return;
  release();
  meter.reset();
  options=result=null;
  view.hidden=true;
  $('#scanner').hidden=$('.heading').hidden=false;
  for(const layer of [canvas,source,cutout,binary,contour])layer.width=layer.height=0;
  if(restore)previousFocus?.focus({preventScroll:true});
  previousFocus=null;
 }
 function fail(){
  release();
  $('#segLoading').hidden=true;
  $('#segError').hidden=false;
  $('#segErrorText').textContent=window.tilikWeb
   ?tr('Periksa koneksi internet, lalu coba lagi. Bila masih gagal, perbarui browser.','Check your internet connection and try again. If the problem persists, update your browser.')
   :window.inlineAssets
   ?tr('Buka aplikasi di browser terbaru. Jika perlu, pasang dependensi dan buat ulang demo HTML.','Open the app in an up-to-date browser. If needed, install the dependencies and rebuild the HTML demo.')
   :tr('Periksa dukungan browser dan instalasi OpenCV.js di server lokal.','Check browser compatibility and the OpenCV.js installation on the local server.');
  hint.textContent=tr('Kamu tetap bisa kembali untuk memindai foto atau memakai Sorot hijau.','You can still go back to scan a photo or use Highlight green.');
  setControls(false);
 }
 function setControls(ready){
  const selected=!!(ready&&result?.area);
  const draft=options.save&&ready?meter.incomplete():'';
  $('#measurementDraft').hidden=!draft;
  $('#measurementDraft').textContent=draft;
  apply.disabled=!!options.save&&(!selected||!!draft||(meter.active()&&!result?.measurement));
  $('#segPng').disabled=$('#segMask').disabled=!selected;
  for(const button of modes)button.disabled=!selected;
  slider.disabled=$('#segReset').disabled=!ready;
  split.disabled=!selected;
 }
 function clearSummary(){
  result=null;
  meter.pending();
  $('#segSize').textContent=$('#segArea').textContent='—';
  $('#segCoverage').textContent='';
  view.querySelectorAll('.segLegend strong').forEach(el=>el.textContent='—');
  view.querySelectorAll('.segBar i').forEach(el=>el.style.width='0');
 }
 async function open(config){
  previousFocus=document.activeElement;
  $('#toast').hidden=true;
  options=config;
  photoView();
  enlarge(false);
  $('#scanner').hidden=$('.heading').hidden=true;
  view.hidden=false;
  $('#segSource').textContent=options.title;
  apply.innerHTML=icons[options.icon]+options.label;
  slider.value=options.initial??50;
  split.value=50;
  mode='contour';
  meter.begin(config);
  back.focus({preventScroll:true});
  view.scrollIntoView({block:'start'});
  await begin();
 }
 async function begin(){
  release();
  const id=job;
  clearSummary();
  setControls(false);
  $('#segError').hidden=$('#segCompare').hidden=true;
  $('#segLoading').hidden=false;
  $('#segLoading').textContent=tr('Menyiapkan segmentasi…','Preparing segmentation…');
  hint.textContent=tr('Pemrosesan berlangsung di perangkat ini.','Processing runs on this device.');
  $('#segResolution').textContent='—';
  $('#segValue').textContent=slider.value;
  try{
   const example=options.simulation?measurementExample():null;
   if(!example)await img.decode();
   if(id!==job)return;
   const w=example?.width||img.naturalWidth,h=example?.height||img.naturalHeight;
   const ratio=Math.min(1,1280/Math.max(w,h));
   const width=Math.max(1,Math.round(w*ratio));
   const height=Math.max(1,Math.round(h*ratio));
   for(const layer of [canvas,source,cutout,binary,contour]){
    layer.width=width;
    layer.height=height;
   }
   fit();
   const original=source.getContext('2d');
   original.drawImage(example||img,0,0,width,height);
   ctx.drawImage(source,0,0);
   $('#segResolution').textContent=dimensions(source);
   const rgba=original.getImageData(0,0,width,height).data;
   worker=createWorker();
   worker.onerror=e=>{e.preventDefault();if(e.currentTarget===worker)fail()};
   worker.onmessageerror=e=>{if(e.currentTarget===worker)fail()};
   worker.onmessage=({data})=>{
    if(data.id!==job)return;
    if(data.error)return fail();
    clearTimeout(deadline);
    try{
     result=data.summary;
     if(result.area)makeLayers(data.mask,data.outline);
     updateSummary();
     meter.receive(data);
     draw();
     setControls(true);
     $('#segLoading').hidden=true;
    }catch{fail()}
   };
   processImage(rgba);
  }catch{if(id===job)fail()}
 }
 function processImage(rgba){
  const message={id:++job,sensitivity:Number(slider.value)};
  if(rgba)Object.assign(message,{rgba,width:source.width,height:source.height});
  clearTimeout(deadline);
  // The website downloads OpenCV.js on first use, which takes longer on mobile data.
  deadline=setTimeout(fail,window.tilikWeb&&!result?120000:25000);
  try{worker.postMessage(message,rgba?[rgba.buffer]:[])}catch{fail()}
 }
 function changeSensitivity(){
  clearTimeout(debounce);
  clearTimeout(deadline);
  job++;
  $('#segValue').textContent=slider.value;
  $('#segLoading').textContent=tr('Menyesuaikan…','Adjusting…');
  $('#segLoading').hidden=false;
  clearSummary();
  setControls(true);
  hint.textContent=tr('Geser ke kanan untuk memasukkan lebih banyak rona hijau.','Move right to include more shades of green.');
  debounce=setTimeout(()=>processImage(),120);
 }

 // Build reusable layers once per selection. Neither outlines nor the box
 // are burned into the downloadable transparent PNG or black-and-white mask.
 function makeLayers(mask,outline){
  const {width,height}=source;
  const pixels=source.getContext('2d').getImageData(0,0,width,height);
  const mono=ctx.createImageData(width,height),lines=ctx.createImageData(width,height);
  for(let i=0,k=0;i<mask.length;i++,k+=4){
   mono.data[k]=mono.data[k+1]=mono.data[k+2]=mask[i];
   mono.data[k+3]=255;
   if(!mask[i])pixels.data[k+3]=0;
   if(outline[i]){
    lines.data[k]=207;lines.data[k+1]=255;lines.data[k+2]=95;lines.data[k+3]=255;
   }
  }
  cutout.getContext('2d').putImageData(pixels,0,0);
  binary.getContext('2d').putImageData(mono,0,0);
  contour.getContext('2d').putImageData(lines,0,0);
 }
 function drawBox(){
  const {x,y,width,height}=result.box;
  const unit=Math.max(1,Math.max(canvas.width,canvas.height)/520);
  ctx.save();
  ctx.strokeStyle='#f0ffe8';
  ctx.shadowColor='#063b2c';
  ctx.shadowBlur=unit;
  ctx.lineWidth=unit;
  ctx.setLineDash([4*unit,3*unit]);
  ctx.strokeRect(x,y,width,height);
  ctx.setLineDash([]);
  ctx.lineWidth=3*unit;
  ctx.strokeStyle='#d9ff81';
  const d=Math.min(14*unit,width/3,height/3);
  for(const dx of [0,width])for(const dy of [0,height]){
   ctx.beginPath();
   ctx.moveTo(x+dx+(dx?-d:d),y+dy);
   ctx.lineTo(x+dx,y+dy);
   ctx.lineTo(x+dx,y+dy+(dy?-d:d));
   ctx.stroke();
  }
  ctx.restore();
 }
 function draw(){
  if(!canvas.width)return;
  const active=meter.active()?'measure':result?.area?mode:'original';
  const {width,height}=canvas;
  surface.dataset.mode=active;
  for(const btn of modes)btn.setAttribute('aria-pressed',String(active===btn.dataset.view));
  $('#segCompare').hidden=active!=='compare';
  const labels={measure:tr('Foto dan garis pengukuran. Gunakan panah, Shift untuk 10 piksel dan Enter untuk menempatkan titik.','Photo with measurement lines. Use the arrow keys to move, hold Shift for 10-pixel steps, and press Enter to place a point.'),original:tr('Foto asli','Original photo'),cutout:tr('Area terpilih tanpa latar','Selected area without background'),mask:tr('Masker hitam putih','Black-and-white mask'),
   contour:tr('Kontur dan kotak batas area terpilih','Outline and bounding box of the selected area'),compare:tr('Foto asli di kiri, hasil tanpa latar di kanan','Original on the left, background removed on the right')};
  canvas.setAttribute('aria-label',labels[active]);
  ctx.clearRect(0,0,width,height);
  if(active==='original')ctx.drawImage(source,0,0);
  if(active==='measure'){
   ctx.drawImage(source,0,0);
   if(result?.area)ctx.drawImage(contour,0,0);
   meter.render();
  }
  if(active==='cutout')ctx.drawImage(cutout,0,0);
  if(active==='mask')ctx.drawImage(binary,0,0);
  if(active==='contour'){
   ctx.drawImage(source,0,0);
   ctx.fillStyle='rgba(5,32,25,.64)';
   ctx.fillRect(0,0,width,height);
   ctx.drawImage(cutout,0,0);
   ctx.drawImage(contour,0,0);
   drawBox();
  }
  if(active==='compare'){
   const x=Math.round(width*Number(split.value)/100);
   if(x)ctx.drawImage(source,0,0,x,height,0,0,x,height);
   if(x<width)ctx.drawImage(cutout,x,0,width-x,height,x,0,width-x,height);
   $('#segCompare').style.setProperty('--position',split.value+'%');
  }
 }
 function fit(){
  if(view.hidden||!canvas.width)return;
  const ratio=Math.min((surface.clientWidth-24)/canvas.width,(surface.clientHeight-24)/canvas.height);
  frame.style.width=Math.max(1,canvas.width*ratio)+'px';
  frame.style.height=Math.max(1,canvas.height*ratio)+'px';
  meter.render();
 }
 new ResizeObserver(fit).observe(surface);

 function updateSummary(){
  const {area,width,height,box,colors,touchesEdge}=result;
  $('#segArea').textContent=number(area);
  $('#segCoverage').textContent=percent(100*area/(width*height))+tr(' dari foto',' of the photo');
  if(!area){
   hint.textContent=tr('Belum ada area hijau yang cukup luas. Naikkan sensitivitas atau coba foto daun yang lebih terang.','No green area is large enough. Increase sensitivity or try a brighter photo of the leaves.');
   return;
  }
  $('#segSize').textContent=dimensions(box);
  const shares=[colors.yellowGreen,colors.green,colors.blueGreen].map(n=>100*n/area);
  view.querySelectorAll('.segBar i').forEach((el,i)=>el.style.width=shares[i]+'%');
  view.querySelectorAll('.segLegend strong').forEach((el,i)=>el.textContent=percent(shares[i]));
  const edge=touchesEdge?tr('Seleksi menyentuh tepi foto. ','Selection touches the edge of the photo. '):'';
  hint.textContent=edge+tr('Latar hijau bisa ikut terpilih. Daun pucat atau bagian berwarna lain bisa terlewat.','Green backgrounds may be included. Pale leaves or other colors may be missed.');
 }
 function download(layer,name){
  if(!result?.area)return;
  layer.toBlob(blob=>{
   if(!blob)return toast(tr('Gagal membuat PNG. Coba lagi.','Unable to create the PNG. Try again.'));
   const link=document.createElement('a');
   link.href=URL.createObjectURL(blob);
   link.download='tiliktunas-'+name+'-'+Date.now()+'.png';
   link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  },'image/png');
 }

 function leave(){
  const {exit}=options;
  close(true);
  exit?.();
 }
 back.onclick=leave;
 $('#segRetry').onclick=begin;
 slider.oninput=changeSensitivity;
 $('#segReset').onclick=()=>{slider.value=50;changeSensitivity()};
 split.oninput=draw;
 function compareAt(event){
  const bounds=split.getBoundingClientRect();
  split.value=Math.round((event.clientX-bounds.left)*100/bounds.width);
  draw();
 }
 split.onpointerdown=event=>{
  if(split.disabled||!event.isPrimary)return;
  event.preventDefault();
  split.focus({preventScroll:true});
  split.setPointerCapture(event.pointerId);
  compareAt(event);
 };
 split.onpointermove=event=>{
  if(split.hasPointerCapture(event.pointerId))compareAt(event);
 };
 modes.forEach(btn=>btn.onclick=()=>{mode=btn.dataset.view;draw()});
 $('#segPng').onclick=()=>download(cutout,'tanpa-latar');
 $('#segMask').onclick=()=>download(binary,'masker');
 apply.onclick=()=>{
  if(apply.disabled||options.save&&!result?.area)return;
  const {done}=options;
  const summary=result;
  close(true);
  done?.(summary);
 };
 addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!view.hidden&&!dialog.open)leave();
 });
 return {open,close};
}

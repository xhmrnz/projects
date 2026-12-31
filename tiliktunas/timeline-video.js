// Capture only decoded, embedded stills. The camera, microphone and DOM are never recorded.
globalThis.FloraVideo=(()=>{
 const tr=globalThis.tr||(id=>id);
 const uiLocale=globalThis.uiLocale||(()=>'id-ID');
 const formats=['video/webm;codecs=vp8','video/webm'];
 const mime=()=>formats.find(type=>MediaRecorder.isTypeSupported(type));
 function supported(){
  try{
   return typeof MediaRecorder==='function'&&typeof HTMLCanvasElement.prototype.captureStream==='function'&&!!mime();
  }catch{return false}
 }
 const dates=new Intl.DateTimeFormat(uiLocale(),{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 const views={top:tr('Tampak atas','Overhead view'),side:tr('Tampak samping','Side view'),other:tr('Sudut lainnya','Other angle')};
 const failure=tr('Video tidak dapat dibuat. Coba lagi di tab yang aktif.','Could not create the video. Try again with this tab active.');

 function draw(ctx,img,link,index,count,demo){
  const w=960,h=626,scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
  const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
  ctx.fillStyle='#10251d';
  ctx.fillRect(0,0,w,h);
  ctx.drawImage(img,(w-iw)/2,(h-ih)/2,iw,ih);
  ctx.fillStyle='#103f30';
  ctx.fillRect(0,h,w,94);
  ctx.fillStyle='#f5fff5';
  ctx.textBaseline='middle';
  ctx.textAlign='left';
  ctx.font='700 26px DM, Arial, sans-serif';
  ctx.fillText('TilikTunas · Timelapse',30,654,310);
  ctx.font='20px DM, Arial, sans-serif';
  ctx.fillStyle='#c5e3cf';
  ctx.fillText((demo?tr('Simulasi · ','Demo · '):'')+(views[link.view]||views.other),30,686,300);
  ctx.font='700 27px DM, Arial, sans-serif';
  ctx.fillStyle='#fff';
  ctx.textAlign='center';
  ctx.fillText(dates.format(new Date(link.date+'T00:00:00Z')),480,670,262);
  ctx.textAlign='right';
  ctx.fillStyle='#c6f49c';
  ctx.fillText((index+1)+' / '+count,930,670,260);
  ctx.fillStyle='#386553';
  ctx.fillRect(0,713,w,7);
  ctx.fillStyle='#b7eb83';
  ctx.fillRect(0,713,Math.round((index+1)*w/count),7);
 }

 async function record(frames,{fps=1,signal,onProgress,demo=false}={}){
  const aborted=()=>new DOMException(tr('Ekspor video dibatalkan.','Video export canceled.'),'AbortError');
  if(signal?.aborted)throw aborted();
  if(!supported())throw Error(tr('Perekaman WebM tidak didukung browser ini.','This browser does not support WebM recording.'));
  if(![.5,1,2,4].includes(fps)||!Array.isArray(frames)||!frames.length)
   throw Error(tr('Periksa kecepatan dan foto timelapse.','Check the timelapse speed and photos.'));
  frames=frames.map(f=>{
   if(typeof f?.entry?.pic!=='string'||!f.entry.pic.startsWith('data:image/jpeg;base64,/9j/')||
      !/^\d{4}-\d{2}-\d{2}$/.test(f.link?.date)||!Number.isFinite(Date.parse(f.link.date)))
    throw Error(tr('Foto atau tanggal tidak valid untuk timelapse.','Invalid timelapse photo or date.'));
   return {pic:f.entry.pic,link:{date:f.link.date,view:f.link.view}};
  });
  const canvas=document.createElement('canvas');
  canvas.width=960;
  canvas.height=720;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error(failure);
  const total=frames.length,hold=1000/fps;
  const chunks=[];
  let stream,track,recorder,img,timer,watchdog,index=0,deadline,stopping=false,done=false;
  return new Promise((resolve,reject)=>{
   const cancel=()=>finish(aborted());
   const fail=()=>finish(Error(failure));
   const visible=()=>{
    if(document.hidden)finish(Error(tr('Ekspor dihentikan. Biarkan tab TilikTunas aktif selama ekspor.','Export stopped. Keep the TilikTunas tab active during export.')));
   };
   function finish(error){
    if(done)return;
    done=true;
    clearTimeout(timer);
    clearTimeout(watchdog);
    signal?.removeEventListener('abort',cancel);
    document.removeEventListener('visibilitychange',visible);
    if(img)img.onload=img.onerror=null;
    if(recorder){
     recorder.onstart=recorder.onstop=recorder.ondataavailable=recorder.onerror=null;
     if(recorder.state!=='inactive')try{recorder.stop()}catch{}
    }
    for(const track of stream?.getTracks()||[])track.stop();
    canvas.width=canvas.height=0;
    if(error)return reject(error);
    const file=new Blob(chunks,{type:'video/webm'});
    // A recorder that stopped before encoding its first frame can emit only a header.
    if(file.size<512)return reject(Error(failure));
    resolve(file);
   }
   function guard(){
    clearTimeout(watchdog);
    watchdog=setTimeout(fail,10000);
   }
   // Keep only the next image decoded. Never skip a late frame to catch up.
   function preload(i){
    img=new Image();
    img.onerror=()=>finish(Error(tr('Foto ke-','Photo ')+(i+1)+tr(' tidak dapat dibaca.',' could not be read.')));
    if(i===0)img.onload=start;
    img.src=frames[i].pic;
   }
   function createRecorder(){
    const manual=typeof globalThis.CanvasCaptureMediaStreamTrack?.prototype.requestFrame==='function';
    stream=canvas.captureStream(manual?0:30);
    track=stream.getVideoTracks()[0];
    recorder=new MediaRecorder(stream,{mimeType:mime(),videoBitsPerSecond:3500000});
    recorder.onerror=fail;
   }
   function start(){
    if(done)return;
    try{
     img.onload=null;
     draw(ctx,img,frames[0].link,0,total,demo);
     createRecorder();
     // A cold video encoder may take longer to start than a short timelapse.
     // Discard a warm-up recording before starting the real frame clock.
     recorder.onstart=()=>{
      clearTimeout(timer);
      try{recorder.stop()}catch{fail()}
     };
     recorder.onstop=begin;
     recorder.start();
     warm();
    }catch{fail()}
   }
   function warm(){
    if(done||recorder.state==='inactive')return;
    try{
     ctx.fillRect(0,713,1,1);
     track.requestFrame?.();
     timer=setTimeout(warm,100);
    }catch{fail()}
   }
   function begin(){
    if(done)return;
    try{
     // Use a fresh track so queued warm-up frames cannot lengthen the video.
     recorder.onstart=recorder.onstop=recorder.onerror=null;
     track.stop();
     createRecorder();
     recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
     recorder.onstop=()=>stopping?finish():fail();
     recorder.start();
     deadline=performance.now();
     show();
    }catch{fail()}
   }
   function show(){
    guard();
    draw(ctx,img,frames[index].link,index,total,demo);
    track.requestFrame?.();
    if(index+1<total)preload(index+1);
    deadline=Math.max(deadline,performance.now()-hold/4)+hold;
    timer=setTimeout(tick,50);
   }
   function tick(){
    if(done)return;
    try{
     const remaining=deadline-performance.now();
     if(remaining>1){
      // A completely static canvas may emit no timestamps. Refresh a pixel of
      // the progress line so even the last still lasts for its entire interval.
      ctx.fillRect(0,713,1,1);
      track.requestFrame?.();
      timer=setTimeout(tick,Math.min(50,remaining));
      return;
     }
     if(index+1<total&&(!img.complete||!img.naturalWidth)){
      timer=setTimeout(tick,25);
      return;
     }
     index++;
     onProgress?.(index,total);
     if(done)return;
     if(index===total){
      stopping=true;
      recorder.stop();
     }else show();
    }catch{fail()}
   }
   try{
    signal?.addEventListener('abort',cancel,{once:true});
    document.addEventListener('visibilitychange',visible);
    visible();
    if(!done){guard();preload(0)}
   }catch{fail()}
  });
 }
 return Object.freeze({supported,record});
})();

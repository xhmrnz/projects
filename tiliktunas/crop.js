// Use image coordinates for the selection, regardless of screen size.
function openCrop(image, done) {
 const w=image.naturalWidth, h=image.naturalHeight;
 modal('<h2>'+tr('Potong foto','Crop photo')+'</h2><p>'+tr('Tarik kotak pada foto untuk memilih area. Kamu juga bisa mengatur batasnya di bawah.','Drag a box on the photo to select an area, or adjust the edges below.')+'</p><canvas id="cut"></canvas><div class="bounds"></div><p id="dims"></p>'+button('applyCrop',tr('Gunakan potongan','Apply crop'),'Check','primary'));
 const canvas=$('#cut');
 canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d');
 const inputs=[tr('Kiri','Left'),tr('Atas','Top'),tr('Kanan','Right'),tr('Bawah','Bottom')].map((name,i)=>{
  const label=document.createElement('label');
  label.textContent=name;
  const input=document.createElement('input');
  input.type='range'; input.min=0; input.max=i%2?h:w; input.value=i<2?0:input.max;
  input.oninput=paint;label.append(input);$('.bounds').append(label);
  return input;
 });
 function coords(){return inputs.map(t=>+t.value)}
 function paint(){
  const [x,y,r,b]=coords(),dx=r-x,dy=b-y;
  const valid=dx>0&&dy>0;
  ctx.drawImage(image,0,0);
  ctx.fillStyle='#03190f99';ctx.fillRect(0,0,w,h);
  if(valid){
   ctx.drawImage(image,x,y,dx,dy,x,y,dx,dy);
   ctx.lineWidth=Math.max(w,h)/150;ctx.strokeStyle='#c8ff8f';ctx.strokeRect(x,y,dx,dy)
  }
  $('#applyCrop').disabled=!valid;
  $('#dims').textContent=valid?dx+' × '+dy+tr(' piksel',' pixels'):tr('Pilih area yang lebih luas.','Select a larger area.');
 }
 function locationOf(e){
  const box=canvas.getBoundingClientRect();
  return [(e.clientX-box.left)*w/box.width,(e.clientY-box.top)*h/box.height]
 }
 let anchor;
 canvas.onpointerdown=e=>{anchor=locationOf(e);canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{
  if(!anchor)return;
  const [x,y]=locationOf(e),[a,b]=anchor;
  [Math.min(a,x),Math.min(b,y),Math.max(a,x),Math.max(b,y)].forEach((v,i)=>inputs[i].value=Math.round(v));
  paint()
 };
 canvas.onpointerup=canvas.onpointercancel=()=>anchor=null;
 on('applyCrop',()=>{
  const [x,y,r,b]=coords(), cropped=document.createElement('canvas');
  cropped.width=r-x;cropped.height=b-y;
  cropped.getContext('2d').drawImage(image,-x,-y);
  dialog.close();
  done(cropped.toDataURL('image/jpeg',.94))
 });
 paint();
}

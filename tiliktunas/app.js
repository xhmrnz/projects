const $=selector=>document.querySelector(selector);
const stage=$('#stage'),img=$('#preview'),video=$('video'),panel=$('#panel'),file=$('#file'),dialog=$('dialog'),cloud=$('#cloud');
const mask=$('#mask'),highlight=$('#highlight'),depth=$('#depth'),caption=$('#caption');
const assets=window.inlineAssets||{};
const asset=name=>assets[name]||name;
$('#skipMain').onclick=()=>$('#mainContent').focus();
const samples=[
 {name:'Monstera',latin:'Monstera deliciosa',family:'Araceae'},
 {name:'Selada',latin:'Lactuca sativa',family:'Asteraceae'},
 {name:'Tomat',latin:'Solanum lycopersicum',family:'Solanaceae'}
];
// Localize only generated labels. Keep stored scan types, user input and species matches intact.
function scanType(type){
 return type==='Contoh'?tr('Contoh','Example'):type==='Lokal'?tr('Lokal','Local'):type;
}
function sampleDisplay(sample){
 if(sample.name==='Selada')return {...sample,name:tr('Selada','Lettuce')};
 if(sample.name==='Tomat')return {...sample,name:tr('Tomat','Tomato')};
 return sample;
}
function scanDisplay(entry){
 const first=entry.results[0];
 if(entry.type==='Contoh')return sampleDisplay(first);
 if(entry.type==='Lokal'&&first.name==='Analisis warna'&&first.latin==='Foto pribadi'){
  return {...first,name:tr('Analisis warna','Color analysis'),latin:tr('Foto pribadi','Personal photo')};
 }
 return entry.type==='Pl@ntNet'?localPlant(first):first;
}
// Resolve names when displayed, so older scans benefit too. Stored records stay unchanged.
function localPlant(item){
 const [name,...others]=document.documentElement.lang==='id'?FloraNames.lookup(item.latin):[];
 return name?{...item,name,others}:item;
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const button=(id,label,i,cls='')=>'<button class="'+cls+'" id="'+id+'">'+(icons[i]||'')+label+'</button>';
const row=(label,value)=>'<div class="row"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
// Show the scientific name once, under the common name when there is one.
function candidateRow(item){
 const {name,latin,score}=localPlant(item);
 const label=name===latin?'<i>'+esc(latin)+'</i>':esc(name)+'<small><i>'+esc(latin)+'</i></small>';
 return '<div class="row candidate"><span>'+label+'</span><strong>'+percent(score*100)+'</strong></div>';
}
const on=(id,handler)=>$('#'+id).onclick=handler;
const percent=value=>Number(value).toLocaleString(uiLocale(),{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
document.querySelectorAll('[data-i]').forEach(el=>el.insertAdjacentHTML('afterbegin',icons[el.dataset.i]));

let generation=0,stream,release,request,timer,thumbnail=false,facing='environment';
const library=createLibrary();
const trials=createTrials(library);
const garden=createGarden(library);
const segmentation=createSegmentation();
// The static website has no server. It calls Pl@ntNet directly when the build includes a key.
const web=window.tilikWeb===true,webKey=web&&window.tilikPlantKey||'';
const api={ready:!!webKey,local:web};
const statusReady=checkServer();

function toast(text){
 clearTimeout(timer);
 $('#toast').textContent=text;
 $('#toast').hidden=false;
 timer=setTimeout(()=>$('#toast').hidden=true,5500);
}
function modal(html){
 $('#details').innerHTML=html;
 $('#details h2').id='dialog-title';
 dialog.showModal();
 dialog.scrollTop=0;
}
$('.close').onclick=()=>dialog.close();

async function checkServer(){
 if(!web&&!window.inlineAssets&&location.protocol!=='file:'){
  try{
   const res=await fetch('/api/status',{signal:AbortSignal.timeout(4000),cache:'no-store'});
   if(!res.ok)throw Error();
   const info=await res.json();
   api.ready=info.ready===true;
   api.local=info.local===true;
  }catch{api.offline=true}
 }
 updateMode();
 if(api.ready&&!$('#scanner').hidden&&$('#camera')&&!$('#quick'))home();
}
function updateMode(){
 const mode=$('#mode');
 const label=api.problem||(!api.ready?tr('Mode lokal','Local mode'):api.verified?tr('Pl@ntNet terhubung','Pl@ntNet connected'):web?tr('Siap mengenali','Ready to identify'):tr('Kunci Pl@ntNet terpasang','Pl@ntNet key configured'));
 mode.innerHTML=icons[api.problem?'Info':'Leaf']+esc(label);
 mode.hidden=$('#scanner').hidden;
}
function modeText(){
 if(web&&!webKey)return tr('Foto, riwayat dan catatan kebun diproses dan disimpan di browser ini, tidak dikirim ke server. Pengenalan spesies otomatis belum tersedia di versi web.','Photos, history, and garden records are processed and stored in this browser. They stay on your device. Automatic species identification is unavailable on this website.');
 if(api.problem)return api.problem+tr('. Analisis warna tetap tersedia di perangkat ini.','. You can still analyze colors on this device.');
 if(api.offline)return tr('Status server belum bisa diperiksa. Muat ulang untuk mencoba lagi.','Unable to check server status. Reload the page to try again.');
 if(!api.ready)return tr('Analisis warna, segmentasi dan contoh tersedia di perangkat ini. Untuk mengenali spesies, isi PLANTNET_API_KEY di .env, mulai ulang server TilikTunas dan buka aplikasi melalui server.','Color analysis, segmentation, and samples work on this device. To identify species, set PLANTNET_API_KEY in .env, restart the TilikTunas server, and open the app through that server.');
 if(web)return tr('Pilih Kenali tanaman, lalu foto satu daun atau bunga. Foto itu dikirim ke Pl@ntNet untuk dicari jenisnya. Riwayat dan catatan kebun tetap di browser ini.','Choose Identify plant, then photograph one leaf or flower. That photo is sent to Pl@ntNet to find the species. History and garden records stay in this browser.');
 return api.verified?tr('Pl@ntNet berhasil mengembalikan kandidat untuk foto sebelumnya.','Pl@ntNet returned matches for the previous photo.'):tr('Kunci API terpasang. Server baru memeriksa kunci dan kuota saat kamu memilih identifikasi.','API key configured. The server checks your key and quota when you choose to identify a plant.');
}
on('mode',()=>modal('<h2>'+tr('Mode pemindaian','Scan mode')+'</h2><p>'+modeText()+'</p>'+(web?'':'<p>'+tr('Foto hanya dikirim ke Pl@ntNet jika kamu memilih Kenali tanaman. Nama ilmiah bisa diteruskan ke GBIF.','Your photo is sent to Pl@ntNet only when you choose Identify plant. The scientific name may be sent to GBIF.')+'</p>')));
// Three steps cover everyday use. Measuring and analysis stay available below them.
on('guide',()=>modal('<h2>'+tr('Cara memakai TilikTunas','How to use TilikTunas')+'</h2><ol class="steps">'+[
  [tr('Foto tanaman','Photograph a plant'),(api.ready?tr('Pilih Kenali tanaman. ','Choose Identify plant. '):'')+tr('Foto satu daun atau bunga dari dekat, di tempat yang terang.','Take a close photo of one leaf or flower in good light.')],
  [tr('Lihat hasilnya','Check the result'),api.ready?tr('Nama tanaman langsung muncul. Jika tertulis Belum yakin, foto lagi daun atau bunga yang lain.','The plant name appears right away. If it says Not sure yet, photograph another leaf or flower.'):modeText()],
  [tr('Rawat di Kebun','Care for it in Garden'),tr('Tambahkan tanaman ke Kebun dan isi jadwal siram. Tekan Sudah disiram setiap selesai menyiram.','Add the plant to Garden and set how often to water it. Press Watered each time you water.')]
 ].map(([title,text])=>'<li><b>'+title+'</b><span>'+text+'</span></li>').join('')+'</ol>'+
 (api.ready?'<p class="note">'+tr('Foto dikirim ke Pl@ntNet hanya saat kamu memilih Kenali tanaman. Riwayat dan Kebun tersimpan di browser ini.','Photos are sent to Pl@ntNet only when you choose Identify plant. History and Garden stay in this browser.')+'</p>':'')+
 '<details class="more"><summary>'+tr('Panduan lengkap dan pengukuran','Full guide and measuring')+'</summary>'+
 '<h3>'+tr('Pilih satu tanaman','Choose one plant')+'</h3><p>'+tr('Ambil foto daun atau bunga yang tajam dalam cahaya alami. Hindari latar ramai. Kamera memerlukan HTTPS atau localhost.','Take a sharp photo of a leaf or flower in natural light. Avoid busy backgrounds. The camera requires HTTPS or localhost.')+'</p>'+
 '<h3>'+tr('Tinjau gambar','Review the image')+'</h3><p>'+tr('Potong foto untuk membuang latar yang mengganggu. Sorot hijau memperlihatkan warna yang ikut dihitung, termasuk latar. Warna saja tidak menentukan kesehatan tanaman.','Crop the photo to remove distractions. Highlight green shows which colors are counted, including the background. Color alone cannot determine plant health.')+'</p>'+
 '<p>'+tr('Segmentasi memilih area hijau secara lokal. Sesuaikan sensitivitas, periksa kontur, lalu unduh PNG transparan atau masker hitam putih. Luas dalam px² menghitung piksel terpilih pada resolusi analisis. Persentase tiap warna dihitung dari area itu.','Segmentation selects green areas on your device. Adjust sensitivity and check the outline, then download a transparent PNG or a black-and-white mask. Area in px² counts selected pixels at the analysis resolution. Each color percentage is a share of that area.')+'</p>'+
 '<p>'+tr('Visual 3D memperkirakan bentuk dari satu foto. Geser untuk memutar. Sisi yang tidak terlihat di foto hanya ilustrasi.','The 3D view estimates a shape from a single photo. Drag to rotate. Sides the photo does not show are for illustration only.')+'</p>'+
 '<h3>'+tr('Ukur tanaman','Measure a plant')+'</h3><p>'+tr('Pilih Ukur tanaman setelah mengunggah foto. Letakkan satu marker TilikTunas atau penggaris setinggi tajuk, lalu potret tegak lurus dari atas. Cetak marker pada skala 100% dan periksa panjang sisi hitam dengan penggaris. Masukkan panjang aktual. Tanpa marker, pilih Dua titik dan tandai kedua ujung acuan.','Select Measure plant after uploading a photo. Place one TilikTunas marker or a ruler at canopy height and take a photo from directly above. Print the marker at 100% scale and measure the side of the black square with a ruler. Enter its actual length. Without a marker, choose Two points and mark both ends of the reference.')+'</p>'+
 '<p>'+tr('Lebar dan panjang mengikuti sumbu marker atau sumbu foto untuk metode manual. Luas dihitung dari proyeksi area hijau pada bidang acuan. Untuk tinggi, gunakan Penggaris pada foto samping dengan acuan sebidang dari pangkal sampai pucuk.','Width and length follow the marker axes or, for manual calibration, the photo axes. Area is the projection of the green region onto the reference plane. For height, use the Ruler in a side view with the reference in the same plane as the plant from base to tip.')+'</p>'+
 '<a id="guideMarker" href="'+asset('Marker-TilikTunas.pdf')+'" download="Marker-TilikTunas.pdf">'+tr('Unduh marker TilikTunas 5 cm (PDF)','Download the 5 cm TilikTunas marker (PDF)')+'</a>'+
 '<h3>'+tr('Kenali tanaman','Identify a plant')+'</h3><p>'+modeText()+'</p>'+(web?'':'<p>'+tr('Saat kamu memilih identifikasi, foto dikirim ke Pl@ntNet. Nama ilmiah bisa diteruskan ke GBIF. Periksa kembali kandidat yang muncul.','When you request identification, your photo is sent to Pl@ntNet. The scientific name may be sent to GBIF. Review the suggested matches carefully.')+'</p>')+
 '<h3>'+tr('Validasi ukuran','Validate measurements')+'</h3><p>'+tr('Simpan analisis dalam cm. Di Alat lanjutan → Validasi ukuran, buka foto dan masukkan hasil penggaris asli pada arah yang sama. Beri ID tanaman yang sama saat mengulang foto. Gunakan filter untuk membandingkan sudut dan ukuran yang sejenis. Unduh angka dalam CSV atau cadangkan seluruh riwayat lewat menu Riwayat.','Save your analysis in cm. In Advanced tools → Check measurements, open a photo and enter the ruler measurement taken in the same direction. Use the same plant ID for repeated photos. Filter by angle and measurement type to compare similar observations. Download a CSV or back up all scans in History.')+'</p>'+
 '<h3>'+tr('Kebun digital','Your digital garden')+'</h3><p>'+tr('Tambah tanaman di Kebun, lalu tautkan foto dari Riwayat dengan tanggal pengamatan. Gunakan foto atas untuk lebar, panjang dan luas. Untuk tinggi, pilih foto samping dan tandai jarak pangkal ke pucuk. Jadwal penyiraman dan pemupukan akan ditampilkan di Kebun sesuai interval yang kamu isi.','Add a plant to Garden. Link photos from History and enter their observation dates. Use overhead photos for width, length, and area. For height, choose a side view and mark the distance from base to tip. Watering and feeding schedules appear in Garden based on the intervals you set.')+'</p>'+
 '<h3>'+tr('Perubahan dari foto','Track changes in photos')+'</h3><p>'+tr('Di profil tanaman, buka Timelapse untuk memutar dua foto atau lebih, atau pilih Bandingkan foto untuk meninjau dua tanggal dengan sudut yang sama. Pertahankan posisi kamera dan arah acuan. Grafik memberi tanda jika laju pertumbuhan terukur melambat. Periksa kembali foto dan kalibrasi sebelum mengambil kesimpulan.','In the plant profile, open Timelapse to play two or more photos, or select Compare photos to review two dates from the same angle. Keep the camera position and reference orientation consistent. The chart flags a slowdown in measured growth. Check the photos and calibration before drawing conclusions.')+'</p>'+
 '<h3>'+tr('Berat dan panen','Weight and harvest')+'</h3><p>'+tr('Di profil tanaman, pilih Catat berat. Masukkan hasil timbangan dalam gram dan pilih foto atas dari tanggal yang sama. Gunakan Panen akhir setelah panen terakhir untuk menghentikan pengingat. Tinjau data atau ekspor CSV lewat Alat lanjutan → Dataset berat.','In the plant profile, select Record weight. Enter the weight in grams and choose an overhead photo from the same day. Select Final harvest after the last harvest to stop reminders. Review data or export a CSV in Advanced tools → Weight dataset.')+'</p>'+
 '<h3>'+tr('Estimasi berat','Weight estimate')+'</h3><p>'+tr('Buka Alat lanjutan → Estimasi berat. Pilih satu spesies dan bagian tanaman yang sama dari sedikitnya lima tanaman berbeda. Pilih Latih model untuk menguji regresi linear. Gunakan luas foto atas yang terkalibrasi dalam rentang latih. Estimasi bersifat percobaan dan tidak masuk ke catatan timbangan.','Open Advanced tools → Weight estimate. Choose one species and the same plant part from at least five distinct plants. Select Train model to test linear regression. Use a calibrated overhead area within the training range. Estimates are experimental and kept separate from measured weights.')+'</p>'+
 '<h3>'+tr('Proyeksi panen','Harvest forecast')+'</h3><p>'+tr('Gunakan lima tanggal foto atas dengan metode kalibrasi yang sama. Di profil tanaman, tetapkan target luas atau berat. Proyeksi menunjukkan kapan target mungkin tercapai. Periksa ukuran dan kondisi sebenarnya sebelum panen.','Use overhead photos from five dates with the same calibration method. In the plant profile, set an area or weight target. The forecast shows when you might reach it. Check the actual size and condition of the plant before harvesting.')+'</p>'+
 '<h3>'+tr('Riwayat pribadi','Private history')+'</h3><p>'+tr('Hasil dan pratinjau kecil disimpan di browser ini. Buka Riwayat untuk mencari hasil, mengekspor cadangan atau mengimpor kembali file JSON. Simpan cadangan di tempat pribadi.','Results and thumbnails are stored in this browser. Open History to search results, export a backup, or import a JSON file. Keep backups in a private location.')+'</p>'+
 '<a href="https://my.plantnet.org/" rel="noopener" target="_blank">'+tr('Pl@ntNet · layanan identifikasi','Pl@ntNet · Identification service')+'</a>'+
 tr('<br><a href="https://www.inaturalist.org/taxa" rel="noopener" target="_blank">iNaturalist · sumber nama Indonesia</a>','')+'</details>'));

// A view owns its streams, animation and pending request until the next navigation.
function photoView(){
 release?.();
 release=null;
 cloud.hidden=mask.hidden=true;
 stage.classList.remove('spatial','highlighted');
 highlight.setAttribute('aria-pressed','false');
 caption.textContent=stage.dataset.caption||'';
 depth.innerHTML=icons.Box+tr('Visual 3D','3D view');
}
function stop(){
 segmentation.close();
 generation++;
 request?.abort();
 request=null;
 photoView();
 highlight.hidden=true;
 mask.width=mask.height=0;
 stage.classList.remove('live');
 stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});
 stream=null;
 video.srcObject=null;
 video.hidden=true;
 img.hidden=false;
 depth.hidden=false;
}
function tag(text,description=''){
 $('#tag span').textContent=text;
 stage.dataset.caption=caption.textContent=description;
}
on('depth',async()=>{
 if(release)return photoView();
 const id=generation;
 await statusReady;
 if(id!==generation||$('#scanner').hidden||release||!img.complete||!img.naturalWidth||img.hidden)return;
 photoView();
 cloud.hidden=false;
 stage.classList.add('spatial');
 caption.textContent=tr('Menyiapkan visual…','Preparing 3D view…');
 release=mountCloud(cloud,img,api.local,()=>{caption.textContent=tr('Geser untuk memutar','Drag to rotate')});
 depth.innerHTML=icons.Image+tr('Foto 2D','2D photo');
});
on('highlight',()=>{
 if(!mask.hidden)return photoView();
 if(!img.complete||!img.naturalWidth)return toast(tr('Tunggu sampai foto terlihat.','Wait for the photo to appear.'));
 photoView();
 const sample=pixels(img,170,true);
 mask.width=sample.mask.width;
 mask.height=sample.mask.height;
 mask.getContext('2d').putImageData(sample.mask,0,0);
 mask.hidden=false;
 highlight.setAttribute('aria-pressed','true');
 stage.classList.add('highlighted');
 caption.textContent=percent(sample.green)+(thumbnail?tr(' hijau pada pratinjau',' green in the preview'):tr(' hijau pada gambar ini',' green in this image'));
});
function enlarge(toggle){
 stage.classList.toggle('full',toggle);
 $('#expand').innerHTML=toggle?icons.X:icons.Maximize2;
 $('#expand').title=toggle?tr('Tutup layar penuh','Exit full screen'):tr('Perbesar tampilan','Full screen');
 $('#expand').setAttribute('aria-label',$('#expand').title);
}
on('expand',()=>enlarge(!stage.classList.contains('full')));
addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open)enlarge(false)});

function home(){
 stop();
 enlarge(false);
 stage.classList.remove('photo');
 img.src=asset('plant.webp');
 img.alt=tr('Contoh tanaman Monstera','Sample Monstera plant');
 tag(tr('Pratinjau','Preview'),'Monstera deliciosa');
 panel.innerHTML='<h2>'+tr('Mulai pemindaian','Start scanning')+'</h2><p>'+(api.ready?tr('Foto tanaman untuk tahu jenisnya.','Take a photo to find out what plant it is.'):tr('Pilih sumber gambar tanamanmu.','Choose a source for your plant photo.'))+'</p>'+
  (api.ready?button('quick',tr('Kenali tanaman','Identify plant'),'ScanLine','primary')+button('camera',tr('Foto saja','Photo only'),'Camera'):
   button('camera',tr('Buka kamera','Open camera'),'Camera','primary'))+'<div class="or">'+tr('atau','or')+'</div>'+
  button('upload','<span>'+tr('Unggah gambar','Upload image')+'</span><small>'+(touchOnly?tr('Pilih foto dari galeri','Choose a photo from your gallery'):tr('Tarik file ke sini atau klik untuk memilih','Drop a file here or click to browse'))+'</small><small>'+tr('JPG, PNG, WebP · Maks. 10 MB','JPG, PNG, WebP · Max. 10 MB')+'</small>','CloudUpload','drop')+
  (touchOnly?'':button('screen',tr('Tangkap layar','Capture screen'),'MonitorUp'));
 if(api.ready)on('quick',()=>live(false,true));
 on('camera',()=>live(false));
 if(!touchOnly)on('screen',()=>live(true));
 on('upload',()=>file.click());
 const drop=$('#upload');
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};
 drop.ondragleave=()=>drop.classList.remove('over');
 drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');read(e.dataTransfer.files[0])};
}
// Demos use the scanner picture. Closing one leads back to the list of tools.
function demo(config){
 history.pushState(null,'','#scan');
 route();
 segmentation.open({...config,exit:()=>location.hash='#tools'});
}
on('demoMeasure',()=>demo({
 title:tr('Simulasi tampak atas · Acuan 5 cm','Overhead demo · 5 cm reference'),simulation:true,measure:true,
 icon:'ImageUp',label:tr('Coba foto sendiri','Try your own photo'),done:()=>file.click()
}));
on('demoSegment',()=>demo({
 title:tr('Monstera · Contoh bawaan','Monstera · Sample photo'),icon:'ImageUp',label:tr('Coba foto sendiri','Try your own photo'),
 done:()=>file.click()
}));
function cancel(){return button('cancel',tr('Kembali','Back'),'RotateCcw')}
// With quick, the captured photo goes straight to identification.
async function live(screen,quick=false){
 stop();
 const id=generation;
 panel.innerHTML='<h2>'+tr('Menunggu izin…','Waiting for permission…')+'</h2><p>'+tr('Izinkan akses di browser untuk melanjutkan.','Allow access in your browser to continue.')+'</p>'+cancel();
 on('cancel',home);
 try{
  if(!navigator.mediaDevices?.[screen?'getDisplayMedia':'getUserMedia'])throw new DOMException('','NotSupportedError');
  const next=await (screen?navigator.mediaDevices.getDisplayMedia({video:true,audio:false}):
   navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing},width:{ideal:1920}},audio:false}));
  if(generation!==id){next.getTracks().forEach(t=>t.stop());return}
  stream=next;
  video.srcObject=stream;
  video.hidden=false;
  img.hidden=depth.hidden=true;
  stage.classList.add('photo','live');
  tag(screen?tr('Layar aktif','Sharing screen'):tr('Kamera aktif','Camera on'));
  stage.scrollIntoView({block:'nearest'});
  stream.getVideoTracks()[0].onended=()=>{if(id===generation)home()};
  panel.innerHTML='<h2>'+(quick?tr('Kenali tanaman','Identify plant'):tr('Ambil gambar','Capture image'))+'</h2><p>'+
   (quick?tr('Dekatkan ke satu daun atau bunga. Foto dikirim ke Pl@ntNet.','Move close to one leaf or flower. The photo is sent to Pl@ntNet.'):tr('Pastikan hanya satu tanaman yang menjadi fokus.','Keep just one plant in focus.'))+'</p>'+
   button('snap',tr('Ambil foto','Take photo'),'Camera','primary')+(screen?'':button('flip',tr('Ganti kamera','Switch camera'),'SwitchCamera'))+cancel();
  $('#snap').scrollIntoView({block:'nearest'});
  on('cancel',home);
  if(!screen)on('flip',()=>{facing=facing==='user'?'environment':'user';live(false,quick)});
  on('snap',()=>{
   if(!video.videoWidth||video.readyState<2)return toast(tr('Tunggu sampai gambar terlihat.','Wait for the image to appear.'));
   const photo=scale(video,1920);
   review(photo,photo,quick);
  });
 }catch(e){
  if(generation!==id)return;
  home();
  const messages={
   NotSupportedError:tr('Fitur tidak tersedia. Gunakan HTTPS atau localhost di browser yang mendukung.','This feature is unavailable. Use HTTPS or localhost in a supported browser.'),
   NotAllowedError:screen?tr('Berbagi layar dibatalkan atau diblokir.','Screen sharing was canceled or blocked.'):tr('Akses kamera ditolak. Periksa izin situs atau unggah gambar.','Camera access denied. Check site permissions or upload an image.'),
   NotFoundError:tr('Sumber video tidak ditemukan. Coba unggah foto.','No video source found. Try uploading a photo.'),
   NotReadableError:tr('Sumber video tidak dapat dibuka. Periksa aplikasi lain yang sedang menggunakannya.','Unable to open the video source. Check whether another app is using it.'),
   AbortError:tr('Pengambilan gambar dibatalkan.','Capture canceled.')
  };
  toast(messages[e.name]||tr('Akses tidak tersedia. Periksa izin browser atau unggah gambar.','Access unavailable. Check browser permissions or upload an image.'));
 }
}

function scale(el,max){
 const w=el.videoWidth||el.naturalWidth||el.width,h=el.videoHeight||el.naturalHeight||el.height;
 const canvas=document.createElement('canvas'),k=Math.min(1,max/Math.max(w,h));
 canvas.width=Math.max(1,Math.round(w*k));
 canvas.height=Math.max(1,Math.round(h*k));
 canvas.getContext('2d').drawImage(el,0,0,canvas.width,canvas.height);
 return canvas.toDataURL('image/jpeg',max>600 ? .9 : .8);
}
file.onchange=()=>{read(file.files[0]);file.value=''};
async function read(f){
 if(!f)return;
 if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>10485760)return toast(tr('Gunakan JPG, PNG, atau WebP hingga 10 MB.','Use a JPG, PNG, or WebP image up to 10 MB.'));
 stop();
 const id=generation,photo=new Image();
 photo.src=URL.createObjectURL(f);
 try{
  await photo.decode();
  if(id===generation)review(scale(photo,1920));
 }catch{if(id===generation){home();toast(tr('Gambar rusak atau tidak bisa dibuka.','The image is damaged or could not be opened.'))}}
 finally{URL.revokeObjectURL(photo.src)}
}
async function prepare(src,label){
 stop();
 enlarge(false);
 const id=generation;
 stage.classList.add('photo');
 panel.innerHTML='<p role="status">'+tr('Memproses gambar…','Processing image…')+'</p>';
 thumbnail=false;
 img.src=src;
 img.alt=label;
 tag(label);
 try{
  await Promise.all([img.decode(),statusReady]);
  if(id!==generation)return;
  highlight.hidden=false;
  return pixels(img).green;
 }catch{
  if(id===generation){home();toast(tr('Gambar tidak bisa dibuka. Coba foto lain.','Unable to open the image. Try another photo.'))}
 }
}

function analysisButtons(preview=false){
 return '<div class="analysisButtons">'+button('segment',preview?tr('Segmentasi pratinjau','Segment preview'):tr('Segmentasi','Segmentation'),'ScanSearch','segmentAction')+
  button('measureEntry',preview?tr('Ukur pratinjau','Measure preview'):tr('Ukur tanaman','Measure plant'),'Focus','segmentAction')+'</div>';
}
function measurementInfo(measurement){
 if(!measurement)return '';
 const {method,cm,widthCm,lengthCm,ruler,validation}=measurement;
 const axisName={width:tr('Lebar','Width'),length:tr('Panjang','Length'),ruler:tr('Jarak','Distance')};
 return row(tr('Acuan ','Reference · ')+(method==='manual'?tr('dua titik','two points'):'ArUco'),physicalValue(cm))+
  row(tr('Lebar × panjang','Width × length'),physicalValue(widthCm)+' × '+physicalValue(lengthCm))+
  (ruler?row(tr('Penggaris','Ruler'),physicalValue(ruler.distanceCm)):'')+
  (validation?row(tr(axisName[validation.axis]+' aktual','Actual '+axisName[validation.axis].toLowerCase()),physicalValue(validation.actualCm))+row(tr('Selisih absolut','Absolute error'),measurementDifference(measurement)):'');
}
function segmentInfo(summary){
 if(!summary)return '';
 const {area,width,height,box,measurement}=summary;
 const {yellowGreen,green,blueGreen}=summary.colors;
 const share=count=>percent(100*count/area);
 const label=measurement?tr('Estimasi luas · ','Estimated area · ')+physicalValue(measurement.areaCm2,'cm²'):tr('Area terpilih · ','Selected area · ')+area.toLocaleString(uiLocale())+' px²';
 return '<details class="segSaved"><summary>'+esc(label)+
  '<small>'+tr('Kotak ','Box ')+box.width+' × '+box.height+tr(' px pada gambar ',' px in an image of ')+width+' × '+height+' px</small></summary>'+
  measurementInfo(measurement)+(measurement?row(tr('Area terpilih','Selected area'),area.toLocaleString(uiLocale())+' px²'):'')+
  row(tr('Sensitivitas warna','Color sensitivity'),summary.sensitivity)+row(tr('Hijau kekuningan','Yellow-green'),share(yellowGreen))+
  row(tr('Hijau','Green'),share(green))+row(tr('Hijau kebiruan','Blue-green'),share(blueGreen))+'</details>';
}
// Measuring tools and technical figures, folded until someone needs them.
function more(body,open){
 return '<details class="more" id="more"'+(open?' open':'')+'><summary>'+tr('Ukur tanaman dan detail lain','Measure plant and more details')+'</summary>'+body+'</details>';
}
async function review(data,original=data,quick=false){
 let attached;
 const green=await prepare(data,tr('Foto dipilih','Selected photo'));
 if(green===undefined)return;
 const facts=row(tr('Resolusi','Resolution'),img.naturalWidth+' × '+img.naturalHeight)+row(tr('Piksel hijau','Green pixels'),percent(green))+
  '<div id="segAttached"></div>'+analysisButtons();
 const edits='<div class="actions">'+button('crop',tr('Potong foto','Crop photo'),'Focus')+(original!==data?button('undo',tr('Foto awal','Original photo'),'RotateCcw'):'')+'</div>';
 const error='<p id="scanError" class="warning" role="alert" hidden></p>';
 panel.innerHTML='<h2>'+tr('Tinjau gambar','Review image')+'</h2>'+(api.ready?
  '<p>'+tr('Pastikan daun atau bunga terlihat jelas.','Make sure the leaf or flower is clear.')+'</p>'+error+
  button('identify',tr('Kenali tanaman','Identify plant'),'ScanLine','primary')+edits+
  '<p class="note">'+tr('Identifikasi akan mengirim foto ini ke Pl@ntNet. Nama ilmiah dapat diteruskan ke GBIF.','Identification sends this photo to Pl@ntNet. The scientific name may also be sent to GBIF.')+'</p>'+
  more(facts+button('local',tr('Simpan analisis warna','Save color analysis'),'Bookmark'),garden.targeted()):
  facts+edits+'<p class="note">'+tr('Segmentasi dan analisis warna diproses di perangkat ini.','Segmentation and color analysis run on this device.')+(web?'':tr(' Buka Panduan untuk mengaktifkan identifikasi spesies.',' Open the guide to enable species identification.'))+'</p>'+error+
  button('local',tr('Simpan analisis warna','Save color analysis'),'Bookmark','primary'))+cancel();
 if(api.ready&&smallScreen.matches)stage.scrollIntoView({block:'start'});
 const analyze=measure=>segmentation.open({
  measure,previous:attached?.measurement,
  title:tr('Foto pribadi · Sebelum disimpan','Your photo · Unsaved'),label:tr('Gunakan hasil','Use result'),icon:'Check',save:true,initial:attached?.sensitivity,
  done:summary=>{
   attached=summary;
   $('#segAttached').innerHTML=segmentInfo(summary);
   $('#segment').innerHTML=icons.ScanSearch+tr('Segmentasi','Segmentation');
   $('#local').innerHTML=icons.Bookmark+tr('Simpan analisis','Save analysis');
   toast(tr('Analisis siap disimpan. Memotong foto akan menghapus hasil sementara.','Ready to save. Cropping the photo will discard the current analysis.'));
  }
 });
 on('segment',()=>analyze(false));
 on('measureEntry',()=>analyze(true));
 on('crop',()=>openCrop(img,cropped=>review(cropped,original)));
 if(original!==data)on('undo',()=>review(original));
 on('cancel',home);
 on('local',()=>add([{name:'Analisis warna',latin:'Foto pribadi'}],green,'Lokal',undefined,attached));
 if(api.ready)on('identify',()=>identify(data,green,attached));
 if(quick&&api.ready)identify(data,green);
}

async function identify(source,green,segment){
 if(request)return;
 const id=generation;
 const controller=request=new AbortController();
 const signal=controller.signal;
 let timedOut=false;
 const timeout=setTimeout(()=>{timedOut=true;controller.abort()},34000);
 const btn=$('#identify'),error=$('#scanError');
 const controls=panel.querySelectorAll('button:not(#cancel)');
 function busy(active){
  controls.forEach(el=>el.disabled=active);
  btn.innerHTML=active?tr('Mengenali…','Identifying…'):icons.ScanLine+tr('Kenali tanaman','Identify plant');
  $('#cancel').innerHTML=icons.RotateCcw+(active?tr('Batalkan','Cancel'):tr('Kembali','Back'));
  on('cancel',active?()=>controller.abort():home);
 }
 error.hidden=true;
 busy(true);
 try{
  const body=await (await fetch(source,{signal})).blob();
  signal.throwIfAborted();
  let data;
  if(webKey){
   const answer=await FloraPlantNet.identify({key:webKey,photo:body,lang:document.documentElement.lang,signal});
   data=answer.results||{code:answer.code,error:tr(answer.id,answer.en)};
  }else{
   const res=await fetch('/api/identify',{method:'POST',body,headers:{'X-Flora':'scan','Accept-Language':uiLocale()},signal});
   data=await res.json();
  }
  if(id!==generation)return;
  signal.throwIfAborted();
  if(!Array.isArray(data)||!data.length){
   api.problem=({KEY_MISSING:tr('Kunci belum terpasang','No API key configured'),KEY_REJECTED:tr('Kunci ditolak','API key rejected'),QUOTA_EXCEEDED:tr('Kuota habis','Quota exhausted'),TIMEOUT:tr('Waktu tunggu habis','Request timed out'),PROVIDER_ERROR:tr('Layanan terganggu','Service unavailable')})[data?.code]||'';
   updateMode();
   error.textContent=typeof data?.error==='string'?data.error:tr('Tidak ada hasil yang dapat ditampilkan. Coba foto lain.','No results available. Try another photo.');
   error.hidden=false;
   return;
  }
  api.problem='';
  api.verified=true;
  updateMode();
  add(data,green,'Pl@ntNet',undefined,segment);
 }catch{
  if(id!==generation)return;
  if(signal.aborted&&!timedOut)return toast(tr('Identifikasi dibatalkan. Foto tetap tersedia untuk ditinjau.','Identification canceled. You can still review the photo.'));
  api.problem=timedOut?tr('Waktu tunggu habis','Request timed out'):tr('Layanan terganggu','Service unavailable');
  updateMode();
  error.textContent=api.problem+tr('. Coba lagi atau simpan analisis warna.','. Try again or save the color analysis.');
  error.hidden=false;
 }finally{
  clearTimeout(timeout);
  if(id===generation){request=null;busy(false)}
 }
}
// Plain words for the Pl@ntNet score. The exact figure stays in the details.
function confidence(score){
 if(score>=.6)return ['high',tr('Sangat mungkin','Very likely')];
 if(score>=.3)return ['medium',tr('Mungkin','Likely')];
 return ['low',tr('Belum yakin','Not sure yet')];
}
const smallScreen=matchMedia('(max-width:760px)');
// Phone browsers cannot share the screen, and there is nothing to drag from.
const touchOnly=matchMedia('(hover:none) and (pointer:coarse)').matches;
function add(results,green,type,index,segment){
 const entry={id:library.nextId(),results,green,type,index,segment,pic:index===undefined?scale(img,560):'',saved:false};
 const written=library.store(entry);
 show(entry,written,true);
 if(type==='Pl@ntNet'&&smallScreen.matches)stage.scrollIntoView({block:'start'});
}
function photoFor(entry){return entry.pic||asset('sample'+entry.index+'.webp')}
function show(entry,written=true,keepPhoto=false){
 stop();
 enlarge(false);
 stage.classList.add('photo');
 if(!keepPhoto){
  img.src=photoFor(entry);
  thumbnail=!!entry.pic;
 }
 highlight.hidden=false;
 const first=scanDisplay(entry),others=entry.results.slice(1);
 img.alt=first.name;
 tag(scanType(entry.type),first.latin);
 const identified=entry.type==='Pl@ntNet',[level,verdict]=identified?confidence(first.score):[];
 const gardenButton=written&&entry.type!=='Contoh'?button('gardenEntry',garden.targetLabel(entry.id),'Sprout',identified?'primary':''):'';
 const matches=others.length?'<p class="also">'+tr('Mungkin juga','It could also be')+'</p>'+others.map(candidateRow).join(''):'';
 const details=(first.family?row(tr('Famili','Family'),first.family):'')+row(thumbnail?tr('Piksel hijau saat dipindai','Green pixels at scan time'):tr('Piksel hijau','Green pixels'),percent(entry.green))+
  (identified?row(tr('Skor kecocokan','Match score'),percent(first.score*100)):'')+
  (first.id?'<a href="https://www.gbif.org/species/'+encodeURIComponent(first.id)+'" target="_blank" rel="noopener">'+tr('Detail GBIF ↗','GBIF details ↗')+'</a>':'')+
  (level==='high'?matches:'')+segmentInfo(entry.segment)+
  (written&&entry.type!=='Contoh'&&entry.segment?.measurement?'<div id="scanEstimate"></div>':'')+
  analysisButtons(thumbnail)+
  (written&&entry.type!=='Contoh'&&entry.segment?.measurement?button('validateEntry',tr('Validasi ukuran','Validate measurements'),'Grid2X2'):'');
 panel.innerHTML='<h2>'+esc(first.name)+'</h2><p><i>'+esc(first.latin)+'</i></p>'+
  (identified?'<p class="verdict '+level+'">'+icons[level==='low'?'Info':'Check']+verdict+'</p>':'')+
  (first.others?.length?row(tr('Nama lain','Other names'),first.others.join(', ')):'')+
  (level==='low'?'<p class="warning">'+tr('Skor rendah. Coba foto daun atau bunga lebih dekat.','Low score. Try a closer photo of a leaf or flower.')+'</p>':'')+
  (level==='high'?'':matches)+
  (identified?gardenButton:'')+
  (entry.type==='Contoh'||identified&&level!=='low'?FloraCare.html(first.latin):'')+
  (entry.type==='Contoh'?'<p class="note">'+tr('Contoh berlabel untuk mencoba alur. Identifikasi AI tidak dijalankan.','This is a labeled example. AI identification was skipped.')+'</p>':
   entry.type==='Lokal'?'<p class="note">'+tr('Warna dihitung dari seluruh gambar, termasuk latar. Hasil disimpan sebagai analisis lokal.','Colors are measured across the entire image, including the background. The result is saved as a local analysis.')+'</p>':
   '<p class="note">'+tr('Nama diperkirakan oleh Pl@ntNet. Cocokkan dulu ciri tanamannya, terutama sebelum dimakan atau dipakai sebagai obat.','Pl@ntNet suggested this name. Compare the plant’s features first, especially before eating it or using it as medicine.')+'</p>')+
  more(details,entry.type==='Lokal'||!!entry.segment||garden.targeted())+
  (identified?'':gardenButton)+
  (!written?'<p class="warning" role="alert">'+tr('Hasil belum tersimpan. Coba lagi atau unduh salinan JSON berisi hasil dan pratinjau foto sebelum pergi.','Result not saved. Try again or download a JSON copy with the result and photo preview before leaving.')+'</p>':'')+
  '<div class="actions"><button id="save"'+(written?' aria-pressed="'+entry.saved+'"':'')+'>'+icons[written&&entry.saved?'Check':'Bookmark']+
   (!written?tr('Simpan','Save'):entry.saved?tr('Difavoritkan','Favorited'):tr('Jadikan favorit','Add to favorites'))+'</button>'+
  (written?button('delete',tr('Hapus','Delete'),'Trash2'):button('exportEntry',tr('Unduh JSON','Download JSON'),'Upload'))+'</div>'+
  button('again',tr('Pindai lagi','Scan again'),'ScanLine',identified?'':'primary')+
  (written?'<p class="stored">'+tr('Otomatis tersimpan di Riwayat.','Saved to History automatically.')+'</p>':'');
 if($('#scanEstimate'))FloraScanEstimate.render($('#scanEstimate'),entry,library);
 const previewOnly=thumbnail&&!!entry.segment;
 const analyze=measure=>segmentation.open({
  measure,previous:thumbnail?undefined:entry.segment?.measurement,
  previewScale:thumbnail?entry.segment?.measurement:undefined,
  title:first.name+(thumbnail?tr(' · Pratinjau riwayat',' · History preview'):' · '+scanType(entry.type)),
  initial:entry.segment?.sensitivity,
  label:previewOnly?tr('Kembali ke hasil tersimpan','Back to saved result'):tr('Simpan ke riwayat','Save to history'),
  icon:previewOnly?'Check':'Bookmark',
  save:!previewOnly,
  done:previewOnly?undefined:segment=>{
   const updated={...entry,segment};
   if(library.store(updated,written)){
    show(updated,true,true);
    toast(tr('Hasil analisis disimpan di Riwayat.','Analysis saved to History.'));
   }
  }
 });
 on('segment',()=>analyze(false));
 on('measureEntry',()=>analyze(true));
 if($('#validateEntry'))on('validateEntry',()=>{
  history.pushState(null,'','#validation');
  route();
  trials.edit(entry.id);
 });
 if($('#gardenEntry'))on('gardenEntry',()=>garden.fromScan(entry.id));
 on('again',home);
 on('save',()=>{
  const updated={...entry,saved:written?!entry.saved:entry.saved};
  if(library.store(updated,written))show(updated,true,true);
 });
 if(!written)on('exportEntry',()=>library.exportEntry(entry));
 if(written)on('delete',()=>{
  modal('<h2>'+tr('Hapus hasil ini?','Delete this result?')+'</h2><p>'+tr('Foto dan data ini akan dihapus dari browser.','This photo and its data will be removed from the browser.')+
   (garden.linked(entry.id)?tr(' Foto ini juga tidak akan tersedia di galeri dan grafik Kebun. Jika ditautkan ke penimbangan, catatannya tetap tersimpan dan dikeluarkan dari ekspor dataset.',' This also removes the photo from your Garden gallery and charts. Any linked weight records stay in your journal and are excluded from dataset exports.'):'')+'</p>'+button('remove',tr('Hapus hasil','Delete result'),'Trash2','primary'));
  on('remove',()=>{dialog.close();if(library.remove(entry.id))home()});
 });
}
function card(data,src,subtitle,favorite=false){
 return '<button class="item"><img loading="lazy" src="'+esc(src)+'" alt=""><span><strong>'+esc(data.name)+'</strong><small>'+esc(subtitle)+'</small></span>'+
  (favorite?'<span aria-label="'+tr('Favorit','Favorite')+'" class="favorite">'+icons.Bookmark+'</span>':icons.ArrowUpRight)+'</button>';
}
$('#choices').innerHTML=samples.map((s,i)=>card(sampleDisplay(s),asset('sample'+i+'.webp'),s.latin)).join('');
$('#choices').querySelectorAll('button').forEach((b,index)=>b.onclick=async()=>{
 const green=await prepare(asset('sample'+index+'.webp'),sampleDisplay(samples[index]).name);
 if(green===undefined)return;
 add([samples[index]],green,'Contoh',index);
 stage.scrollIntoView({block:'nearest'});
});
function route(){
 garden.clearTarget();
 stop();
 $('.heading').hidden=false;
 dialog.close();
 enlarge(false);
 const saved=location.hash==='#saved',validate=location.hash==='#validation',tools=location.hash==='#tools';
 const isGarden=['#garden','#dataset','#dataset/demo','#model','#model/demo','#forecast/demo'].includes(location.hash)||location.hash.startsWith('#garden/');
 const advanced=validate||tools||/^#(dataset|model)/.test(location.hash);
 const scan=!saved&&!validate&&!tools&&!isGarden&&location.hash!=='#history';
 const pageTitle=location.hash==='#forecast/demo'?tr('Simulasi panen','Harvest demo'):location.hash.startsWith('#model')?tr('Estimasi berat','Weight estimate'):
  location.hash.startsWith('#dataset')?tr('Dataset berat','Weight dataset'):isGarden?tr('Kebun saya','My garden'):validate?tr('Validasi pengukuran','Measurement validation'):tools?tr('Alat lanjutan','Advanced tools'):scan?tr('Kenali tanaman','Identify a plant'):tr('Riwayat pemindaian','Scan history');
 document.title='TilikTunas · '+pageTitle;
 document.querySelectorAll('nav a').forEach(a=>{
  const active=a.hash===(scan?'#scan':advanced?'':isGarden?'#garden':'#history');
  a.classList.toggle('on',active);
  if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
 });
 $('#title').textContent=pageTitle;
 $('#intro').textContent=validate?tr('Bandingkan estimasi TilikTunas dengan hasil penggaris asli.','Compare TilikTunas estimates with ruler measurements.'):scan?tr('Cari tahu nama tanaman dari foto.','Find out a plant’s name from a photo.'):
  tools?tr('Untuk pengukuran dan penelitian. Tidak diperlukan untuk mengenali atau merawat tanaman.','For measuring and research. You do not need these to identify or care for a plant.'):tr('Foto dan hasil pemindaian di browser ini.','Photos and scan results in this browser.');
 $('#scanner').hidden=!scan;
 $('#library').hidden=scan||validate||isGarden||tools;
 $('#tools').hidden=!tools;
 $('#toolsBack').hidden=!validate;
 $('#gardenView').hidden=!isGarden;
 $('#gardenAdd').hidden=true;
 $('#validation').hidden=!validate;
 updateMode();
 if(scan)return home();
 if(isGarden){
  window.scrollTo(0,0);
  return garden.open(location.hash.slice(8));
 }
 if(tools)return window.scrollTo(0,0);
 if(validate){
  window.scrollTo(0,0);
  return trials.open();
 }
 library.open(saved);
}
document.querySelectorAll('a[href="#scan"]').forEach(a=>a.addEventListener('click',()=>{if(location.hash==='#scan')route()}));
window.onpageshow=e=>{if(e.persisted)route()};
window.onhashchange=route;
window.onpagehide=stop;
route();

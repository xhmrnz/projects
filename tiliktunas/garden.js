// A plant has its own stable identity. A scan stays in FloraHistory and can be
// attached to one profile at a time. Missing photos can return after a backup import.
function createGarden(library){
 const store=FloraGardenStore;
 const {local,between,shift,schedule}=FloraDays;
 const dateFormat=new Intl.DateTimeFormat(uiLocale(),{dateStyle:'medium',timeZone:'UTC'});
 const date=d=>dateFormat.format(new Date(d+'T00:00:00Z'));
 const newest=(a,b)=>b.date.localeCompare(a.date);
 const count=(n,id,en)=>n+' '+tr(id,en+(n===1?'':'s'));
 const kinds={water:tr('Penyiraman','Watering'),feed:tr('Pemupukan','Fertilizing')};
 const views={top:tr('Atas','Top'),side:tr('Samping','Side'),other:tr('Lainnya','Other')};
 const list=$('#gardenList'),detail=$('#gardenDetail'),notice=$('#gardenNotice');
 const add=$('#gardenAdd'),cards=$('#gardenCards'),query=$('#gardenSearch'),filter=$('#gardenFilter');
 const file=$('#gardenFile'),start=$('#gardenStart');
 let data,seenDay,scans=new Map(),selected=null,preview=false,target=null;
 const stamp=day=>day<local()?day:local();
 const replace=(items,item,key='id')=>[item,...items.filter(x=>x[key]!==item[key])];
 const input=id=>$('#'+id).value.trim();
 const options=(items,active)=>items.map(([id,label])=>'<option value="'+esc(id)+'"'+(id===active?' selected':'')+'>'+esc(label)+'</option>').join('');
 const field=(id,label,value='',attrs='')=>'<label>'+label+'<input id="'+id+'" value="'+esc(value)+'" '+attrs+'></label>';
 const select=(id,label,choices,active)=>'<label>'+label+'<select id="'+id+'">'+options(choices,active)+'</select></label>';
 const dayField=(id,label,value,from='1900-01-01')=>field(id,label,value,'type="date" min="'+from+'" max="'+local()+'" required');
 const errorArea='<p class="warning" id="gardenError" role="alert" hidden></p>';
 const weighing=createWeights({state:()=>({data,scans}),save,form,field,select,dayField,confirmAction,date,renderPlant,go});
 const shortId=p=>p.id.slice(0,8);
 const avatar=(entry,cls='')=>'<span class="gardenAvatar '+cls+'">'+(entry?
  '<img loading="lazy" alt="" src="'+esc(entry.pic)+'">':icons.Sprout)+'</span>';

 function go(id='',replacePage=false){
  history[replacePage?'replaceState':'pushState'](null,'',id?'#garden/'+id:'#garden');
  route();
 }
 function warn(e){
  const p=$('#gardenError');
  if(!p||!dialog.open)return toast(e.message);
  p.textContent=e.message;
  p.hidden=false;
  p.scrollIntoView({block:'nearest'});
 }
 function save(next){
  if(preview)throw Error(tr('Contoh tidak dapat diubah.','The sample garden is read-only.'));
  data=store.write(next);
  dialog.close();
 }
 function form(title,body,id,label,submit){
  modal('<h2>'+title+'</h2><form id="gardenForm">'+body+errorArea+
   '<button id="'+id+'" class="primary" type="submit">'+icons.Check+label+'</button></form>');
  const f=$('#gardenForm');
  f.oninput=()=>$('#gardenError').hidden=true;
  f.onsubmit=e=>{
   e.preventDefault();
   try{submit()}catch(error){warn(error)}
  };
 }
 function confirmAction(title,body,id,label,action){
  modal('<h2>'+title+'</h2><p>'+body+'</p>'+errorArea+
   button(id,label,'Check','gardenConfirm primary'));
  on(id,()=>{try{action()}catch(e){warn(e)}});
 }
 function reminder(d){
  if(d.days===0)return tr('Hari ini','Today');
  if(d.days<0)return tr('Lewat ','')+count(-d.days,'hari','day')+tr('',' overdue');
  return d.days===1?tr('Besok','Tomorrow'):date(d.date);
 }
 function summary(p){
  const logs=data.care.filter(c=>c.plantId===p.id).sort(newest);
  const harvest=data.weights?.find(w=>w.plantId===p.id&&w.harvest);
  const plan=harvest?[]:schedule(p,logs,seenDay);
  const photos=data.links.filter(l=>l.plantId===p.id).sort(newest)
   .map(link=>({link,entry:scans.get(link.scanId)}));
  const visible=photos.filter(photo=>photo.entry);
  return {p,logs,plan,photos,visible,harvest,age:between(p.planted,harvest?.date||seenDay),due:plan.some(d=>d.days<=0)};
 }
 function renderList(){
  const term=query.value.trim().toLowerCase();
  const all=data.plants.map(summary);
  const shown=all.filter(({p,due,harvest})=>(!filter.value||(filter.value==='due'?due:harvest))&&
   [p.name,p.species,p.location,p.medium,p.id].some(v=>v.toLowerCase().includes(term)));
  const due=all.filter(p=>p.due).length;
  $('#title').textContent=tr('Kebun saya','My garden');
  $('#intro').textContent=all.length?count(all.length,'tanaman','plant')+' · '+(due?due+tr(' perlu perawatan',' due for care'):tr('Tidak ada jadwal yang jatuh tempo','No care due')):
   tr('Pantau pertumbuhan dan perawatan setiap tanaman.','Track growth and care for each plant.');
  start.hidden=!!all.length;
  query.hidden=filter.hidden=!all.length;
  $('#gardenExport').hidden=!all.length;
  $('#gardenCount').hidden=!all.length||shown.length===all.length;
  $('#gardenCount').textContent=shown.length+tr(' dari ',' of ')+count(all.length,'tanaman','plant');
  add.hidden=false;
  if(all.length)$('.heading').append(add);
  else $('#gardenDemo').before(add);
  if(!all.length){
   cards.replaceChildren();
   return;
  }
  if(!shown.length){
   cards.innerHTML='<div class="empty"><h2>'+tr('Tidak ada tanaman yang sesuai','No matching plants')+'</h2>'+button('gardenReset',tr('Hapus filter','Clear filters'),'RotateCcw')+'</div>';
   on('gardenReset',()=>{query.value=filter.value='';renderList()});
   return;
  }
  cards.innerHTML=shown.map(({p,age,plan,visible,due,harvest})=>{
   const next=plan[0];
   return '<button data-plant="'+p.id+'">'+avatar(visible[0]?.entry,'cardPhoto')+
    '<span class="gardenCardBody"><span class="gardenCardTitle"><b>'+esc(p.name)+'</b>'+icons.ChevronRight+'</span>'+
    '<small>'+esc([p.species,p.location].filter(Boolean).join(' · ')||'ID '+shortId(p))+'</small>'+
    '<span class="gardenMeta">'+count(age,'hari','day')+' · '+count(visible.length,'foto','photo')+' · #'+shortId(p)+'</span>'+
    '<span class="gardenNext'+(due?' due':'')+'">'+(harvest?icons.Check+tr('Panen · ','Harvest · ')+weighing.grams(harvest.grams):next?icons[next.type==='water'?'Droplets':'Leaf']+
     kinds[next.type]+' · '+reminder(next):tr('Belum ada jadwal','No schedule yet'))+'</span></span></button>';
  }).join('');
 }
 function plantForm(p,entry){
  const m=entry?.segment?.measurement;
  const common=entry?.type==='Pl@ntNet'?scanDisplay(entry):null;
  const every='type="number" min="0" max="365" step="1" inputmode="numeric" placeholder="'+tr('Nonaktif','Off')+'"';
  form(p?tr('Ubah profil','Edit profile'):tr('Tambah tanaman','Add plant'),
   '<div class="gardenFields">'+field('plantName',tr('Nama tanaman *','Plant name *'),p?.name??m?.field?.plantId??common?.name??'','required maxlength="60" placeholder="'+tr('Selada pot A','Lettuce in pot A')+'"')+
   dayField('plantDate',tr('Tanggal tanam *','Planting date *'),p?.planted||stamp(local(entry?.id)))+'</div>'+
   field('plantSpecies',tr('Spesies','Species'),p?.species??common?.latin??'','maxlength="80" placeholder="Lactuca sativa"')+
   '<div class="gardenFields">'+field('plantLocation',tr('Lokasi','Location'),p?.location,'maxlength="80" placeholder="'+tr('Teras','Patio')+'"')+
   field('plantMedium',tr('Media tanam','Growing medium'),p?.medium,'maxlength="80" placeholder="'+tr('Tanah','Soil')+'"')+'</div>'+
   '<h3>'+tr('Pengingat di Kebun','Garden reminders')+'</h3><p>'+tr('Isi jeda hari sejak perawatan terakhir atau tanggal tanam. Kosongkan untuk menonaktifkan.','Enter the number of days after the last care record or planting date. Leave blank to disable reminders.')+'</p>'+
   '<div class="gardenFields">'+field('waterEvery',tr('Siram tiap (hari)','Water every (days)'),p?.waterEvery||'',every)+
   field('feedEvery',tr('Pupuk tiap (hari)','Fertilize every (days)'),p?.feedEvery||'',every)+'</div>',
   'plantSubmit',p?tr('Simpan perubahan','Save changes'):tr('Simpan tanaman','Save plant'),()=>{
    const plant={...p,id:p?.id||crypto.randomUUID(),name:input('plantName'),species:input('plantSpecies'),planted:input('plantDate'),
     location:input('plantLocation'),medium:input('plantMedium'),waterEvery:Number(input('waterEvery')),feedEvery:Number(input('feedEvery'))};
    // A photo without measurements needs no date or angle check, so attach it right away.
    const attach=entry&&!m&&scans.has(entry.id)&&!data.links.some(link=>link.scanId===entry.id);
    const taken=attach&&stamp(local(entry.id));
    save({...data,plants:replace(data.plants,plant),links:attach?[{plantId:plant.id,scanId:entry.id,date:taken<plant.planted?plant.planted:taken,view:'other',height:false},...data.links]:data.links});
    go(plant.id,!!p);
    if(entry&&!attach&&scans.has(entry.id))linkForm(selected,null,entry.id);
    else toast(p?tr('Profil tanaman diperbarui.','Plant profile updated.'):tr('Tanaman ditambahkan ke Kebun.','Plant added to Garden.'));
   });
 }
 function deletePlant(p){
  confirmAction(tr('Hapus tanaman?','Delete plant?'),esc(p.name)+tr(' beserta ',' and its ')+
   count(data.care.filter(c=>c.plantId===p.id).length,'catatan perawatan','care record')+tr(' dan ',' and ')+
   count((data.weights||[]).filter(w=>w.plantId===p.id).length,'catatan berat','weight record')+
   tr(' akan dihapus dari Kebun. Semua foto tetap ada di Riwayat.',' will be deleted from Garden. All photos will stay in History.'),
   'confirmPlantDelete',tr('Hapus tanaman','Delete plant'),()=>{
    save({...data,plants:data.plants.filter(item=>item.id!==p.id),care:data.care.filter(c=>c.plantId!==p.id),
     links:data.links.filter(l=>l.plantId!==p.id),weights:(data.weights||[]).filter(w=>w.plantId!==p.id)});
    go('',true);
    toast(tr('Tanaman dihapus. Foto asli tetap di Riwayat.','Plant deleted. Original photos remain in History.'));
   });
 }
 // One tap records today's care. The full form stays available for other dates and notes.
 function quickCare(p,logs){
  const today=local();
  return '<div class="careQuick">'+['water','feed'].map(type=>{
   const done=logs.some(log=>log.type===type&&log.date===today),water=type==='water';
   const label=done?(water?tr('Disiram hari ini','Watered today'):tr('Dipupuk hari ini','Fertilized today')):
    water?tr('Sudah disiram','Watered'):tr('Sudah dipupuk','Fertilized');
   return '<button type="button" data-quick="'+type+'"'+(done?' disabled':water?' class="primary"':'')+'>'+icons[done?'Check':water?'Droplets':'Leaf']+label+'</button>';
  }).join('')+'</div>';
 }
 function recordCare(p,type){
  try{
   save({...data,care:[{id:crypto.randomUUID(),plantId:p.id,type,date:local(),note:''},...data.care]});
   renderPlant();
   toast(type==='water'?tr('Penyiraman hari ini dicatat.','Today’s watering recorded.'):tr('Pemupukan hari ini dicatat.','Today’s fertilizing recorded.'));
  }catch(e){warn(e)}
 }
 function careForm(p,event,type='water'){
  form(event?tr('Ubah perawatan','Edit care record'):tr('Catat perawatan','Record care'),
   '<div class="gardenFields">'+select('careType',tr('Jenis','Type'),Object.entries(kinds),event?.type||type)+
   dayField('careDate',tr('Tanggal','Date'),event?.date||local(),p.planted)+'</div>'+
   field('careNote',tr('Catatan','Notes'),event?.note,'maxlength="180" placeholder="'+tr('Misalnya, 200 ml pada pagi hari','e.g. 200 ml in the morning')+'"'),
   'careSubmit',tr('Simpan perawatan','Save care record'),()=>{
    const item={id:event?.id||crypto.randomUUID(),plantId:p.id,type:input('careType'),date:input('careDate'),note:input('careNote')};
    save({...data,care:replace(data.care,item)});
    renderPlant();
    toast(tr('Perawatan disimpan.','Care record saved.'));
   });
  if(event){
   $('#details').insertAdjacentHTML('beforeend',button('careRemove',tr('Hapus catatan','Delete record'),'Trash2','gardenDanger'));
   on('careRemove',()=>confirmAction(tr('Hapus catatan?','Delete record?'),kinds[event.type]+tr(' pada ',' on ')+date(event.date)+tr(' akan dihapus. Jadwal akan dihitung ulang.',' will be deleted. The schedule will be recalculated.'),
    'confirmCareRemove',tr('Hapus catatan','Delete record'),()=>{
     save({...data,care:data.care.filter(c=>c.id!==event.id)});
     renderPlant();
    }));
  }
 }

 function pickable(){
  const used=new Set(data.links.map(l=>l.scanId));
  return [...scans.values()].filter(s=>!used.has(s.id));
 }
 function unlink(link){
  const detached=weighing.detach(link.scanId);
  confirmAction(tr('Lepas foto?','Unlink photo?'), tr('Foto akan dikeluarkan dari galeri dan grafik tanaman. Hasil pemindaian tetap di Riwayat.','The photo will be removed from the gallery and growth chart. The scan will remain in History.')+
   (detached?tr(' Tautan ke penimbangan juga akan dilepas. Berat aktual tetap tersimpan.',' The photo will also be unlinked from its weight record. The measured weight will be kept.'):''),
   'confirmUnlink',tr('Lepas foto','Unlink photo'),()=>{
    save({...data,links:data.links.filter(l=>l.scanId!==link.scanId),weights:detached||data.weights});
    renderPlant();
    toast(tr('Tautan foto dilepas.','Photo unlinked.'));
   });
 }
 function linkForm(p,link=null,requestedId){
  if(link&&!scans.has(link.scanId))return unlink(link);
  const choices=link?[scans.get(link.scanId)]:pickable();
  if(!choices.length){
   modal('<h2>'+tr('Tautkan foto','Link photo')+'</h2><p>'+tr('Belum ada foto pribadi yang bisa ditautkan. Simpan hasil pemindaian baru atau lepas foto dari tanaman lain.','No photos available to link. Save a new scan or unlink a photo from another plant.')+'</p>'+
    button('gardenScanNow',tr('Buka pemindai','Open scanner'),'ScanLine','gardenConfirm primary'));
   return on('gardenScanNow',()=>scanFor(p));
  }
  const chosen=choices.find(r=>r.id===requestedId)||choices[0];
  const choicesText=choices.map((entry,i)=>{
   const m=entry.segment?.measurement;
   return [entry.id,(i+1)+'. '+date(local(entry.id))+' · '+(m?.field?.plantId||scanDisplay(entry).name)+(m?' · '+physicalValue(m.widthCm):'')];
  });
  form(link?tr('Foto pengamatan','Observation photo'):tr('Tautkan foto','Link photo'),
   (link?'':select('linkScan',tr('Foto dari Riwayat','Photo from History'),choicesText,chosen.id))+
   '<div class="gardenPreview"><img id="linkImage" alt="'+tr('Pratinjau pemindaian','Scan preview')+'"><span id="linkCaption"></span></div>'+
   '<div class="gardenFields">'+dayField('linkDate',tr('Tanggal foto','Photo date'),local(),p.planted)+
   select('linkView',tr('Sudut foto','Photo angle'),Object.entries(views),'other')+'</div>'+
   '<label class="gardenCheck" hidden><input id="linkHeight" type="checkbox">'+tr('Garis penggaris mengukur tinggi dari pangkal ke pucuk','The ruler measures height from base to tip')+'</label>'+
   '<p id="linkHint"></p>','linkSubmit',link?tr('Simpan perubahan','Save changes'):tr('Tautkan foto','Link photo'),()=>{
    const next={plantId:p.id,scanId:entry.id,date:input('linkDate'),view:view.value,
     height:view.value==='side'&&!!entry.segment?.measurement?.ruler&&height.checked};
    const detached=link&&(link.view!==next.view||link.height!==next.height||link.date!==next.date)&&weighing.detach(link.scanId);
    function commit(){
     save({...data,links:replace(data.links,next,'scanId'),weights:detached||data.weights});
     renderPlant();
     toast(link?tr('Foto pengamatan diperbarui.','Observation photo updated.'):tr('Foto ditautkan ke ','Photo linked to ')+p.name+'.');
    }
    if(detached)return confirmAction(tr('Lepas dari penimbangan?','Unlink from weight record?'), tr('Perubahan ini akan melepas foto dari catatan berat. Berat aktual tetap tersimpan. Periksa kembali pasangan foto sebelum ekspor.','This will unlink the photo from its weight record. The measured weight will be kept. Check the photo pairing before exporting.'),'confirmWeightDetach',tr('Ubah foto dan lepas tautan','Update and unlink photo'),commit);
    commit();
   });
  const view=$('#linkView'),height=$('#linkHeight');
  let entry;
  function hint(){
   const m=entry.segment?.measurement;
   const canRecordHeight=view.value==='side'&&!!m?.ruler;
   height.parentElement.hidden=!canRecordHeight;
   $('#linkHint').textContent=!m?tr('Foto tanpa ukuran dalam cm hanya muncul di galeri.','Photos without measurements in cm only appear in the gallery.'):
    view.value==='top'?tr('Grafik memakai lebar, panjang dan luas proyeksi dari foto atas.','The chart uses width, length and projected area from overhead photos.'):
    view.value==='other'?tr('Pilih atas atau samping untuk menyertakan ukuran di grafik.','Choose Top or Side to include measurements in the chart.'):
    canRecordHeight?tr('Centang hanya jika jarak ','Check the box only if ')+physicalValue(m.ruler.distanceCm)+tr(' adalah tinggi tanaman.',' is the plant height.'):
    tr('Grafik tinggi memerlukan garis penggaris pada foto samping.','The height chart requires a ruler line on a side photo.');
  }
  function previewScan(scan){
   entry=scan;
   const m=entry.segment?.measurement;
   $('#linkImage').src=entry.pic;
   $('#linkCaption').textContent=[m?.field?.plantId,scanDisplay(entry).name,
    m?physicalValue(m.widthCm)+' × '+physicalValue(m.lengthCm):tr('Tanpa ukuran','No measurements')].filter(Boolean).join(' · ');
   $('#linkDate').value=link?.date||stamp(local(entry.id));
   view.value=link?.view||m?.field?.view||'other';
   height.checked=!!link?.height;
   hint();
  }
  view.onchange=hint;
  previewScan(chosen);
  if(link){
   $('#details').insertAdjacentHTML('beforeend','<div class="gardenActions">'+button('openGardenScan',tr('Buka hasil','Open result'),'ArrowUpRight')+
    button('unlinkPhoto',tr('Lepas foto','Unlink photo'),'X','gardenDanger')+'</div>');
   on('unlinkPhoto',()=>unlink(link));
   on('openGardenScan',()=>{
    history.pushState(null,'','#scan');
    route();
    show(entry);
    stage.scrollIntoView({block:'nearest'});
   });
  }else $('#linkScan').onchange=e=>previewScan(scans.get(Number(e.target.value)));
 }
 function scanFor(p){
  history.pushState(null,'','#scan');
  route();
  target=p;
  $('#intro').textContent=tr('Foto untuk ','Photo for ')+p.name+tr('. Simpan hasil pemindaian lalu pilih Tautkan ke tanaman.','. Save the scan, then choose Link to plant.');
  window.scrollTo(0,0);
 }
 function fromScan(id){
  const preferred=target?.id;
  go();
  const entry=scans.get(id);
  if(!entry||!notice.hidden)return toast(tr('Periksa penyimpanan Kebun dan Riwayat.','Check storage for Garden and History.'));
  const link=data.links.find(l=>l.scanId===id);
  if(link)return go(link.plantId,true);
  if(preferred&&data.plants.some(p=>p.id===preferred)){
   go(preferred,true);
   return linkForm(selected,null,id);
  }
  if(!data.plants.length)return plantForm(null,entry);
  const matches=data.plants.map(p=>[p.id,p.name+' · '+(p.location||p.species||date(p.planted))+' · #'+shortId(p)]);
  form(tr('Pilih tanaman','Choose plant'),select('targetPlant',tr('Profil tujuan','Plant profile'),matches,matches[0][0]),'pickPlant',tr('Lanjutkan','Continue'),()=>{
   const plantId=input('targetPlant');
   go(plantId,true);
   linkForm(selected,null,id);
  });
  $('#details').insertAdjacentHTML('beforeend',button('newFromScan',tr('Buat tanaman baru','Add a new plant'),'Sprout','gardenConfirm'));
  on('newFromScan',()=>plantForm(null,entry));
 }
 function renderPlant(){
  const p=selected;
  const {logs,photos,visible,plan,age,harvest}=summary(p);
  list.hidden=add.hidden=true;
  detail.hidden=false;
  $('.heading').hidden=true;
  const cover=visible[0]?.entry;
  const frames=FloraSequence.order(visible,p.id);
  const scheduleHtml=plan.map(d=>'<div class="gardenSchedule'+(d.days<=0?' due':'')+'">'+
   icons[d.type==='water'?'Droplets':'Leaf']+'<span>'+kinds[d.type]+'<small>'+tr('Tiap ','Every ')+count(d.every,'hari','day')+'</small></span>'+
   '<strong>'+reminder(d)+'</strong></div>').join('');
  const actions=preview?'':button('plantEdit',tr('Ubah profil','Edit profile'),'SlidersHorizontal')+
   '<button id="plantDelete" aria-label="'+tr('Hapus tanaman','Delete plant')+'" title="'+tr('Hapus tanaman','Delete plant')+'" class="gardenDanger">'+icons.Trash2+'</button>';
  const info=[p.location,p.medium].map((v,i)=>v?row(i?tr('Media','Medium'):tr('Lokasi','Location'),v):'').join('');
  const gallery=photos.map(({entry,link})=>{
   const label=entry?views[link.view]+(link.height?tr(' · Tinggi',' · Height'):''):tr('Foto tidak tersedia','Photo unavailable');
   return '<button type="button" data-scan="'+link.scanId+'"'+(preview?' disabled':'')+'>'+avatar(entry)+
    '<span><b>'+date(link.date)+'</b><small>'+label+'</small></span></button>';
  }).join('');
  const events=logs.map(c=>'<button type="button" data-care="'+c.id+'"'+(preview?' disabled':'')+'>'+
   icons[c.type==='water'?'Droplets':'Leaf']+'<span><b>'+kinds[c.type]+'</b><small>'+date(c.date)+'</small>'+
   (c.note?'<span>'+esc(c.note)+'</span>':'')+'</span>'+(preview?'':icons.ChevronRight)+'</button>').join('');
  detail.innerHTML='<div class="gardenBar"><button id="gardenBack">'+icons.ArrowRight+(preview?tr('Tutup contoh','Close demo'):tr('Semua tanaman','All plants'))+
   '</button>'+FloraTimeline.actions(frames)+actions+'</div>'+
   (preview?'<p class="gardenDemoFlag">'+tr('Contoh kebun · Foto dan angka simulasi ini tidak disimpan.','Sample garden · These simulated photos and measurements are not saved.')+'</p>':'')+
   '<div class="gardenGrid"><section class="gardenPanel gardenProfile">'+avatar(cover,'profilePhoto')+
    '<h1>'+esc(p.name)+'</h1><p>'+esc(p.species||tr('Spesies belum diisi','Species not specified'))+'</p>'+
    '<div class="gardenMeta">#'+(preview?tr('contoh','demo'):shortId(p))+' · '+count(age,'hari','day')+(harvest?tr(' saat panen',' at harvest'):tr(' sejak tanam',' since planting'))+'</div>'+
    (preview||harvest?'':quickCare(p,logs))+
    row(tr('Tanggal tanam','Planting date'),date(p.planted))+info+
    (harvest?'<p class="weightHarvestFlag">'+icons.Check+tr('Panen akhir · ','Final harvest · ')+date(harvest.date)+' · '+weighing.grams(harvest.grams)+'</p>':
     scheduleHtml||'<p class="gardenMuted">'+tr('Atur pengingat siram dan pupuk di Ubah profil.','Set watering and fertilizing reminders in Edit profile.')+'</p>')+'</section>'+
   '<div class="gardenPanel" id="growth"></div>'+
   (harvest?'':'<section class="gardenPanel" id="harvestPlan" aria-label="'+tr('Proyeksi panen','Harvest forecast')+'"></section>')+
   '<section class="gardenPanel" id="weightPanel" aria-label="'+tr('Berat dan panen','Weight and harvest')+'"></section>'+
   '<section class="gardenPanel gardenGallery"><div class="gardenSubhead"><h2>'+tr('Galeri foto','Photo gallery')+'</h2>'+
    (preview?'':button('gardenLink',tr('Tautkan foto','Link photo'),'Image'))+'</div>'+
    (!gallery?'<p>'+tr('Hubungkan foto dari Riwayat ke tanaman ini. Catat tanggal foto dan sudut pengambilan.','Link a photo from History to this plant. Record the date and angle.')+'</p>':'')+
    (frames.length===1?'<p class="gardenTimeNote">'+tr('Tautkan satu lagi foto dari sudut yang sama pada tanggal berbeda untuk membuka timelapse dan perbandingan.','Link another photo from the same angle on a different date to unlock timelapse and photo comparison.')+'</p>':'')+
    (photos.length!==visible.length?'<p class="warning">'+tr('Sebagian foto tidak ditemukan. Impor cadangan Riwayat atau pilih foto untuk melepas tautannya.','Some photos are missing. Import a History backup or select a photo to unlink it.')+'</p>':'')+
    '<div id="gardenPhotos">'+gallery+'</div></section>'+
   '<section class="gardenPanel gardenCare"><div class="gardenSubhead"><h2>'+tr('Perawatan','Care')+'</h2>'+
    (preview?'':button('careAdd',tr('Catat','Record care'),'Droplets'))+'</div>'+
    '<div id="careRows">'+(events||'<p>'+tr('Belum ada catatan penyiraman atau pemupukan.','No watering or fertilizing records yet.')+'</p>')+'</div></section></div>';
  FloraGrowth.render($('#growth'),visible);
  weighing.profile(p,preview);
  if(!harvest)FloraForecastView.render($('#harvestPlan'),{
   plant:p,photos:visible,preview,date,rows:()=>preview?[]:FloraDataset.rows(data,scans),
   persist:target=>{
    if(preview)return;
    const plant={...selected,target};
    save({...data,plants:replace(data.plants,plant)});
    selected=data.plants.find(item=>item.id===plant.id);
   }
  });
  if($('#openTimeline'))on('openTimeline',()=>FloraTimeline.open(frames,p.name,preview));
  if($('#openComparison'))on('openComparison',()=>FloraTimeline.open(frames,p.name,preview,true));
  on('gardenBack',()=>go());
  if(preview)return;
  if(!$('#growthMetric')){
   $('#growth').insertAdjacentHTML('beforeend','<div class="gardenGuide">'+
    '<div>'+icons.Focus+'<span><b>'+tr('Ambil foto dengan acuan','Take a photo with a reference')+'</b><small>'+tr('Letakkan marker atau penggaris sejajar dengan tanaman.','Place a marker or ruler in the same plane as the plant.')+'</small></span></div>'+
    '<div>'+icons.ScanLine+'<span><b>'+tr('Pilih Ukur tanaman','Choose Measure plant')+'</b><small>'+tr('Kalibrasi, pilih Gunakan hasil, lalu simpan analisis.','Calibrate, choose Use result, then save the analysis.')+'</small></span></div>'+
    '<div>'+icons.Sprout+'<span><b>'+tr('Tautkan ke tanaman','Link to plant')+'</b><small>'+tr('Isi tanggal dan sudut foto. Ulangi pada hari lain.','Enter the date and angle. Repeat on another day.')+'</small></span></div>'+
    '</div>'+button('firstGardenScan',tr('Pindai tanaman ini','Scan this plant'),'Camera','primary'));
   on('firstGardenScan',()=>scanFor(p));
  }
  on('plantEdit',()=>plantForm(selected));
  on('plantDelete',()=>deletePlant(p));
  on('careAdd',()=>careForm(p));
  detail.querySelectorAll('[data-quick]').forEach(b=>b.onclick=()=>recordCare(p,b.dataset.quick));
  on('gardenLink',()=>linkForm(p));
  if($('#growthMetric')){
   $('#gardenPhotos').insertAdjacentHTML('afterend',button('nextGardenScan',tr('Pindai tanaman ini','Scan this plant'),'Camera'));
   on('nextGardenScan',()=>scanFor(p));
  }
  $('#careRows').onclick=e=>{
   const b=e.target.closest('[data-care]');
   if(b)careForm(p,logs.find(c=>c.id===b.dataset.care));
  };
  $('#gardenPhotos').onclick=e=>{
   const b=e.target.closest('[data-scan]');
   if(b)linkForm(p,photos.find(o=>o.link.scanId===Number(b.dataset.scan)).link);
  };
 }

 function open(id,retainFilter=false){
  const saved=store.read();
  const historyState=library.refresh();
  data=saved.data;
  seenDay=local();
  preview=false;
  selected=data.plants.find(p=>p.id===id);
  scans=new Map(historyState.records.filter(r=>r.type!=='Contoh').map(r=>[r.id,r]));
  detail.hidden=true;
  detail.replaceChildren();
  $('#datasetView').hidden=true;
  $('#datasetView').replaceChildren();
  $('#modelView').hidden=true;
  $('#modelView').replaceChildren();
  list.hidden=!!saved.issue;
  notice.hidden=!saved.issue&&!historyState.issue;
  notice.className='warning';
  $('.heading').hidden=false;
  $('#title').textContent=tr('Kebun saya','My garden');
  $('#intro').textContent=tr('Profil dan perawatan tanaman di browser ini.','Plant profiles and care records in this browser.');
  if(saved.issue){
   add.hidden=true;
   notice.innerHTML=saved.issue==='blocked'?tr('Izinkan penyimpanan browser untuk menggunakan Kebun.','Allow browser storage to use Garden.'):
    tr('Data kebun tidak dapat dibaca. Salinan asli tetap ada.','Unable to read Garden data. The original copy is still available.')+button('gardenRaw',tr('Unduh salinan asli','Download original copy'),'Upload');
   if(saved.issue==='damaged')on('gardenRaw',()=>download(saved.raw,'asli-'));
   return;
  }
  if(historyState.issue)notice.innerHTML=tr('Sebagian foto mungkin tidak muncul. <a href="#history">Periksa Riwayat</a>','Some photos may be missing. <a href="#history">Check History</a>');
  if(location.hash==='#forecast/demo'){
   example();
   $('#harvestPlan').scrollIntoView({block:'start'});
   return;
  }
  if(location.hash==='#model'||location.hash==='#model/demo'){
   list.hidden=add.hidden=$('.heading').hidden=true;
   const demo=location.hash==='#model/demo';
   return FloraModelView.render($('#modelView'),demo?null:{data,scans},date);
  }
  if(location.hash==='#dataset'||location.hash==='#dataset/demo'){
   list.hidden=add.hidden=$('.heading').hidden=true;
   return weighing.report(location.hash==='#dataset/demo');
  }
  if(selected)return renderPlant();
  if(id)history.replaceState(null,'','#garden');
  if(!retainFilter)query.value=filter.value='';
  renderList();
 }
 function example(){
  // A read-only view isolated from localStorage and photo validation.
  preview=true;
  const ago=days=>shift(seenDay,-days);
  selected={id:'contoh',name:tr('Selada teras','Patio lettuce'),species:'Lactuca sativa',location:tr('Teras timur','East patio'),medium:'Cocopeat',
   planted:ago(28),waterEvery:2,feedEvery:7,target:{unit:'area',value:280}};
  data={plants:[selected],links:[],care:[
   {plantId:'contoh',type:'water',date:ago(1),note:tr('Disiram pagi hari','Watered in the morning')},
   {plantId:'contoh',type:'feed',date:ago(4),note:tr('Pupuk cair','Liquid fertilizer')}
  ]};
  scans=new Map();
  [7.2,9.1,12.8,16.4,18.6,19.8].forEach((widthCm,i)=>{
   const factor=widthCm/19.8;
   const pic=measurementExample(factor).toDataURL('image/jpeg',.78);
   const measurement={method:'aruco',widthCm,lengthCm:18.2*factor,areaCm2:224.9*factor**2};
   scans.set(i,{pic,segment:{measurement}});
   data.links.push({plantId:'contoh',scanId:i,view:'top',date:ago(20-i*4)});
  });
  window.scrollTo(0,0);
  renderPlant();
 }
 function download(raw,prefix=''){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
  a.download='tiliktunas-kebun-'+prefix+local()+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 file.onchange=async()=>{
  const f=file.files[0];
  file.value='';
  if(!f)return;
  if(f.size>store.maxBytes)return toast(tr('Pilih cadangan kebun hingga 4 MiB.','Choose a Garden backup up to 4 MiB.'));
  const initial=data;
  try{
   const raw=await f.text();
   if(initial!==data||$('#gardenView').hidden||dialog.open)return;
   const {data:merged,added,skipped}=store.merge(data,raw);
   const today=local();
   if(merged.weights?.some(w=>w.date>today)||merged.plants.some(p=>p.planted>today)||merged.links.some(l=>l.date>today)||merged.care.some(c=>c.date>today)){
    throw Error(tr('Periksa tanggal di cadangan. Ada catatan setelah hari ini.','Check the backup dates. Some records are dated in the future.'));
   }
   if(!(added.plants+added.care+added.links+(added.weights||0)))return toast(tr('Semua catatan kebun sudah ada.','All Garden records already exist.'));
   const missing=merged.links.filter(l=>!scans.has(l.scanId)).length;
   confirmAction(tr('Impor kebun?','Import garden?'),count(added.plants,'tanaman','plant')+', '+count(added.care,'catatan perawatan','care record')+
    tr(' dan ',', ')+count(added.links,'tautan foto','photo link')+tr(' serta ',' and ')+count(added.weights||0,'penimbangan','weight record')+
    tr(' akan ditambahkan. ',' will be added. ')+count(skipped,'duplikat','duplicate')+
    tr(' dilewati. Data yang ada tetap dipertahankan.',' skipped. Existing records will be kept.')+
    (missing?tr(' Ada ',' ')+count(missing,'tautan','link')+tr(' yang memerlukan cadangan Riwayat.',missing===1?' needs a History backup.':' need a History backup.'):''),'acceptGarden',tr('Tambahkan data','Add records'),()=>{
     save(merged);
     open();
     toast(tr('Kebun berhasil diimpor.','Garden imported.'));
    });
  }catch(e){toast(e.message)}
 };
 query.oninput=filter.onchange=renderList;
 cards.onclick=e=>{
  const id=e.target.closest('[data-plant]')?.dataset.plant;
  if(id)go(id);
 };
 $('#gardenIllustration').src=asset('plant.webp');
 on('gardenDemo',example);
 on('gardenAdd',()=>plantForm());
 on('gardenImport',()=>file.click());
 on('gardenDataset',()=>location.hash='#dataset');
 on('gardenExport',()=>{
  try{if(!preview)download(store.exportJSON(data))}catch(e){toast(e.message)}
 });
 addEventListener('storage',e=>{
  if($('#gardenView').hidden||![null,store.key,'flora-v1'].includes(e.key))return;
  dialog.close();
  open(location.hash.slice(8),true);
  toast(tr('Kebun diperbarui dari tab lain.','Garden updated in another tab.'));
 });
 // A tab may stay open overnight. Do not replace a form while the user is typing.
 function checkToday(){
  if(!$('#gardenView').hidden&&!preview&&!dialog.open&&seenDay!==local())open(location.hash.slice(8),true);
 }
 document.addEventListener('visibilitychange',checkToday);
 setInterval(checkToday,60000);
 return {open,fromScan,clearTarget:()=>{target=null},targeted:()=>!!target,
  targetLabel:id=>target?tr('Tautkan ke tanaman','Link to plant'):store.read().data.links.some(link=>link.scanId===id)?tr('Buka di Kebun','Open in Garden'):tr('Tambah ke Kebun','Add to Garden'),
  linked:id=>store.read().data.links.some(link=>link.scanId===id)};
}

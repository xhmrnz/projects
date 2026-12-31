// Weights belong to an individual, on an observation day. The scale reading is
// independent of its optional image links and must survive losing either photo.
function createWeights({state,save,form,field,select,dayField,confirmAction,date,renderPlant,go}){
 const parts={shoot:tr('Tajuk tanpa akar','Shoots without roots'),whole:tr('Tanaman beserta akar','Whole plant with roots'),other:tr('Bagian lain','Other part')};
 const status={ready:tr('Siap ekspor','Ready to export'),unpaired:tr('Belum dipasangkan','Unpaired'),missing:tr('Foto tidak tersedia','Photo unavailable'),
  mismatch:tr('Periksa pasangan','Check pairing'),uncalibrated:tr('Tanpa kalibrasi','Uncalibrated'),edge:tr('Area menyentuh tepi','Touches edge')};
 const hints={
  ready:tr('Ukuran foto dan berat ini siap diekspor.','The photo measurements and weight are ready to export.'),
  unpaired:tr('Pilih foto atas dari galeri pada tanggal timbang. Kamu dapat menyimpan berat dulu.','Choose an overhead photo from the gallery taken on the weighing date. You can save the weight first.'),
  missing:tr('Pulihkan foto lewat impor Riwayat atau pilih foto lain.','Import a History backup to restore the photo or choose another one.'),
  mismatch:tr('Periksa kembali tanaman, tanggal, dan sudut foto.','Check the plant, date and photo angle.'),
  uncalibrated:tr('Gunakan hasil terukur dalam cm. Foto samping perlu garis tinggi yang dikonfirmasi.','Use measurements in cm. For side photos, confirm the height line.'),
  edge:tr('Gunakan foto dengan seluruh tanaman di dalam bingkai.','Use a photo with the entire plant in the frame.')
 };
 const fmt=new Intl.NumberFormat(uiLocale(),{maximumFractionDigits:3});
 const grams=n=>(n<.001?tr('< 0,001','< 0.001'):fmt.format(n))+' g';
 const badge=key=>'<span class="sampleBadge '+key+'">'+status[key]+'</span>';
 const readId=el=>el.value===''?null:Number(el.value);
 const value=id=>$('#'+id).value.trim();
 const reportView=$('#datasetView');
 const heading=p=>esc(p.name)+' · #'+esc(p.id.slice(0,8));
 const today=FloraDays.local;

 function detach(scanId){
  const {weights=[]}=state().data;
  if(!weights.some(w=>w.topId===scanId||w.sideId===scanId))return null;
  return weights.map(w=>{
   if(w.topId===scanId)return {...w,topId:null,sideId:null};
   if(w.sideId===scanId)return {...w,sideId:null};
   return w;
  });
 }
 function availableDay(plant,records){
  const last=records.find(w=>w.harvest);
  let day=last?FloraDays.shift(last.date,-1):today();
  const used=new Set(records.map(w=>w.date));
  while(day>=plant.planted&&used.has(day))day=FloraDays.shift(day,-1);
  return day>=plant.planted?day:null;
 }
 function edit(plant,old,after=renderPlant){
  const {data,scans}=state();
  const weights=data.weights||[];
  const last=weights.find(w=>w.plantId===plant.id&&w.harvest&&w.id!==old?.id);
  const labels=weights.filter(w=>w.plantId===plant.id);
  const dateValue=old?.date||availableDay(plant,labels);
  const part=old?.part||labels[0]?.part||'shoot';
  const dateControl=dayField('weightDate',tr('Tanggal timbang','Weighing date'),dateValue,plant.planted);
  const weightText=old?old.grams.toLocaleString(uiLocale(),{useGrouping:false,maximumSignificantDigits:17}):'';
  const body='<p class="weightPlant">'+heading(plant)+'</p>'+
   '<div class="gardenFields">'+dateControl+field('weightTime',tr('Jam lokal (opsional)','Local time (optional)'),old?.time||'','type="time"')+'</div>'+
   '<div class="gardenFields">'+field('weightGrams',tr('Berat segar (g)','Fresh weight (g)'),weightText,'inputmode="decimal" required maxlength="22" autocomplete="off" placeholder="'+tr('Contoh 125,5','e.g. 125.5')+'"')+
    select('weightPart',tr('Bagian yang ditimbang','Plant part weighed'),Object.entries(parts),part)+'</div>'+
   '<p class="weightHelp">'+tr('Timbang tanpa pot, media tanam, atau air bebas.','Weigh without the pot, growing medium or excess water.')+'</p>'+
   '<label class="gardenCheck"><input type="checkbox" id="weightHarvest"'+(old?.harvest?' checked':'')+
    '>'+tr('Panen akhir · hentikan pengingat perawatan','Final harvest · stop care reminders')+'</label>'+
   '<h3>'+tr('Foto pengukuran','Measurement photos')+'</h3><p class="weightHelp">'+tr('Pilih foto tanaman ini yang diambil pada hari timbang, sebelum dipanen.','Choose photos of this plant taken on the weighing date before harvest.')+'</p>'+
   '<div class="gardenFields">'+select('weightTop',tr('Foto atas','Overhead photo'),[])+select('weightSide',tr('Foto samping (opsional)','Side photo (optional)'),[])+'</div>'+
   '<div id="weightPair" role="status"></div>'+
   field('weightNote',tr('Catatan (opsional)','Notes (optional)'),old?.note||'','maxlength="180" placeholder="'+tr('Misalnya, bagian yang ditimbang','e.g. which part you weighed')+'"');
  form(old?tr('Ubah berat','Edit weight'):tr('Catat berat','Record weight'),body,'weightSubmit',old?tr('Simpan perubahan','Save changes'):tr('Simpan berat','Save weight'),()=>{
   const raw=value('weightGrams').replace(',','.');
   if(!/^(?:\d+\.?\d*|\.\d+)$/.test(raw)||!(Number(raw)>0&&Number(raw)<=1000000)){
    throw Error(tr('Masukkan berat lebih dari 0 hingga 1.000.000 g. Gunakan koma atau titik sebagai tanda desimal.','Enter a weight greater than 0 and up to 1,000,000 g. Use a period or comma as the decimal separator.'));
   }
   const w={...draft(),id:old?.id||crypto.randomUUID(),grams:Number(raw),time:value('weightTime'),
    part:value('weightPart'),harvest:$('#weightHarvest').checked,note:value('weightNote')};
   save({...data,weights:[w,...weights.filter(item=>item.id!==w.id)]});
   after();
   toast(w.harvest?tr('Panen akhir disimpan. Pengingat perawatan dihentikan.','Final harvest saved. Care reminders stopped.'):tr('Berat aktual disimpan.','Measured weight saved.'));
  });
  const day=$('#weightDate'),top=$('#weightTop'),side=$('#weightSide');
  if(last){
   day.max=FloraDays.shift(last.date,-1);
   $('#weightHarvest').disabled=true;
   $('#weightHarvest').nextSibling.textContent=tr('Panen akhir sudah dicatat pada ','Final harvest was already recorded on ')+date(last.date)+'.';
  }
  function draft(){
   return {plantId:plant.id,date:day.value,topId:readId(top),sideId:readId(side)};
  }
  function choices(el,links,placeholder,original){
   const options=[new Option(placeholder,'')];
   links.forEach(({scanId},i)=>{
    const entry=scans.get(scanId),m=entry?.segment?.measurement;
    const size=el===top?m?.areaCm2:m?.ruler?.distanceCm;
    const label=!entry?tr('Foto hilang','Missing photo'):size?physicalValue(size,el===top?'cm²':'cm'):tr('Tanpa ukuran','No measurements');
    const opt=new Option('#'+(i+1)+' · '+label,String(scanId));
    opt.disabled=!entry&&scanId!==original;
    options.push(opt);
   });
   el.replaceChildren(...options);
   if(original!=null&&old?.date===day.value)el.value=String(original);
  }
  function showPair(){
   const w=draft();
   const info=$('#weightPair');
   const linkable=top.options.length>1;
   const images=[w.topId,w.sideId].map(id=>id==null?null:scans.get(id)).filter(Boolean);
   const issue=FloraDataset.pairStatus(w,data.links,scans);
   const text=!linkable?tr('Belum ada foto atas di galeri pada tanggal ini. Berat tetap bisa disimpan.','No overhead photo in the gallery for this date. You can still save the weight.'):hints[issue];
   info.innerHTML=images.map(o=>'<img alt="'+tr('Pratinjau foto terpilih','Selected photo preview')+'" src="'+esc(o.pic)+'">').join('')+
    '<span>'+esc(text)+(old?.topId!=null&&w.topId===null?tr(' Tautan lama akan dilepas.',' The previous photo will be unlinked.'):'')+'</span>';
  }
  function updateSide(){
   side.disabled=top.value===''||side.options.length===1;
   if(side.disabled)side.value='';
   showPair();
  }
  function refresh(){
   const links=data.links.filter(l=>l.plantId===plant.id&&l.date===day.value);
   choices(top,links.filter(l=>l.view==='top'),tr('Tanpa foto','No photo'),old?.topId);
   choices(side,links.filter(l=>l.view==='side'&&l.height),tr('Tanpa tinggi','No height'),old?.sideId);
   updateSide();
  }
  day.oninput=refresh;
  top.onchange=updateSide;
  side.onchange=showPair;
  refresh();
  if(old){
   $('#details').insertAdjacentHTML('beforeend',button('weightRemove',tr('Hapus penimbangan','Delete weight'),'Trash2','gardenDanger'));
   on('weightRemove',()=>confirmAction(tr('Hapus penimbangan?','Delete weight?'),grams(old.grams)+tr(' pada ',' on ')+date(old.date)+
    tr(' akan dihapus. Foto tetap di galeri.',' will be deleted. Photos will stay in the gallery.')+(old.harvest?tr(' Jadwal perawatan diaktifkan kembali.',' Care reminders will resume.'):''),
    'confirmWeightRemove',tr('Hapus penimbangan','Delete weight'),()=>{
     save({...data,weights:weights.filter(w=>w.id!==old.id)});
     after();
     toast(tr('Penimbangan dihapus.','Weight deleted.'));
    }));
  }
 }
 function profile(plant,preview){
  const {data,scans}=state();
  const records=preview?[]:FloraDataset.rows(data,scans).filter(r=>r.plant.id===plant.id);
  const labels=records.map(r=>r.weight);
  const settled=labels.some(w=>w.harvest);
  const btn=button('weightAdd',settled?tr('Catat berat sebelumnya','Record earlier weight'):tr('Catat berat','Record weight'),'Bookmark','primary');
  const list=records.map(({weight:w,status:key})=>'<button type="button" data-weight="'+w.id+'">'+
    '<span><b>'+grams(w.grams)+'</b><small>'+date(w.date)+(w.time?' · '+w.time:'')+'</small></span>'+
    '<span class="weightPartName">'+parts[w.part]+(w.harvest?tr(' · Panen akhir',' · Final harvest'):'')+'</span>'+badge(key)+icons.ChevronRight+'</button>').join('');
  const intro=preview?tr('Buka contoh dataset untuk melihat pasangan foto dan berat simulasi.','Open the sample dataset to see simulated photos paired with weights.'):
   tr('Masukkan berat hasil timbangan, lalu pasangkan dengan foto dari hari yang sama.','Enter a measured weight and pair it with a photo from the same day.');
  $('#weightPanel').innerHTML='<div class="gardenSubhead"><h2>'+tr('Berat dan panen','Weight and harvest')+'</h2><div class="weightActions">'+
    button('plantDataset',preview?tr('Contoh dataset','Sample dataset'):tr('Dataset berat','Weight dataset'),'Grid2X2')+(preview||!availableDay(plant,labels)?'':btn)+'</div></div>'+
    (list?'':'<p>'+intro+'</p>')+'<div id="weightRows">'+list+'</div>';
  on('plantDataset',()=>location.hash=preview?'#dataset/demo':'#dataset');
  if(preview)return;
  if($('#weightAdd'))on('weightAdd',()=>edit(plant));
  $('#weightRows').onclick=e=>{
   const id=e.target.closest('[data-weight]')?.dataset.weight;
   if(id)edit(plant,records.find(r=>r.weight.id===id).weight);
  };
 }
 function report(demo){
  const {data,scans}=state();
  reportView.hidden=false;
  FloraDatasetView.render(reportView,demo?null:FloraDataset.rows(data,scans),{
   parts,badge,grams,date,go,edit:(plant,weight)=>edit(plant,weight,()=>report(false)),plantCount:data.plants.length
  });
 }
 return {profile,report,detach,grams};
}

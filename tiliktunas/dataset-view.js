// The demo is a presentation-only fixture. It has no garden writes or export path.
globalThis.FloraDatasetView=(()=>{
 const num=new Intl.NumberFormat(uiLocale(),{maximumFractionDigits:2});
 const metrics={area_cm2:[tr('Luas proyeksi','Projected area'),'cm²'],width_cm:[tr('Lebar','Width'),'cm'],height_cm:[tr('Tinggi','Height'),'cm'],age_days:[tr('Umur','Age'),tr('hari','days')]};
 const featureLabel=(f,k)=>num.format(f[k])+' '+metrics[k][1];
 function example(){
  const today=FloraDays.local();
  return [95.5,112,101.2,128,145.4,139,180.6,175,210,167.4].map((grams,i)=>{
   const day=FloraDays.shift(today,-Math.floor(i/2)),age=24+i;
   const plant={id:'pot-'+(i+1),name:tr('Selada ','Lettuce ')+String.fromCharCode(65+i),species:'Lactuca sativa',planted:FloraDays.shift(day,-age)};
   const weight={id:'demo-'+i,date:day,part:'shoot',harvest:true,grams};
   const status=i===9?'unpaired':i===8?'edge':'ready';
   const features=status==='ready'?{age_days:age,area_cm2:128+15*i,width_cm:14+i*.87,height_cm:i%3?9+i*.6:null}:null;
   return {weight,plant,status,features};
  });
 }
 function render(root,rows,{parts,badge,grams,date,go,edit,plantCount}){
  const demo=rows===null;
  const previous=new Map(Array.from(root.querySelectorAll('select'),el=>[el.id,el.value]));
  if(demo)rows=example();
  const allSpecies=[...new Set(rows.map(r=>r.plant.species).filter(Boolean))].sort((a,b)=>a.localeCompare(b,uiLocale()));
  const option=(key,label)=>'<option value="'+esc(key)+'">'+esc(label)+'</option>';
  const menu=(id,description,choices)=>'<select id="'+id+'" aria-label="'+description+'">'+option('',description)+
   choices.map(([key,label])=>option(key,label)).join('')+'</select>';
  const empty=!rows.length;
  root.innerHTML='<div class="gardenBar">'+button('datasetBack',tr('Alat lanjutan','Advanced tools'),'ArrowRight')+
   (demo?button('exitDatasetDemo',tr('Tutup contoh','Close demo'),'X'):button('datasetDemo',tr('Lihat contoh','View demo'),'Eye'))+'</div>'+
   '<div class="dsHeader"><div><h1>'+tr('Dataset berat','Weight dataset')+'</h1><p>'+tr('Pasangan berat segar dan ukuran tanaman pada hari yang sama.','Fresh weights paired with plant measurements taken on the same day.')+'</p></div>'+
   '<div class="dsActions">'+button('datasetModel',tr('Estimasi berat','Weight estimate'),'Sprout')+
   (demo?'':button('datasetCsv',tr('Unduh CSV','Download CSV'),'Upload','primary'))+'</div></div>'+
   (demo?'<p class="gardenDemoFlag">'+tr('Contoh simulasi · Semua angka di sini hanya untuk mencoba laporan. Data ini tidak disimpan atau diekspor.','Demo · These figures let you explore the report. No sample data is saved or exported.')+'</p>':'')+
   (empty?'<div class="dsEmpty"><div>'+icons.Sprout+'<h2>'+tr('Mulai dari hasil timbangan','Start by weighing a plant')+'</h2>'+
    '<p>'+tr('Di profil tanaman, pilih <b>Catat berat</b>. Masukkan berat segar dalam gram dan pilih foto terukur dari atas pada tanggal yang sama.','In the plant profile, select <b>Record weight</b>. Enter the fresh weight in grams and choose a measured overhead photo from the same day.')+'</p>'+
    button('datasetStart',plantCount?tr('Pilih tanaman','Choose a plant'):tr('Buka Kebun','Open Garden'),'ArrowRight','primary')+'</div></div>':
    '<div class="dsTools">'+menu('dsSpecies',tr('Semua spesies','All species'),allSpecies.map(s=>[s,s]))+
    menu('dsPart',tr('Semua bagian','All plant parts'),Object.entries(parts))+
    menu('dsStage',tr('Semua tahap','All stages'),[['final',tr('Panen akhir','Final harvest')],['other',tr('Sebelum panen akhir','Before final harvest')]])+
    menu('dsStatus',tr('Semua status','All statuses'),[['ready',tr('Siap ekspor','Ready to export')],['pending',tr('Perlu diperiksa','Needs review')]])+'</div>'+
    '<div id="dsSummary" role="status"></div>'+
    '<div class="dsReview"><section class="gardenPanel"><div class="gardenSubhead"><h2>'+tr('Berat dan ukuran','Weight and size')+'</h2>'+
     '<select aria-label="'+tr('Sumbu mendatar','Horizontal axis')+'" id="dsFeature">'+Object.entries(metrics).map(([k,m])=>option(k,m[0])).join('')+'</select></div>'+
     '<div id="dsPlot"></div></section><section class="gardenPanel dsNotes"><h2>'+tr('Kesiapan data','Data readiness')+'</h2><div id="dsQuality"></div></section></div>'+
    '<div class="dsTableHead"><h2>'+tr('Penimbangan','Weight records')+'</h2><span id="dsTotal"></span></div>'+
    '<div id="datasetRows"></div>'+
    '<p class="dsFoot">'+(demo?tr('Simulasi ini terpisah dari semua data tanaman pribadi.','This demo keeps your plant records separate.'):
     tr('Pilih catatan untuk mengubah pasangan foto. CSV hanya berisi baris siap ekspor sesuai filter, termasuk ID, spesies, media tanam dan tanggal. Foto, nama tanaman, lokasi dan catatan pribadi tidak disertakan.','Select a record to change the linked photo. The CSV includes only exportable rows that match your filters, with IDs, species, growing media and dates. It excludes photos, plant names, locations and personal notes.'))+'</p>');
  on('datasetBack',()=>location.hash='#tools');
  on('datasetModel',()=>location.hash=demo?'#model/demo':'#model');
  if(demo)on('exitDatasetDemo',()=>location.hash='#dataset');
  else on('datasetDemo',()=>location.hash='#dataset/demo');
  const download=$('#datasetCsv');
  if(empty){
   download.disabled=true;
   on('datasetStart',()=>go());
   return;
  }
  const filters=[$('#dsSpecies'),$('#dsPart'),$('#dsStage'),$('#dsStatus')];
  const feature=$('#dsFeature'),list=$('#datasetRows');
  for(const el of [...filters,feature]){
   const value=previous.get(el.id);
   if(value&&Array.from(el.options).some(o=>o.value===value))el.value=value;
  }
  let ready=[],subset=[];
  function draw(){
   const [species,part,stage,status]=filters.map(f=>f.value);
   subset=rows.filter(r=>(!species||r.plant.species===species)&&(!part||r.weight.part===part)&&
    (!stage||r.weight.harvest===(stage==='final'))&&(!status||((r.status==='ready')===(status==='ready'))));
   ready=subset.filter(r=>r.status==='ready');
   const harvest=subset.filter(r=>r.weight.harvest);
   const individuals=new Set(ready.map(r=>r.plant.id)).size;
   const sum=harvest.reduce((acc,r)=>acc+r.weight.grams,0);
   if(download){
    download.disabled=!ready.length;
    download.innerHTML=icons.Upload+tr('Unduh CSV','Download CSV')+(ready.length?' ('+ready.length+')':'');
   }
   $('#dsSummary').innerHTML=[
    [tr('Siap ekspor','Ready to export'),ready.length,tr('dari ','of ')+subset.length+tr(' penimbangan',subset.length===1?' weighing':' weighings')],
    [tr('Tanaman unik','Distinct plants'),individuals,tr('dalam data siap ekspor','in exportable records')],
    [tr('Perlu diperiksa','Needs review'),subset.length-ready.length,tr('belum masuk CSV','excluded from the CSV')],
    [tr('Berat panen akhir','Final harvest weight'),harvest.length?grams(sum):'—',harvest.length+tr(' tanaman sesuai filter',harvest.length===1?' matching plant':' matching plants')]
   ].map(([label,value,note])=>'<div><span>'+label+'</span><strong>'+esc(value)+'</strong><small>'+note+'</small></div>').join('');
   const issues=['unpaired','edge','uncalibrated','missing','mismatch'].map(k=>{
    const count=subset.filter(r=>r.status===k).length;
    return count?'<div>'+badge(k)+'<b>'+count+'</b></div>':'';
   }).join('');
   const mixed=new Set(ready.map(r=>r.weight.part)).size>1;
   $('#dsQuality').innerHTML='<div>'+badge('ready')+'<b>'+ready.length+'</b></div>'+issues+
    '<p>'+tr('Gunakan foto atas terkalibrasi. Foto samping opsional dan perlu konfirmasi tinggi. Pastikan seluruh tanaman terlihat di setiap foto yang dipilih.','Use calibrated overhead photos. Side views are optional and require height confirmation. Make sure the whole plant is visible in each photo.')+'</p>'+
    (mixed?'<p class="warning">'+tr('Bagian yang ditimbang berbeda. Saring satu bagian sebelum melatih model.','These weights cover different plant parts. Filter by one part before training a model.')+'</p>':'')+
    '<p>'+tr('Gunakan <b>weight_g</b> sebagai target. Pisahkan data latih dan uji menurut <b>plant_id</b> agar tanaman yang sama tidak masuk kedua kelompok.','Use <b>weight_g</b> as the target. Split training and test data by <b>plant_id</b> so the same plant never appears in both sets.')+'</p>';
   $('#dsTotal').textContent=subset.length+tr(' dari ',' of ')+rows.length+tr(' catatan',rows.length===1?' record':' records');
   list.innerHTML=subset.map(({plant,weight:w,status,features:f})=>
    '<button data-weight="'+w.id+'"'+(demo?' disabled':'')+'><span><b>'+esc(plant.name)+'</b><small>#'+esc(plant.id.slice(0,8))+' · '+date(w.date)+'</small></span>'+
    '<span><b>'+esc(grams(w.grams))+'</b><small>'+parts[w.part]+(w.harvest?tr(' · Panen akhir',' · Final harvest'):'')+'</small></span>'+
    '<span class="dsArea">'+(f?featureLabel(f,'area_cm2'):'—')+'<small>'+tr('Luas proyeksi','Projected area')+'</small></span>'+
    badge(status)+(demo?'':icons.ChevronRight)+'</button>').join('')||
    '<div class="empty"><h2>'+tr('Tidak ada catatan yang sesuai','No matching records')+'</h2>'+button('dsReset',tr('Hapus filter','Clear filters'),'RotateCcw')+'</div>';
   if(!subset.length)on('dsReset',()=>{filters.forEach(f=>f.value='');draw()});
   plot();
  }
  function plot(){
   const area=$('#dsPlot'),k=feature.value;
   const points=ready.filter(r=>Number.isFinite(r.features[k]));
   if(!points.length){
    area.innerHTML='<p class="dsNoData">'+(ready.length?tr('Belum ada tinggi terkonfirmasi untuk pilihan ini.','No confirmed heights for this selection.'):tr('Belum ada pasangan siap ekspor untuk pilihan ini.','No exportable pairs for this selection.'))+'</p>';
    return;
   }
   const maxX=points.reduce((v,r)=>Math.max(v,r.features[k]),1)*1.12;
   const maxY=points.reduce((v,r)=>Math.max(v,r.weight.grams),1)*1.12;
   const compact=new Intl.NumberFormat(uiLocale(),{notation:'compact',maximumFractionDigits:1});
   const axes=(max,i)=>(max>=1000?compact:num).format(max*i/4);
   const dots=points.map((r,i)=>{
    const x=r.features[k]/maxX*100,y=r.weight.grams/maxY*100;
    const desc=r.plant.name+' · '+date(r.weight.date)+' · '+featureLabel(r.features,k)+' · '+grams(r.weight.grams);
    return '<button type="button" style="left:'+x+'%;bottom:'+y+'%" data-point="'+i+'" aria-label="'+esc(desc)+'" title="'+esc(desc)+'"></button>';
   }).join('');
   area.innerHTML='<div class="dsYAxis">'+tr('Berat segar (g)','Fresh weight (g)')+'</div><div class="dsGraph">'+
    '<div class="dsTicks">'+[4,3,2,1,0].map(i=>'<span>'+axes(maxY,i)+'</span>').join('')+'</div>'+
    '<div class="dsDots">'+dots+'</div><div class="dsXTicks">'+[0,1,2,3,4].map(i=>'<span>'+axes(maxX,i)+'</span>').join('')+'</div></div>'+
    '<div class="dsAxis">'+metrics[k][0]+' ('+metrics[k][1]+') · '+points.length+tr(' titik',points.length===1?' point':' points')+'</div><output id="dsReading"></output>';
   function pick(btn){
    if(!btn?.hasAttribute('data-point'))return;
    area.querySelector('[aria-current]')?.removeAttribute('aria-current');
    btn.setAttribute('aria-current','true');
    $('#dsReading').textContent=btn.title;
   }
   const dotsLayer=area.querySelector('.dsDots');
   dotsLayer.addEventListener('focusin',e=>pick(e.target));
   dotsLayer.onclick=dotsLayer.onpointerover=e=>pick(e.target);
   pick(area.querySelector('[data-point]'));
  }
  feature.onchange=plot;
  filters.forEach(f=>f.onchange=draw);
  list.onclick=e=>{
   if(demo)return;
   const id=e.target.closest('[data-weight]')?.dataset.weight;
   const r=rows.find(row=>row.weight.id===id);
   if(r)edit(r.plant,r.weight);
  };
  if(download)download.onclick=()=>{
   if(demo||!ready.length)return;
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([FloraDataset.csv(ready)],{type:'text/csv;charset=utf-8'}));
   a.download='tiliktunas-dataset-berat-'+FloraDays.local()+'.csv';
   a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  draw();
 }
 return Object.freeze({render,example});
})();

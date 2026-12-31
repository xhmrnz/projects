// Fits live only on this screen. Navigating away or receiving a storage
// change discards the fit, including any estimate based on the old data.
globalThis.FloraModelView=(()=>{
 const labels={shoot:tr('Tajuk tanpa akar','Shoots without roots'),whole:tr('Tanaman beserta akar','Whole plant with roots')};
 const number=new Intl.NumberFormat(uiLocale(),{maximumFractionDigits:2});
 const precise=new Intl.NumberFormat(uiLocale(),{maximumSignificantDigits:6});
 const inputNumber=new Intl.NumberFormat(uiLocale(),{useGrouping:false,maximumSignificantDigits:17});
 const num=n=>!Number.isFinite(n)?'—':n!==0&&Math.abs(n)<.01?(Math.abs(n)<1e-9?'≈ 0':precise.format(n)):number.format(n);
 const grams=n=>num(n)+' g';
 const area=n=>num(n)+' cm²';
 const option=(value,label)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>';
 function bounds(m){
  const low=Math.ceil(m.minArea*100)/100,high=Math.floor(m.maxArea*100)/100;
  return (low<high?num(low)+'–'+num(high):inputNumber.format(m.minArea)+'–'+inputNumber.format(m.maxArea))+' cm²';
 }
 function simulation(){
  return FloraDatasetView.example().filter(r=>r.status==='ready').map(({weight,plant,features,status})=>({
   plant,weight,status,features:{...features,plant_id:plant.id,species:plant.species,part:weight.part,weight_g:weight.grams}
  }));
 }

 function render(root,garden,date){
  const demo=garden===null;
  const rows=demo?simulation():FloraDataset.rows(garden.data,garden.scans);
  const groups=new Map();
  let skipped=0;
  for(const r of rows){
   const {species,part}=r.features||{};
   if(!FloraModel.eligible(r,species,part)){skipped++;continue}
   if(!groups.has(species))groups.set(species,{shoot:new Set(),whole:new Set()});
   groups.get(species)[part].add(r.features.plant_id);
  }
  const size=s=>Math.max(groups.get(s).shoot.size,groups.get(s).whole.size);
  const species=[...groups.keys()].sort((a,b)=>size(b)-size(a)||a.localeCompare(b,uiLocale()));
  const min=FloraModel.minPlants;
  root.hidden=false;
  root.innerHTML='<div class="gardenBar">'+button('modelBack',tr('Dataset berat','Weight dataset'),'ArrowRight')+
   (demo?button('exitModelDemo',tr('Tutup contoh','Close demo'),'X'):button('modelDemo',tr('Coba simulasi','Try demo'),'Eye'))+'</div>'+
   '<div class="dsHeader"><div><h1>'+tr('Estimasi berat','Weight estimate')+'</h1><p>'+tr('Perkirakan berat segar dari luas proyeksi tanaman pada foto atas.','Estimate fresh weight from projected plant area in an overhead photo.')+'</p></div></div>'+
   (demo?'<p class="gardenDemoFlag"><b>'+tr('Simulasi selada','Lettuce demo')+'</b>'+tr(' · Model ini dilatih dengan ',' · This model was trained on ')+rows.length+tr(' tanaman contoh. Data Kebun tetap terpisah dan model simulasi tidak bisa diekspor.',' sample plants. Garden data stays separate and the demo model cannot be exported.')+'</p>':
   !species.length?'<div id="modelEmpty" class="dsEmpty"><div>'+icons.Sprout+'<h2>'+tr('Kumpulkan hasil timbang','Collect weight measurements')+'</h2>'+
    '<p>'+tr('Siapkan foto atas terkalibrasi dan berat pada hari yang sama untuk minimal ','Pair a calibrated overhead photo with a weight recorded on the same day for at least ')+'<b>'+min+tr(' tanaman berbeda',' distinct plants')+'</b>'+tr('. Isi spesies di profil. Timbang tajuk tanpa akar atau tanaman beserta akar secara konsisten.','. Enter the species in each profile. Consistently weigh either the shoots without roots or the whole plant with roots.')+'</p>'+
    (skipped?'<p>'+skipped+tr(' catatan belum sesuai. Periksa status foto, spesies dan bagian yang ditimbang di dataset.',(skipped===1?' record is ineligible. ':' records are ineligible. ')+'Check the photo status, species and plant part in the dataset.')+'</p>':'')+
    button('modelStart',tr('Buka Kebun','Open Garden'),'ArrowRight','primary')+'</div></div>':
    '<div class="gardenPanel modelSetup"><label>'+tr('Spesies','Species')+'<select id="modelSpecies">'+species.map(s=>option(s,s)).join('')+'</select></label>'+
     '<label>'+tr('Bagian yang ditimbang','Plant part weighed')+'<select id="modelPart">'+Object.entries(labels).map(([v,t])=>option(v,t)).join('')+'</select></label>'+
     '<div id="modelCount" role="status"></div>'+button('modelTrain',tr('Latih model','Train model'),'Sprout','primary')+'</div>'+
    '<p class="modelHint" id="modelHint"></p>')+
   '<section id="modelResult" aria-label="'+tr('Hasil model','Model results')+'" hidden></section>';
  on('modelBack',()=>location.hash=demo?'#dataset/demo':'#dataset');
  const result=$('#modelResult');
  if(demo){
   on('exitModelDemo',()=>location.hash='#model');
   result.hidden=false;
   return showReport(result,FloraModel.train(rows,{species:species[0],part:'shoot'}),null,date);
  }
  on('modelDemo',()=>location.hash='#model/demo');
  if(!species.length){
   on('modelStart',()=>location.hash='#garden');
   return;
  }
  const s=$('#modelSpecies'),part=$('#modelPart'),train=$('#modelTrain');
  function reset(){
   result.hidden=true;
   result.replaceChildren();
   const plants=groups.get(s.value)[part.value].size;
   const count=rows.filter(row=>FloraModel.eligible(row,s.value,part.value)).length;
   $('#modelCount').innerHTML='<b>'+plants+tr(' tanaman',plants===1?' plant':' plants')+'</b><small>'+count+tr(' penimbangan',count===1?' weighing':' weighings')+'</small>';
   train.disabled=plants<min;
   $('#modelHint').textContent=train.disabled?
    tr('Perlu ','Add ')+(min-plants)+tr(' tanaman lagi. Syarat awal percobaan ini adalah ',(min-plants===1?' more plant. ':' more plants. ')+'This experiment requires ')+min+tr(' tanaman berbeda untuk spesies dan bagian yang sama.',' distinct plants of the same species with the same part weighed.'):
    tr('Pelatihan mencakup semua pasangan siap ekspor untuk pilihan ini. Filter laporan tidak berlaku di sini. Model hanya aktif di halaman ini.','Training uses every exportable pair for this selection, regardless of report filters. The model stays active only on this page.');
  }
  function selectSpecies(){
   const g=groups.get(s.value);
   part.value=g.whole.size>g.shoot.size?'whole':'shoot';
   reset();
  }
  function fit(){
   const report=FloraModel.train(rows,{species:s.value,part:part.value});
   result.hidden=false;
   if(!report.model){
    result.innerHTML='<p class="modelWarning" role="alert">'+tr('Luas foto belum cukup bervariasi untuk diuji. Periksa ukuran dan tambahkan tanaman dengan luas berbeda.','The measured areas vary too little to test the model. Check the measurements and add plants of different sizes.')+'</p>';
    return;
   }
   showReport(result,report,garden,date);
  }
  s.onchange=selectSpecies;
  part.onchange=reset;
  train.onclick=fit;
  selectSpecies();
 }

 function showReport(root,report,garden,date){
  const {model:m,metrics,baseline,plants,count,status}=report;
  const stats=[
   ['mae',tr('Galat regresi','Regression error'),grams(metrics.mae),tr('Rata-rata mutlak (MAE)','Mean absolute error (MAE)')],
   ['baseline',tr('Galat acuan','Baseline error'),grams(baseline.mae),tr('MAE rata-rata berat','MAE of the mean weight')],
   ['rmse','RMSE',grams(metrics.rmse),tr('Peka pada galat besar','Sensitive to large errors')],
   ['r2','R²',num(metrics.r2),metrics.r2===null?tr('Berat tidak bervariasi','Weights do not vary'):tr('Nilai ideal 1','Ideal value 1')]
  ];
  const ready=status==='ready';
  const formula=tr('Berat (g) ≈ ','Weight (g) ≈ ')+precise.format(m.intercept)+(m.slope<0?' − ':' + ')+precise.format(Math.abs(m.slope))+tr(' × luas (cm²)',' × area (cm²)');
  root.innerHTML='<div id="modelStats" role="status">'+stats.map(([key,label,value,help])=>
    '<div><span>'+label+'</span><strong data-metric="'+key+'">'+value+'</strong><small>'+help+'</small></div>').join('')+'</div>'+
   (ready?'':'<p class="modelWarning" role="alert">'+tr('Estimasi dan ekspor dinonaktifkan. ','Estimates and export are disabled. ')+
    (m.slope<=0?tr('Berat tidak meningkat seiring luas pada data ini.','Weight does not increase with area in this dataset.'):tr('Galat rata-rata regresi belum lebih kecil dari pembanding.','The regression error is no lower than the baseline error.'))+
    tr(' Periksa kalibrasi, bagian yang ditimbang, dan variasi ukuran tanaman.',' Check the calibration, plant part and range of plant sizes.')+'</p>')+
   '<div class="modelReview"><section class="gardenPanel modelGraph"><div class="gardenSubhead"><h2>'+tr('Hasil uji silang','Cross-validation results')+'</h2>'+
   '<select id="modelSeries" aria-label="'+tr('Seri pada grafik','Chart series')+'"><option value="predicted">'+tr('Regresi linear','Linear regression')+'</option><option value="baseline">'+tr('Rata-rata','Mean')+'</option></select></div>'+
   '<div id="modelPlot"></div><p>'+tr('Garis putus-putus menunjukkan perkiraan yang tepat. Pilih titik untuk melihat selisihnya.','The dashed line marks perfect predictions. Select a point to see its error.')+'</p></section>'+
   '<section class="gardenPanel" id="modelTry"></section></div>'+
   '<div class="gardenPanel modelNotes"><div class="gardenSubhead"><h2>'+tr('Cara membaca hasil','How to read the results')+'</h2>'+
   (garden&&ready?button('modelExport',tr('Unduh model JSON','Download model JSON'),'Upload'):'')+'</div>'+
   '<p>'+tr('Setiap putaran menyisihkan satu tanaman beserta semua tanggalnya. TilikTunas menguji regresi dan rata-rata berat tanaman lain pada tanaman yang disisihkan. Angka di atas merangkum ','Each round holds out one plant and all its observations. TilikTunas tests both the regression and the mean weight of the other plants against that plant. These results summarize ')+count+tr(' penimbangan dari ',' weighings across ')+plants+tr(' tanaman. Makin kecil MAE, makin dekat perkiraan dengan timbangan.',' plants. A lower MAE means the predictions are closer to the measured weights.')+'</p>'+
   '<p>'+tr('Ini uji internal. Akurasi pada tanaman baru tetap perlu diperiksa dengan timbangan. Galat rata-rata tidak menunjukkan batas kesalahan satu prediksi.','This is an internal test. Check predictions on new plants with a scale. An average error does not bound the error of any one prediction.')+'</p>'+
   (garden&&ready?'<p>'+tr('JSON berisi spesies, bagian, koefisien, rentang luas dan ringkasan evaluasi. Foto dan catatan tiap tanaman tetap di Kebun.','The JSON file contains the species, plant part, coefficients, area range and evaluation summary. Individual photos and records stay in Garden.')+'</p>':'')+
   '<details id="modelDetails"><summary>'+tr('Rumus dan rincian tiap penimbangan','Formula and individual measurements')+'</summary><p>'+tr('Regresi yang dihitung dari seluruh pilihan memakai rumus berikut dengan koefisien dibulatkan. Setiap titik uji memakai rumus yang dilatih tanpa tanaman itu.','The equation below uses all selected records and rounded coefficients. Each test point uses a model trained without that plant.')+'</p>'+
   '<div class="modelFormula">'+esc(formula)+'</div><div id="modelTable"></div></details></div>';
  const chart=()=>drawPlot(report.points,$('#modelSeries').value,date);
  $('#modelSeries').onchange=chart;
  chart();
  if(ready)estimator(garden,report,date);
  else $('#modelTry').innerHTML='<h2>'+tr('Periksa data','Check your data')+'</h2><p>'+tr('Untuk mencoba perkiraan berat, gunakan data dengan kemiringan regresi positif dan MAE lebih rendah daripada pembanding.','To estimate weight, the regression needs a positive slope and a lower MAE than the baseline.')+'</p>'+
    '<p>'+tr('Tambahkan pengamatan baru dari tanaman lain dengan teknik pengambilan foto yang sama.','Add observations from other plants using the same photography technique.')+'</p>';
  if(garden&&ready)on('modelExport',()=>download(report));
  $('#modelDetails').ontoggle=e=>{
   if(e.target.isConnected&&e.target.open&&!$('#modelTable').children.length)table(report.points,date,0);
  };
 }
 function drawPlot(points,key,date){
  const root=$('#modelPlot');
  let min=Infinity,max=-Infinity;
  for(const p of points){
   min=Math.min(min,p.actual,p.predicted,p.baseline);
   max=Math.max(max,p.actual,p.predicted,p.baseline);
  }
  const pad=.09*(max-min)||1;
  min-=pad;
  max+=pad;
  const pos=n=>(n-min)/(max-min)*100;
  const tick=new Intl.NumberFormat(uiLocale(),{notation:'compact',maximumSignificantDigits:3});
  const ticks=[0,1,2,3,4].map(i=>'<span>'+tick.format(min+i*(max-min)/4)+'</span>');
  // Cap interactive marks on small devices. The table and scores use every row.
  const n=Math.min(points.length,200);
  const dots=Array.from({length:n},(_,i)=>{
   const j=Math.round(i*(points.length-1)/(n-1)),p=points[j];
   const title=p.row.plant.name+' · '+date(p.row.weight.date)+tr(' · Aktual ',' · Actual ')+grams(p.actual)+tr(' · Perkiraan ',' · Predicted ')+grams(p[key]);
   return '<button type="button" style="left:'+pos(p.actual)+'%;bottom:'+pos(p[key])+'%" data-sample="'+j+'" aria-label="'+esc(title)+'" title="'+esc(title)+'"></button>';
  }).join('');
  root.innerHTML='<div class="dsYAxis">'+tr('Perkiraan (g)','Predicted (g)')+'</div><div class="dsGraph">'+
   '<div class="dsTicks">'+[...ticks].reverse().join('')+'</div><div class="dsDots">'+
   '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 100 L100 0" stroke="#789482" stroke-width="1.5" stroke-dasharray="5 5" vector-effect="non-scaling-stroke"/></svg>'+
   dots+'</div><div class="dsXTicks">'+ticks.join('')+'</div></div>'+
   '<div class="dsAxis">'+tr('Berat aktual (g) · ','Actual weight (g) · ')+n+(n<points.length?tr(' dari ',' of ')+points.length:'')+tr(' titik',' points')+'</div>'+
   '<output id="modelReading"></output>';
  function choose(target){
   if(!target?.matches('button[data-sample]'))return;
   const p=points[Number(target.dataset.sample)];
   root.querySelector('[aria-current]')?.removeAttribute('aria-current');
   target.setAttribute('aria-current','true');
   $('#modelReading').textContent=target.title+tr(' · Selisih mutlak ',' · Absolute error ')+grams(Math.abs(p[key]-p.actual));
  }
  const dotsLayer=root.querySelector('.dsDots');
  dotsLayer.addEventListener('focusin',e=>choose(e.target));
  dotsLayer.onclick=dotsLayer.onpointerover=e=>choose(e.target);
  choose(root.querySelector('[data-sample]'));
 }

 function table(points,date,start){
  const end=Math.min(start+10,points.length);
  $('#modelTable').innerHTML='<table><thead><tr><th>'+tr('Tanaman','Plant')+'</th><th>'+tr('Aktual','Actual')+'</th><th>'+tr('Regresi','Regression')+'</th><th>'+tr('Rata-rata','Mean')+'</th></tr></thead><tbody>'+
   points.slice(start,end).map(({row,actual,predicted,baseline,area:x})=>
    '<tr><td>'+esc(row.plant.name)+'<small>#'+esc(row.plant.id.slice(0,8))+' · '+date(row.weight.date)+' · '+area(x)+'</small></td>'+
    '<td>'+grams(actual)+'</td><td>'+grams(predicted)+'</td><td>'+grams(baseline)+'</td></tr>').join('')+'</tbody></table>'+
    (points.length>10?'<div class="modelPages">'+button('prevModel',tr('Sebelumnya','Previous'),'ArrowRight')+'<span>'+(start+1)+'–'+end+' / '+points.length+'</span>'+button('nextModel',tr('Berikutnya','Next'),'ArrowRight')+'</div>':'');
  if(points.length>10){
   $('#prevModel').disabled=start===0;
   $('#nextModel').disabled=end===points.length;
   on('prevModel',()=>table(points,date,start-10));
   on('nextModel',()=>table(points,date,end));
  }
 }

 function estimator(garden,report,date){
  const m=report.model,choices=FloraModelData.candidates(garden,report);
  const form=$('#modelTry');
  form.innerHTML='<h2>'+tr('Coba estimasi','Try an estimate')+'</h2><p>'+esc(m.species)+' · '+labels[m.part]+'</p>'+
   '<form id="modelForm">'+
   (choices.length?'<label>'+tr('Foto tanaman baru','Photo of a new plant')+'<select id="modelScan">'+option('',tr('Masukkan luas sendiri','Enter the area manually'))+
    choices.map(({link,plant,area:x})=>option(link.scanId,plant.name+' · '+date(link.date)+' · '+area(x))).join('')+
    '</select></label><div id="modelPreview" hidden></div>':'')+
   '<label>'+tr('Luas proyeksi (cm²)','Projected area (cm²)')+'<input id="modelArea" inputmode="decimal" autocomplete="off" aria-describedby="modelLimits" placeholder="'+tr('Masukkan luas','Enter area')+'"></label>'+
   '<small id="modelLimits">'+tr('Rentang latih ','Training range ')+bounds(m)+'</small>'+
   button('modelPredict',tr('Hitung estimasi','Calculate estimate'),'ArrowRight','primary')+'</form>'+
   '<p class="modelWarning" id="modelError" role="alert" hidden></p>'+
   '<output id="modelEstimate" aria-live="polite" hidden></output>'+
   '<p class="modelFine">'+(garden?tr('Gunakan foto atas terkalibrasi dari tanaman baru. Estimasi tidak disimpan sebagai berat aktual.','Use a calibrated overhead photo of a new plant. Estimates are kept separate from measured weights.'):
   tr('Simulasi ini hanya untuk mencoba alur perhitungan.','This demo shows how the calculation works.'))+'</p>';
  const input=$('#modelArea'),scan=$('#modelScan'),out=$('#modelEstimate'),error=$('#modelError');
  function clear(){
   out.hidden=error.hidden=true;
   out.textContent=error.textContent='';
  }
  if(scan)scan.onchange=()=>{
   clear();
   const entry=choices.find(v=>String(v.link.scanId)===scan.value);
   const preview=$('#modelPreview');
   preview.hidden=!entry;
   preview.innerHTML=entry?'<img src="'+esc(entry.scan.pic)+'" alt="'+tr('Foto atas terpilih','Selected overhead photo')+'"><span>'+esc(entry.plant.name)+
    ' · #'+esc(entry.plant.id.slice(0,8))+'<br>'+date(entry.link.date)+'</span>':'';
   input.value=entry?inputNumber.format(entry.area):'';
  };
  input.oninput=()=>{
   clear();
   if(scan){
    scan.value='';
    $('#modelPreview').hidden=true;
   }
  };
  function calculate(){
   clear();
   const raw=input.value.trim().replace(',','.');
   const x=/^(?:\d+\.?\d*|\.\d+)$/.test(raw)?Number(raw):NaN;
   const prediction=FloraModel.predict(report,x);
   if(prediction===null){
    error.textContent=!Number.isFinite(x)||x<=0?tr('Masukkan luas positif tanpa pemisah ribuan.','Enter a positive area without thousands separators.'):
     x<m.minArea||x>m.maxArea?tr('Luas di luar rentang latih. Gunakan ','Area outside the training range. Use ')+bounds(m)+'.':
     tr('Perkiraan tidak positif. Periksa ukuran dan data latih.','The estimate is zero or negative. Check the measurements and training data.');
    error.hidden=false;
    return;
   }
   out.innerHTML='<span>'+(garden?tr('Estimasi berat segar','Fresh weight estimate'):tr('Estimasi simulasi','Demo estimate'))+'</span> <strong>'+grams(prediction)+'</strong>';
   out.hidden=false;
  }
  $('#modelForm').onsubmit=e=>{e.preventDefault();calculate()};
  if(!garden){input.value='180';calculate()}
 }

 function download(report){
  const json=FloraModelData.serialize(report);
  if(!json)return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  a.download='tiliktunas-model-berat-'+FloraDays.local()+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 return Object.freeze({render});
})();

globalThis.FloraForecastView=(()=>{
 const decimal=new Intl.NumberFormat(uiLocale(),{maximumFractionDigits:2});
 const inputNumber=new Intl.NumberFormat(uiLocale(),{maximumSignificantDigits:17,useGrouping:false});
 const shortDay=new Intl.DateTimeFormat(uiLocale(),{day:'numeric',month:'short',timeZone:'UTC'});
 const short=d=>shortDay.format(new Date(d+'T00:00:00Z'));
 const num=v=>v>0&&v<.01?tr('< 0,01','< 0.01'):decimal.format(v);
 const area=v=>num(v)+' cm²';
 const labels={area:tr('Luas proyeksi (cm²)','Projected area (cm²)'),shoot:tr('Tajuk tanpa akar (g)','Shoots without roots (g)'),whole:tr('Dengan akar (g)','Whole plant with roots (g)')};

 // A mass target can only be translated within a supported area range.
 // Leave this entire plant out, just as on the result screen.
 function resolve(target,plant,rows,latest){
  if(!target)return {};
  if(target.unit==='area')return {threshold:target.value};
  if(!plant.species)return {issue:tr('Isi spesies di profil untuk menghitung target berat.','Enter the species in the plant profile to forecast a target weight.')};
  const report=FloraScanEstimate.fit(rows(),plant,target.unit);
  if(report.status!=='ready')return {issue:report.status==='insufficient'?
   tr('Perlu ','You need ')+FloraModel.minPlants+tr(' tanaman lain dengan spesies dan bagian timbang yang sama. Tersedia ',' other plants of the same species with the same part weighed. You have ')+report.plants+'.':
   tr('Model dari tanaman lain belum lolos uji. Periksa hasil timbang atau gunakan target luas.','The model trained on other plants failed validation. Check the weights or use an area target.')};
  const {minArea,maxArea,slope,intercept}=report.model;
  const threshold=(target.value-intercept)/slope;
  if(!Number.isFinite(threshold)||threshold<minArea||threshold>maxArea)
   return {issue:tr('Target berat berada di luar rentang model. Coba target luas.','The target weight is outside the model range. Try an area target.')};
  if(latest&&FloraModel.predict(report,latest.value)===null)
   return {issue:tr('Luas terakhir di luar rentang yang dapat diperkirakan oleh model.','The latest area is outside the model’s prediction range.')};
  return {threshold,report};
 }

 function reason(f){
  if(f.status==='insufficient')return tr('Tambahkan pengukuran dari atas pada ','Add overhead measurements on ')+f.missing+tr(' tanggal berbeda lagi. Gunakan metode kalibrasi yang sama dan pastikan semua daun terlihat.',(f.missing===1?' more date. ':' more dates. ')+'Use the same calibration method and keep all leaves in view.');
  if(f.status==='quality')return f.reason==='edge'?tr('Tanaman menyentuh tepi foto. Gunakan foto yang memuat seluruh tanaman.','The plant touches the edge of the photo. Choose a photo that shows the whole plant.'):
   f.reason==='method'?tr('Lima tanggal terakhir perlu memakai metode kalibrasi yang sama.','Use the same calibration method on all five recent dates.'):tr('Periksa kembali tanggal dan hasil pengukuran.','Check the dates and measurements.');
  if(f.status==='stale')return tr('Pengamatan terakhir sudah terlalu lama. Ukur kembali dari atas untuk memperbarui proyeksi.','The latest observation is too old. Take a new overhead measurement to update the forecast.');
  if(f.status==='flat')return tr('Luas terukur belum menunjukkan kenaikan yang konsisten. Tambahkan pengamatan sebelum memperkirakan tanggal.','The measured area is not increasing consistently. Add more observations to forecast a date.');
  return '';
 }

 function render(root,{plant,photos,preview,date,rows,persist}){
  let target=plant.target||null;
  const points=FloraGrowth.series(photos,'area').slice(-5);
  const today=FloraDays.local();
  const initial=FloraForecast.project(points,{today});
  root.innerHTML='<div class="gardenSubhead"><h2>'+tr('Proyeksi panen','Harvest forecast')+'</h2><span class="forecastTag">'+
   (preview?tr('Simulasi · ','Demo · ')+esc(plant.name):tr('Percobaan','Experimental'))+'</span></div>'+
   '<div class="forecastLayout"><div class="forecastHistory"></div><div class="forecastControls">'+
    '<form id="targetForm"><label>'+tr('Target panen','Harvest target')+'<select id="targetUnit">'+Object.entries(labels).filter(([u])=>!preview||u==='area')
     .map(([u,t])=>'<option value="'+u+'">'+t+'</option>').join('')+'</select></label>'+
     '<label><span id="targetLabel">'+tr('Luas (cm²)','Area (cm²)')+'</span><input id="targetValue" autocomplete="off" inputmode="decimal" maxlength="22" required></label>'+
     button('targetApply',preview?tr('Coba target','Try target'):tr('Simpan target','Save target'),'Check','primary')+
    '</form><p id="targetError" role="alert" hidden></p>'+
    '<div id="targetMessage" role="status"></div>'+
    '<button type="button" id="targetClear" hidden>'+tr('Hapus target','Clear target')+'</button>'+
   '</div></div>'+
   '<p class="forecastFoot">'+tr('Tanggal menunjukkan perkiraan tercapainya target. Periksa kondisi tanaman sebelum panen.','The date estimates when the plant will reach its target. Check the plant before harvesting.')+'</p>';
  const unit=$('#targetUnit'),input=$('#targetValue'),message=$('#targetMessage'),error=$('#targetError');
  const history=root.querySelector('.forecastHistory');
  function unitLabel(){
   $('#targetLabel').textContent=unit.value==='area'?tr('Luas (cm²)','Area (cm²)'):tr('Berat (g)','Weight (g)');
   input.placeholder=unit.value==='area'?tr('Mis. 280','e.g. 280'):tr('Mis. 150','e.g. 150');
  }
  function update(){
   unit.value=target?.unit||'area';
   input.value=target?inputNumber.format(target.value):'';
   unitLabel();
   $('#targetClear').hidden=!target||preview;
   error.hidden=true;
   const {threshold,issue,report}=resolve(target,plant,rows,initial.latest);
   const f=threshold?FloraForecast.project(points,{today,target:threshold}):initial;
   if(f.status==='ready')chart(history,points,f,threshold,report,today,date);
   else history.innerHTML='<div class="forecastWaiting"><b>'+points.length+tr(' dari 5 tanggal pengamatan',' of 5 observation dates')+'</b><p>'+reason(f)+'</p></div>';
   const state=issue?'model':f.targetStatus;
   const description=state==='within'?date(f.targetDate):
    state==='beyond'?tr('Di luar periode proyeksi','Beyond the forecast period'):
    state==='overdue'?tr('Perlu pengukuran baru','New measurement needed'):
    state==='reached'?(report?tr('Model menunjukkan target tercapai','Model suggests the target was reached'):tr('Luas target tercapai','Area target reached')):
    state==='model'?tr('Estimasi berat belum tersedia','Weight estimate unavailable'):target?tr('Menunggu data','Waiting for data'):tr('Belum ada target','No target yet');
   const detail=issue||(state==='within'?tr('Perkiraan dari laju luas tajuk pada lima tanggal terakhir.','Based on the rate of canopy area growth over the last five observation dates.'):
    state==='beyond'?tr('Target belum tercapai hingga ','The plant is unlikely to reach this target by ')+date(f.series.at(-1).date)+'.':
    state==='overdue'?tr('Tanggal perkiraan sudah lewat. Periksa tanaman dan ambil foto baru.','The forecast date has passed. Check the plant and take a new photo.'):
    state==='reached'?tr('Berdasarkan pengamatan ','Based on the observation on ')+date(f.latest.date)+'.':
    target?tr('Proyeksi baru tersedia bila pengamatan mencukupi.','A forecast will appear once there are enough observations.'):tr('Tentukan ukuran yang ingin dicapai untuk melihat perkiraan tanggal.','Set a target size to see the estimated date.'));
   message.dataset.state=state;
   message.innerHTML='<small>'+(target?'Target '+esc(num(target.value))+(target.unit==='area'?' cm²':' g'):tr('Rencana panen','Harvest plan'))+
    '</small><strong>'+esc(description)+'</strong><p>'+esc(detail)+'</p>'+
    (report?'<p>'+tr('Target setara sekitar ','This target corresponds to about ')+esc(area(threshold))+tr('. MAE model berat ','. Weight model MAE ')+esc(num(report.metrics.mae))+tr(' g dari ',' g across ')+report.plants+tr(' tanaman lain.',' other plants.')+'</p>':'');
  }
  function change(next){
   try{
    if(!preview)persist(next);
    target=next;
    update();
    if(!preview)toast(next?tr('Target panen disimpan.','Harvest target saved.'):tr('Target panen dihapus.','Harvest target cleared.'));
   }catch(e){error.textContent=e.message;error.hidden=false}
  }
  unit.onchange=()=>{unitLabel();input.value='';input.focus()};
  $('#targetForm').oninput=()=>{error.hidden=true};
  $('#targetForm').onsubmit=e=>{
   e.preventDefault();
   const text=input.value.trim().replace(',','.'),value=Number(text);
   const max=unit.value==='area'?10000000:1000000;
   if(!/^(?:\d+\.?\d*|\.\d+)$/.test(text)||!Number.isFinite(value)||value<=0||value>max){
    error.textContent=tr('Gunakan angka lebih dari 0 hingga ','Enter a number greater than 0 and up to ')+num(max)+tr(' tanpa pemisah ribuan.',' without thousands separators.');
    error.hidden=false;
    return;
   }
   change({unit:unit.value,value});
  };
  on('targetClear',()=>change(null));
  update();
 }
 function chart(root,points,f,threshold,report,today,date){
  const series=[...points,...f.series],first=series[0].date,last=series.at(-1);
  const end=FloraDays.between(first,last.date);
  const x=d=>FloraDays.between(first,d)/end*1000;
  const max=Math.max(last.value,...points.map(p=>p.value))*1.08;
  const y=v=>200-185*(v/max);
  const line=rows=>rows.map(p=>x(p.date)+','+y(p.value)).join(' ');
  const actual=line(points),future=line(series.slice(4));
  const left=x(f.latest.date)/10;
  const mark=threshold>0&&threshold<=last.value&&threshold>=points[0].value?
   '<line class="forecastGoal" x1="0" x2="1000" y1="'+y(threshold)+'" y2="'+y(threshold)+'"/>':'';
  const dot=p=>'<span class="forecastDot" style="left:'+x(p.date)/10+'%;top:'+y(p.value)/2+'%"></span>';
  const start=f.series.findIndex(p=>p.date>today);
  const index=Math.max(0,start,Math.min(f.horizon-1,6));
  root.innerHTML='<div class="forecastStats"><div><span>'+tr('Luas terakhir','Latest area')+'</span><b>'+esc(area(f.latest.value))+'</b></div>'+
    '<div><span>'+tr('Laju per hari','Daily growth')+'</span><b>+'+esc(area(f.slope))+'</b></div>'+
    '<div><span>'+tr('Galat rata-rata','Mean error')+'</span><b>'+esc(area(f.mae))+'</b></div></div>'+
   '<div id="forecastChart"><div class="forecastPlot" aria-hidden="true">'+
    '<div class="forecastZone" style="left:'+left+'%"></div>'+
    '<svg viewBox="0 0 1000 200" preserveAspectRatio="none"><polygon points="0,200 '+actual+' '+x(f.latest.date)+',200" fill="var(--area-fill,#e3f3de)"/>'+
    mark+'<polyline points="'+actual+'"/><polyline class="forecastDash" points="'+future+'"/></svg>'+
    points.map(dot).join('')+'<span id="forecastCursor" class="forecastDot"></span></div>'+
    '<div class="forecastDates"><span>'+short(first)+'</span><span style="left:'+left+'%">'+short(f.latest.date)+'</span><span>'+short(last.date)+'</span></div>'+
    '<div class="forecastLegend"><span>'+tr('Terukur','Measured')+'</span><span>'+tr('Proyeksi','Forecast')+'</span>'+(mark?'<span>Target</span>':'')+'</div></div>'+
   '<label class="forecastSlider">'+tr('Pilih tanggal proyeksi','Select a forecast date')+'<input type="range" id="forecastDay" min="'+start+'" max="'+(f.horizon-1)+'" value="'+index+'"></label>'+
   '<output id="forecastRead" for="forecastDay"></output>'+
   '<details class="forecastExplain"><summary>'+tr('Cara menghitung proyeksi','How the forecast works')+'</summary><p>'+tr('Laju dihitung dari lima tanggal terakhir. Garis putus-putus mengikuti laju itu dari luas terakhir hingga ','The growth rate uses the last five observation dates. The dashed line projects that rate from the latest measured area for up to ')+f.horizon+tr(' hari. Galat membandingkan dua pengamatan terakhir dengan proyeksi dari data sebelumnya. Dua uji belum cukup untuk memastikan akurasi.',' days. The error compares the last two observations with forecasts based on earlier data. Two checks are too few to establish accuracy.')+'</p></details>';
  const slider=$('#forecastDay'),cursor=$('#forecastCursor');
  function read(){
   const point=f.series[Number(slider.value)];
   cursor.style.left=x(point.date)/10+'%';
   cursor.style.top=y(point.value)/2+'%';
   const g=report&&FloraModel.predict(report,point.value);
   const text=date(point.date)+' · '+area(point.value)+(g?tr(' · sekitar ',' · about ')+num(g)+' g':'');
   slider.setAttribute('aria-valuetext',text);
   $('#forecastRead').textContent=text;
  }
  slider.oninput=read;
  if(f.targetStatus==='within'&&f.targetDate>today)slider.value=f.series.findIndex(p=>p.date===f.targetDate);
  read();
 }
 return Object.freeze({render});
})();

// Dates are calendar days supplied by the grower. UTC avoids offsets and DST when
// measuring the time between days, including for photos added long after capture.
globalThis.FloraGrowth=(()=>{
 const tr=globalThis.tr||(id=>id);
 const uiLocale=globalThis.uiLocale||(()=>'id-ID');
 const names={width:tr('Lebar','Width'),length:tr('Panjang','Length'),area:tr('Luas proyeksi','Projected area'),height:tr('Tinggi','Height')};
 const days=date=>Date.parse(date+'T00:00:00Z')/86400000;
 const dateLabel=new Intl.DateTimeFormat(uiLocale(),{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
 const label=date=>dateLabel.format(days(date)*86400000);
 const decimal=new Intl.NumberFormat(uiLocale(),{maximumFractionDigits:2});
 const science=new Intl.NumberFormat(uiLocale(),{notation:'scientific',maximumFractionDigits:2});
 const number=n=>n!==0&&(Math.abs(n)<0.01||Math.abs(n)>=1e5)?science.format(n):decimal.format(n);

 function series(photos,metric){
  if(!Object.hasOwn(names,metric))return [];
  const groups=new Map();
  for(const {entry,link} of photos){
   const m=entry?.segment?.measurement;
   if(!m||entry.type==='Contoh'||!link)continue;
   if(metric==='height'?link.view!=='side'||link.height!==true:link.view!=='top')continue;
   const value=metric==='height'?m.ruler?.distanceCm:metric==='area'?m.areaCm2:m[metric+'Cm'];
   if(!Number.isFinite(value)||value<=0)continue;
   const {date}=link;
   if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
   const t=Date.parse(date+'T00:00:00Z');
   if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==date)continue;
   const day=groups.get(date)||{date,value:0,count:0,methods:[],edge:false};
   day.value+=(value-day.value)/++day.count;
   if(!day.methods.includes(m.method))day.methods.push(m.method);
   day.edge||=entry.segment.touchesEdge===true;
   groups.set(date,day);
  }
  return [...groups.values()].sort((a,b)=>a.date.localeCompare(b.date));
 }

 // Least-squares slope for three dates, expressed as pairwise differences.
 // Calendar days keep irregularly spaced observations on the same time scale.
 function slope(a,b,c){
  const ab=days(b.date)-days(a.date),ac=days(c.date)-days(a.date),bc=ac-ab;
  return ((ab-bc)*(b.value-a.value)+(ac+bc)*(c.value-a.value))/(ab*ab+ac*ac+bc*bc);
 }
 const threshold=25;
 function pace(points){
  if(points.length<5)return {state:'insufficient',missing:5-points.length};
  const recent=points.slice(-5);
  let method;
  for(const [i,d] of recent.entries()){
   if(typeof d?.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!Number.isFinite(days(d.date))||
      new Date(days(d.date)*86400000).toISOString().slice(0,10)!==d.date||
      (i>0&&d.date<=recent[i-1].date)||!Number.isFinite(d.value)||d.value<=0)return {state:'quality',reason:'invalid'};
   if(d.edge)return {state:'quality',reason:'edge'};
   if(!Array.isArray(d.methods)||d.methods.length!==1||!['manual','aruco'].includes(d.methods[0])||
      (method&&d.methods[0]!==method))return {state:'quality',reason:'method'};
   method=d.methods[0];
  }
  const [a,b,c,d,e]=recent;
  const previous=slope(a,b,c),current=slope(c,d,e);
  if(!Number.isFinite(previous)||!Number.isFinite(current))return {state:'quality',reason:'invalid'};
  let state='steady';
  if(previous<=0)state='baseline';
  else if(current<0)state='decline';
  else if(current<=previous*(1-threshold/100))state='slow';
  return {state,previous,current};
 }

 function pacePanel(points,metric,unit){
  const {state,previous,current,missing,reason}=pace(points);
  const titles={
   insufficient:tr('Perlu '+missing+' tanggal lagi untuk menilai laju',
    'Add '+missing+' more '+(missing===1?'date':'dates')+' to assess growth'),
   quality:tr('Data belum sebanding','Measurements are not comparable yet'),
   baseline:tr('Laju awal nol atau negatif','The initial growth rate was zero or negative'),
   steady:tr('Belum terlihat perlambatan','No slowdown detected'),
   slow:tr('Ada indikasi pertumbuhan melambat','Growth may be slowing'),
   decline:names[metric]+tr(' terukur menurun',' decreased')
  };
  const reasons={
   invalid:tr('Periksa nilai dan urutan tanggal pengukuran.','Check the measurements and their date order.'),
   method:tr('Gunakan satu metode kalibrasi yang sama pada kelima tanggal.','Use the same calibration method on all five dates.'),
   edge:tr('Area hijau menyentuh tepi foto. Pastikan seluruh tanaman terlihat.','Green areas touch the edge of the photo. Make sure the entire plant is in view.')
  };
  const rate=(from,to,n)=>'<div><dt>'+label(from.date)+' – '+label(to.date)+'</dt><dd>'+
   (n>0?'+':'')+number(n)+' '+unit+tr('/hari','/day')+'</dd></div>';
  let info='';
  if(state==='insufficient')info='<p>'+tr('Ukur ','Measure ')+names[metric].toLowerCase()+tr(' pada sedikitnya lima tanggal berbeda dengan metode kalibrasi yang sama.',' on at least five different dates using the same calibration method.')+'</p>';
  else if(state==='quality')info='<p>'+reasons[reason]+'</p>';
  else{
   const recent=points.slice(-5);
   info='<dl>'+rate(recent[0],recent[2],previous)+rate(recent[2],recent[4],current)+'</dl>'+
    '<p>'+tr('TilikTunas memakai lima tanggal terakhir. Setiap laju dihitung dari garis regresi tiga titik berdasarkan jarak hari. Tanggal tengah masuk kedua periode.','TilikTunas uses the last five observation dates. Each rate comes from a line fitted to three measurements using the days between them. Both periods include the middle date.')+'</p>';
  }
  return '<details id="growthPace" data-state="'+state+'"><summary>'+titles[state]+'</summary>'+info+
   '<p>'+tr('TilikTunas menandai penurunan laju minimal ','TilikTunas flags a drop of at least ')+threshold+tr('% dari laju awal yang positif. Periksa sudut foto dan skala pengukuran sebelum menarik kesimpulan.','% from an initial positive growth rate. Check the photo angle and calibration before interpreting the change.')+'</p></details>';
 }

 // Keep zero visible. Round grid steps upwards, without changing recorded values.
 function ceiling(points){
  const high=points.reduce((max,d)=>Math.max(max,d.value),0);
  const step=high/4*1.04,scale=10**Math.floor(Math.log10(step));
  const unit=[1,1.25,1.5,2,2.5,3,4,5,6,7.5,10].find(k=>k*scale>=step);
  const top=unit*scale*4;
  return Number.isFinite(top)&&top>=high?top:high;
 }

 function render(container,photos){
  const all=Object.keys(names).map(metric=>[metric,series(photos,metric)]);
  const first=all.find(([,points])=>points.length);
  const header='<h2>'+tr('Pertumbuhan','Growth')+'</h2>';
  if(!first){
   container.innerHTML=header+'<p class="growthPrompt">'+tr('Tambahkan foto terukur dari atas untuk melihat lebar, panjang dan luas proyeksi. Untuk tinggi, pilih foto samping dan tandai hasil penggaris sebagai tinggi.','Add a calibrated overhead photo to see width, length and projected area. To track height, choose a side photo and confirm that the ruler measures height.')+'</p>';
   return;
  }
  const options=all.map(([key,points])=>'<option value="'+key+'"'+(points.length?'':' disabled')+'>'+names[key]+'</option>').join('');
  container.innerHTML='<div class="growthHeading">'+header+'<select aria-label="'+tr('Ukuran pertumbuhan','Growth measurement')+'" id="growthMetric">'+options+'</select></div><div class="growthBody"></div>';
  const menu=container.querySelector('#growthMetric'),body=container.querySelector('.growthBody');
  const byMetric=new Map(all);
  menu.onchange=()=>plot(body,menu.value,byMetric.get(menu.value));
  menu.value=first[0];
  menu.onchange();
 }

 function plot(body,metric,points){
  const unit=metric==='area'?'cm²':'cm';
  const start=points[0],last=points.at(-1),end=points.length-1;
  const span=days(last.date)-days(start.date),change=last.value-start.value;
  const delta=n=>(n>0?'+':'')+number(n)+' '+unit;
  const top=ceiling(points);
  const x=i=>span?(days(points[i].date)-days(start.date))/span*100:50;
  const y=i=>100*(1-points[i].value/top);
  const labels=[4,3,2,1,0].map(i=>'<span>'+number(top*(i/4))+'</span>').join('');
  const coords=points.map((d,i)=>x(i)+','+y(i)).join(' ');
  const dots=points.map((d,i)=>'<circle class="growthDot" cx="'+x(i)+'%" cy="'+y(i)+'%" r="3.6"/>').join('');
  const line=end?'<svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">'+
   '<defs><linearGradient id="growthFill" x2="0" y2="1"><stop stop-color="#50ac65" stop-opacity=".3"/><stop offset="1" stop-color="#88c061" stop-opacity=".04"/></linearGradient></defs>'+
   '<polygon points="0,100 '+coords+' 100,100" fill="url(#growthFill)"/>'+
   '<polyline points="'+coords+'" vector-effect="non-scaling-stroke" stroke="var(--plot,#16734a)" stroke-width="2.6" stroke-linejoin="round" fill="none"/></svg>':'';
  const grid=[0,25,50,75,100].map(v=>'<line x2="100%" y1="'+v+'%" y2="'+v+'%" stroke="var(--subtle-line,#dfe9df)" stroke-dasharray="4 4"/>').join('');
  const summary='<div class="growthStats">'+
   '<div><span>'+tr('Terbaru','Latest')+'</span><strong id="growthLatest">'+number(last.value)+' '+unit+'</strong></div>'+
   '<div><span>'+tr('Perubahan','Change')+'</span><strong id="growthChange">'+(span?delta(change):'—')+'</strong></div>'+
   '<div><span>'+tr('Rata-rata per hari','Daily average')+'</span><strong id="growthDaily">'+(span?delta(change/span):'—')+'</strong></div></div>';
  const controls=end?' role="slider" tabindex="0" aria-label="'+tr('Pengamatan ','Observation of ')+names[metric].toLowerCase()+'" aria-valuemin="1" aria-valuemax="'+points.length+'"':'';
  const dates=span?'<span>'+label(start.date)+'</span><span>'+label(last.date)+'</span>':'<span>'+label(start.date)+'</span>';
  const notes=[];
  if(!span)notes.push(tr('Tambahkan pengukuran pada hari lain untuk melihat perubahan.','Add a measurement from another day to see the change.'));
  else notes.push(tr('Perubahan selama '+span+' hari dari pengamatan pertama ke terakhir.',
   'Change over '+span+(span===1?' day':' days')+' between the first and last observations.'));
  if(points.some(d=>d.count>1))notes.push(tr('Beberapa ukuran pada tanggal yang sama dirata-ratakan.','Multiple measurements on the same date are averaged.'));
  if(new Set(points.flatMap(d=>d.methods)).size>1)notes.push(tr('Metode kalibrasi berbeda. Periksa kesesuaian acuan.','Calibration methods vary. Check that the references are comparable.'));
  if(points.some(d=>d.edge))notes.push(tr('Area hijau menyentuh tepi pada sebagian foto.','Green areas touch the edges in some photos.'));
  const arrow=(dir,text)=>'<button type="button" aria-label="'+text+'"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path d="'+dir+'" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/></svg></button>';
  body.innerHTML=summary+'<div class="growthUnit">'+names[metric]+' ('+unit+')</div>'+
   '<div class="growthChart"><div class="growthNumbers" aria-hidden="true">'+labels+'</div>'+
   '<div class="growthPlot"'+controls+'><svg aria-hidden="true" width="100%" height="100%">'+grid+line+
   '<line class="growthCursor" y2="100%" stroke="var(--plot,#41936c)" stroke-dasharray="4 3"/>'+dots+
   '<circle class="growthSelected" r="6"/></svg></div>'+
   '<div class="growthDates">'+dates+'</div></div>'+
   '<div class="growthInspector">'+(end?arrow('M12 4l-6 6 6 6',tr('Tanggal sebelumnya','Previous date')):'')+
   '<output id="growthPoint" aria-live="polite"></output>'+(end?arrow('M8 4l6 6-6 6',tr('Tanggal berikutnya','Next date')):'')+'</div>'+
   '<p class="growthNote">'+notes.join(' ')+'</p>'+pacePanel(points,metric,unit);
  const chart=body.querySelector('.growthPlot'),point=body.querySelector('#growthPoint');
  const cursor=chart.querySelector('.growthCursor'),dot=chart.querySelector('.growthSelected');
  const [prev,next]=body.querySelectorAll('.growthInspector button');
  let index;
  function select(i){
   i=Math.min(end,Math.max(0,i));
   if(index===i)return;
   index=i;
   const day=points[i],left=x(i)+'%';
   cursor.setAttribute('x1',left);
   cursor.setAttribute('x2',left);
   dot.setAttribute('cx',left);
   dot.setAttribute('cy',y(i)+'%');
   const count=day.count>1?' · '+day.count+tr(' foto',' photos'):'';
   point.textContent=label(day.date)+' · '+number(day.value)+' '+unit+count;
   if(end){
    chart.setAttribute('aria-valuenow',i+1);
    chart.setAttribute('aria-valuetext',point.textContent);
    prev.disabled=!i;
    next.disabled=i===end;
   }
  }
  select(end);
  if(!end)return;
  prev.onclick=()=>select(index-1);
  next.onclick=()=>select(index+1);
  chart.onkeydown=e=>{
   const keys={Home:0,End:end,ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1};
   if(!Object.hasOwn(keys,e.key))return;
   e.preventDefault();
   select(keys[e.key]);
  };
  function inspect(e){
   const rect=chart.getBoundingClientRect();
   const pct=(e.clientX-rect.left)/rect.width*100;
   let best=0;
   for(let i=1;i<=end;i++)if(Math.abs(x(i)-pct)<Math.abs(x(best)-pct))best=i;
   select(best);
  }
  chart.onpointerdown=inspect;
  chart.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)inspect(e)};
 }
 return Object.freeze({render,series,pace});
})();

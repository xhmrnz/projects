// Each frame is an observation from one profile. Capture day is assigned
// explicitly, so a late import must not change playback order.
globalThis.FloraSequence=(()=>{
 const tr=globalThis.tr||(id=>id);
 const views=['top','side','other'];
 function order(photos,plantId){
  return photos.filter(({entry,link})=>entry?.pic&&entry.type!=='Contoh'&&
   link?.plantId===plantId&&views.includes(link.view)).sort((a,b)=>
    a.link.date.localeCompare(b.link.date)||a.link.scanId-b.link.scanId);
 }
 function filter(frames,view){
  return view==='all'?frames:frames.filter(f=>f.link.view===view);
 }
 function groups(frames){
  return views.map(view=>{
   const rows=filter(frames,view);
   return {view,count:rows.length,days:new Set(rows.map(r=>r.link.date)).size};
  }).filter(g=>g.count).sort((a,b)=>b.days-a.days||b.count-a.count);
 }
 function dimensions(frame){
  const {link,entry}=frame;
  const m=entry?.segment?.measurement;
  if(!m||entry.type==='Contoh')return [];
  const values=link.view==='top'?[
   [tr('Lebar','Width'),m.widthCm,'cm'],[tr('Panjang','Length'),m.lengthCm,'cm'],[tr('Luas proyeksi','Projected area'),m.areaCm2,'cm²']
  ]:link.view==='side'&&link.height?[[tr('Tinggi','Height'),m.ruler?.distanceCm,'cm']]:[];
  return values.filter(([,v])=>Number.isFinite(v)&&v>0);
 }
 function compare(a,b){
  if(!a?.entry||!b?.entry||a.link.plantId!==b.link.plantId||a.link.view!==b.link.view)return null;
  const days=FloraDays.between(a.link.date,b.link.date);
  if(!(days>0))return null;
  const first=dimensions(a),last=dimensions(b);
  let issue=null;
  if(!first.length||!last.length)issue='unmeasured';
  else if(a.entry.segment.touchesEdge||b.entry.segment.touchesEdge)issue='edge';
  else if(a.entry.segment.measurement.method!==b.entry.segment.measurement.method)issue='method';
  const metrics=[];
  for(const [name,start,unit] of first){
   const end=last.find(m=>m[0]===name)?.[1];
   if(end===undefined)continue;
   const change=end-start;
   const percent=change/start*100;
   metrics.push({name,start,end,unit,change:issue?null:change,daily:issue?null:change/days,
    percent:!issue&&Number.isFinite(percent)?percent:null});
  }
  return {days,metrics,issue};
 }
 return Object.freeze({order,filter,groups,dimensions,compare});
})();

// Dates describe a calendar day in the gardener's time zone. UTC arithmetic on
// those date strings avoids both daylight-saving shifts and UTC midnight drift.
globalThis.FloraDays=(()=>{
 const ms=86400000;
 const epoch=date=>Date.parse(date+'T00:00:00Z')/ms;
 const shift=(date,amount)=>new Date((epoch(date)+amount)*ms).toISOString().split('T')[0];
 const between=(from,to)=>epoch(to)-epoch(from);
 function local(time=Date.now()){
  const d=new Date(time);
  const pad=value=>String(value).padStart(2,'0');
  return [String(d.getFullYear()).padStart(4,'0'),pad(d.getMonth()+1),pad(d.getDate())].join('-');
 }
 function schedule(plant,care,today=local()){
  const result=[];
  for(const type of ['water','feed']){
   const every=type==='water'?plant.waterEvery:plant.feedEvery;
   if(!every)continue;
   const latest=care.reduce((last,event)=>
    event.plantId===plant.id&&event.type===type&&event.date>last?event.date:last,plant.planted);
   const date=shift(latest,every);
   result.push({type,date,days:between(today,date),every});
  }
  return result.sort((a,b)=>a.days-b.days);
 }
 return Object.freeze({shift,between,local,schedule});
})();

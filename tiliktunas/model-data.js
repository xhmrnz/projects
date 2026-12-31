// Browser adapter. Keep observations and the training plant IDs out of the portable file.
globalThis.FloraModelData=(()=>{
 function candidates(garden,report){
  if(!garden||report?.status!=='ready'||!report.points?.length)return [];
  const {data,scans}=garden;
  const used=new Set(report.points.map(p=>p.row.features.plant_id));
  const weighed=new Set((data.weights||[]).map(w=>w.plantId+':'+w.date));
  const plants=new Map(data.plants.map(p=>[p.id,p]));
  const links=new Map(data.links.map(l=>[l.scanId,l]));
  const choices=[];
  for(const link of data.links){
   const {plantId,date,scanId}=link;
   const plant=plants.get(plantId);
   if(link.view!=='top'||!plant||plant.species!==report.model.species||
      used.has(plantId)||weighed.has(plantId+':'+date))continue;
   const query={plantId,date,topId:scanId,sideId:null};
   if(FloraDataset.pairStatus(query,links,scans)!=='ready')continue;
   const scan=scans.get(scanId);
   choices.push({link,plant,scan,area:scan.segment.measurement.areaCm2});
  }
  return choices.sort((a,b)=>b.link.date.localeCompare(a.link.date)||b.scan.id-a.scan.id);
 }

 function serialize(report){
  // The isolated example has no photo sources. Never export its coefficients.
  if(report?.status!=='ready'||!report.points?.length||
     !report.points.every(p=>['Lokal','Pl@ntNet'].includes(p.row.features.top_source)))return null;
  const {species,part,minArea,maxArea,intercept,slope}=report.model;
  const scores=({mae,rmse,r2})=>({mae,rmse,r2});
  return JSON.stringify({
   format:'flora-linear-weight',version:1,status:'ready',experimental:true,
   feature:'area_cm2',target:'weight_g',preprocessing:'identity',validation:'leave-one-plant-out',
   count:report.count,plants:report.plants,
   model:{species,part,minArea,maxArea,intercept,slope},
   metrics:scores(report.metrics),baseline:scores(report.baseline)
  },null,2)+'\n';
 }

 return Object.freeze({candidates,serialize});
})();

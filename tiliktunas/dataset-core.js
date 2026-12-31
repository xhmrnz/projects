// Build one training candidate per weighing, never one per scan. The garden
// owns observation dates and plant identity. A scan ID only locates an image.
globalThis.FloraDataset=(()=>{
 const columns=[
  'dataset_version','plant_id','weight_id','date','time_local','species','medium','age_days',
  'top_scan_id','top_source','top_method','top_reference_cm',
  'side_scan_id','side_source','side_method','side_reference_cm',
  'width_cm','length_cm','area_cm2','height_cm',
  'yellow_green_pct','green_pct','blue_green_pct','light','camera_distance_cm',
  'part','harvest','weight_g'
 ];
 const positive=n=>Number.isFinite(n)&&n>0;

 function photoIssue(weight,view,id,links,entry){
  const link=links.get(id);
  if(!link||!entry)return 'missing';
  if(link.plantId!==weight.plantId||link.date!==weight.date||link.view!==view||
    (view==='side'&&link.height!==true)||entry.id!==id||!['Lokal','Pl@ntNet'].includes(entry.type))return 'mismatch';
  if(!entry.pic)return 'missing';
  const m=entry.segment?.measurement;
  if(!m||!['manual','aruco'].includes(m.method)||!positive(m.cm)||m.cm<0.1||m.cm>1000)return 'uncalibrated';
  if(view==='top'?![m.widthCm,m.lengthCm,m.areaCm2].every(positive):!positive(m.ruler?.distanceCm))return 'uncalibrated';
  return entry.segment.touchesEdge?'edge':null;
 }

 // Do not export embedded data or links accidentally pasted into free-text fields.
 function label(s){
  return typeof s==='string'&&s.trim()&&!/(?:\b(?:data|file|javascript):|:\/\/|\bwww\.)/iu.test(s)?s.trim():null;
 }
 function features(plant,weight,age,top,side){
  const {measurement:m,colors,area}=top.segment;
  const height=side?.segment.measurement;
  const pct=n=>positive(area)&&Number.isFinite(n)&&n>=0&&n<=area?100*n/area:null;
  return {
   dataset_version:1,plant_id:plant.id,weight_id:weight.id,date:weight.date,time_local:weight.time||null,
   species:label(plant.species),medium:label(plant.medium),age_days:age,
   top_scan_id:top.id,top_source:top.type,top_method:m.method,top_reference_cm:m.cm,
   side_scan_id:side?.id??null,side_source:side?.type??null,side_method:height?.method??null,side_reference_cm:height?.cm??null,
   width_cm:m.widthCm,length_cm:m.lengthCm,area_cm2:m.areaCm2,height_cm:height?.ruler.distanceCm??null,
   yellow_green_pct:pct(colors?.yellowGreen),green_pct:pct(colors?.green),blue_green_pct:pct(colors?.blueGreen),
   light:m.field?.light??null,camera_distance_cm:m.field?.distanceCm??null,
   part:weight.part,harvest:weight.harvest?1:0,weight_g:weight.grams
  };
 }

 function pairStatus(weight,links,scans){
  if(weight.topId==null)return 'unpaired';
  const byId=links instanceof Map?links:new Map(links.map(l=>[l.scanId,l]));
  const check=(view,id)=>photoIssue(weight,view,id,byId,scans.get(id));
  return check('top',weight.topId)||(weight.sideId==null?null:check('side',weight.sideId))||'ready';
 }

 function rows(data,scans){
  const weights=data.weights||[];
  const plants=new Map(data.plants.map(p=>[p.id,p]));
  const links=new Map(data.links.map(l=>[l.scanId,l]));
  const final=new Map();
  for(const w of weights){
   if(w.harvest&&(!final.has(w.plantId)||w.date<final.get(w.plantId)))final.set(w.plantId,w.date);
  }
  return weights.map(weight=>{
   const plant=plants.get(weight.plantId);
   const {plantId,date,topId,sideId}=weight;
   const age=(Date.parse(date)-Date.parse(plant?.planted))/86400000;
   const top=scans.get(topId),side=sideId==null?null:scans.get(sideId);
   const invalid=!Number.isInteger(age)||age<0||!positive(weight.grams)||weight.grams>1000000||
     (final.has(plantId)&&date>final.get(plantId));
   const status=invalid?'mismatch':pairStatus(weight,links,scans);
   return {weight,plant,status,features:status==='ready'?features(plant,weight,age,top,side):null};
  }).sort((a,b)=>b.weight.date.localeCompare(a.weight.date)||b.weight.time.localeCompare(a.weight.time));
 }

 function cell(value){
  if(typeof value==='number')return Number.isFinite(value)?String(value):'';
  if(typeof value!=='string')return '';
  let text=value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/gu,' ');
  if(/^[\s\p{Cf}]*[=+\-@]/u.test(text.normalize('NFKC')))text="'"+text;
  return /[",;]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
 }
 function csv(input){
  const lines=[columns.join(',')];
  for(const {status,features} of input){
   if(status==='ready'&&features)lines.push(columns.map(key=>cell(features[key])).join(','));
  }
  return '\uFEFF'+lines.join('\r\n')+'\r\n';
 }
 return Object.freeze({rows,csv,pairStatus});
})();

// Keep the original array on disk. Only portable backups have a version envelope.
globalThis.FloraHistory=(()=>{
 const tr=globalThis.tr||(id=>id);
 const key='flora-v1',maxBytes=12*1024*1024;
 const blocked=tr('Penyimpanan browser diblokir. Periksa izin situs.','Browser storage blocked. Check site permissions.');
 let snapshot;

 function label(value){
  return typeof value==='string' && value.length<=256 && value.trim()!=='' && !/[<>\u0000-\u001f]/.test(value);
 }
 function candidate(value,identified){
  if(!label(value?.name)||!label(value.latin))return null;
  const result={name:value.name,latin:value.latin};
  if(value.family!==undefined){
   if(!label(value.family))return null;
   result.family=value.family;
  }
  if(identified){
   if(!Number.isFinite(value.score)||value.score<0||value.score>1)return null;
   result.score=value.score;
   if(value.id!==undefined){
    if(typeof value.id!=='string'||!/^\d{0,24}$/.test(value.id))return null;
    result.id=value.id;
   }
  }
  return result;
 }

 // Only allow embedded JPEG thumbnails. Never resolve a URL from a backup.
 function thumbnail(pic){
  const prefix='data:image/jpeg;base64,';
  if(typeof pic!=='string'||pic.length>2*1024*1024||!pic.startsWith(prefix+'/9j/'))return false;
  let bytes;
  try{bytes=atob(pic.slice(prefix.length))}catch{return false}
  if(!bytes.endsWith('\xff\xd9'))return false;
  // Check the frame dimensions before asking a browser to decode an imported photo.
  const pair=i=>bytes.charCodeAt(i)*256+bytes.charCodeAt(i+1);
  let i=2;
  while(i+4<bytes.length&&bytes.charCodeAt(i)===255){
   const marker=bytes.charCodeAt(i+1),length=pair(i+2);
   if(length<2||i+2+length>bytes.length)return false;
   if([0xc0,0xc1,0xc2].includes(marker)){
    const h=pair(i+5),w=pair(i+7);
    return length>=11&&h>0&&w>0&&h<=560&&w<=560;
   }
   if(marker===0xda)return false;
   i+=2+length;
  }
  return false;
 }

 // Coordinates refer to the analysis image, which may be larger than its thumbnail.
 function imagePoints(input,count,width,height){
  if(!Array.isArray(input)||input.length!==count)return null;
  const points=[];
  for(const p of input){
   if(!Number.isFinite(p?.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>width||p.y>height)return null;
   points.push({x:p.x,y:p.y});
  }
  return points;
 }
 const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
 function validMarker(points){
  // Four consistently ordered corners must form a convex quadrilateral.
  let direction;
  for(let i=0;i<4;i++){
   const a=points[i],b=points[(i+1)%4],c=points[(i+2)%4];
   const turn=Math.sign((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x));
   if(distance(a,b)<32||!turn||(i&&turn!==direction))return false;
   direction=turn;
  }
  return true;
 }
 const positive=value=>Number.isFinite(value)&&value>0;
 function fieldSummary(input){
  if(!input||typeof input!=='object'||Array.isArray(input))return null;
  const {plantId,view,light,distanceCm}=input;
  const field={};
  if(plantId!==undefined){
   if(typeof plantId!=='string')return null;
   const id=plantId.trim();
   if(!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,39}$/u.test(id))return null;
   field.plantId=id;
  }
  if(view!==undefined){
   if(!['top','side'].includes(view))return null;
   field.view=view;
  }
  if(light!==undefined){
   if(!['natural','artificial','mixed'].includes(light))return null;
   field.light=light;
  }
  if(distanceCm!==undefined){
   if(!Number.isFinite(distanceCm)||distanceCm<0.1||distanceCm>10000)return null;
   field.distanceCm=distanceCm;
  }
  return field;
 }

 function measurementSummary(value,width,height){
  if(!value||!['manual','aruco'].includes(value.method))return null;
  const {method,cm,widthCm,lengthCm,areaCm2,ruler,validation}=value;
  if(!Number.isFinite(cm)||cm<0.1||cm>1000||![widthCm,lengthCm,areaCm2].every(positive))return null;
  const manual=method==='manual';
  const points=imagePoints(value.points,manual?2:4,width,height);
  if(!points||(manual?distance(...points)<20:!validMarker(points)))return null;
  const result={method,cm,points,widthCm,lengthCm,areaCm2};
  if(ruler!==undefined){
   const ends=imagePoints(ruler?.points,2,width,height);
   if(!ends||!distance(...ends)||!positive(ruler.distanceCm))return null;
   result.ruler={points:ends,distanceCm:ruler.distanceCm};
  }
  if(value.field!==undefined){
   const field=fieldSummary(value.field);
   if(!field)return null;
   if(Object.keys(field).length)result.field=field;
  }
  if(validation!==undefined){
   if(!['width','length','ruler'].includes(validation?.axis))return null;
   const {axis,actualCm}=validation;
   if(!positive(actualCm)||actualCm>10000||(axis==='ruler'&&!result.ruler))return null;
   result.validation={axis,actualCm};
  }
  return result;
 }

 // Store the summary in analysis coordinates. Pixel masks stay in memory only.
 function segmentSummary(value){
  if(!value?.box||!value.colors||typeof value.touchesEdge!=='boolean')return null;
  const {width,height,sensitivity,area,touchesEdge}=value;
  const {x,y,width:w,height:h}=value.box;
  const {yellowGreen,green,blueGreen}=value.colors;
  if(![width,height,sensitivity,area,x,y,w,h,yellowGreen,green,blueGreen].every(Number.isSafeInteger))return null;
  if(width<1||width>1280||height<1||height>1280||sensitivity<0||sensitivity>100)return null;
  if(x<0||y<0||w<1||h<1||x+w>width||y+h>height||area<1||area>w*h)return null;
  if(yellowGreen<0||green<0||blueGreen<0||yellowGreen+green+blueGreen!==area)return null;
  const summary={width,height,sensitivity,area,box:{x,y,width:w,height:h},colors:{yellowGreen,green,blueGreen},touchesEdge};
  if(value.measurement!==undefined){
   summary.measurement=measurementSummary(value.measurement,width,height);
   if(!summary.measurement)return null;
  }
  return summary;
 }

 function normalize(value){
  if(!Number.isSafeInteger(value?.id)||value.id<0||value.id>8640000000000000)return null;
  const {id,type,saved,index,pic}=value;
  if(!['Contoh','Lokal','Pl@ntNet'].includes(type)||typeof saved!=='boolean')return null;
  const identified=type==='Pl@ntNet';
  if(!Array.isArray(value.results)||!value.results.length||value.results.length>(identified?3:1))return null;
  const results=value.results.map(item=>candidate(item,identified));
  if(results.includes(null))return null;
  if(typeof value.green!=='string'||!/^\d{1,3}(\.\d)?$/.test(value.green)||Number(value.green)>100)return null;
  const row={id,results,green:Number(value.green).toFixed(1),type,saved,pic};
  if(type==='Contoh'){
   if(![0,1,2].includes(index)||pic!=='')return null;
   row.index=index;
  }else if(index!==undefined||!thumbnail(pic))return null;
  if(value.segment!==undefined){
   row.segment=segmentSummary(value.segment);
   if(!row.segment)return null;
  }
  return row;
 }

 function collect(input,existing=[],salvage=false){
  if(!Array.isArray(input))throw Error(tr('Format riwayat tidak sesuai.','Invalid history format.'));
  const rows=new Map(existing.map(row=>[row.id,row]));
  for(const value of input){
   const row=normalize(value);
   if(!row&&!salvage)throw Error(tr('Ada catatan riwayat yang tidak valid.','The history contains an invalid record.'));
   if(row&&!rows.has(row.id))rows.set(row.id,row);
  }
  const records=Array.from(rows.values()).sort((a,b)=>b.id-a.id);
  const added=records.length-existing.length;
  return {records,added,skipped:input.length-added};
 }
 function validate(input){
  const {records,skipped}=collect(input);
  if(skipped)throw Error(tr('Ada ID pemindaian ganda dalam riwayat.','The history contains duplicate scan IDs.'));
  return records;
 }

 function read(){
  let raw=null,records=[],issue=null;
  try{raw=localStorage.getItem(key)}catch{issue='blocked'}
  if(raw!==null){
   try{
    const valid=collect(JSON.parse(raw),[],true);
    records=valid.records;
    if(valid.skipped)issue='damaged';
   }catch{issue='damaged'}
  }
  snapshot={raw,issue};
  return {raw,issue,records};
 }

 function save(input,repairRaw){
  const previous=snapshot||read();
  if(previous.issue==='blocked')throw Error(blocked);
  if(previous.issue==='damaged'&&repairRaw!==previous.raw){
   throw Error(tr('Pulihkan data di menu Riwayat sebelum menyimpan.','Recover your data in History before saving.'));
  }
  if(repairRaw!==undefined&&previous.issue!=='damaged')throw Error(tr('Riwayat sudah berubah. Muat ulang halaman.','History has changed. Reload the page.'));
  const records=validate(input),raw=JSON.stringify(records);
  let current;
  try{current=localStorage.getItem(key)}catch{throw Error(blocked)}
  if(current!==previous.raw)throw Error(tr('Riwayat sudah berubah. Muat ulang halaman.','History has changed. Reload the page.'));
  try{localStorage.setItem(key,raw)}
  catch(e){
   if(e.name==='QuotaExceededError')throw Error(tr('Penyimpanan browser penuh. Ekspor riwayat lalu hapus hasil lama.','Browser storage is full. Export your history, then delete old results.'));
   throw Error(blocked);
  }
  snapshot={raw,issue:null};
  return records;
 }

 function exportJSON(records){
  return JSON.stringify({version:1,records:validate(records)});
 }
 function merge(records,text){
  if(typeof text!=='string'||new Blob([text]).size>maxBytes)throw Error(tr('Pilih file JSON hingga 12 MiB.','Select a JSON file up to 12 MiB.'));
  let data;
  try{data=JSON.parse(text)}catch{throw Error(tr('File JSON tidak dapat dibaca.','Unable to read the JSON file.'))}
  if(!Array.isArray(data)){
   if(data?.version!==1)throw Error(tr('Versi cadangan TilikTunas tidak didukung.','Unsupported TilikTunas backup version.'));
   data=data.records;
  }
  return collect(data,validate(records));
 }
 return Object.freeze({maxBytes,read,write:records=>save(records),repair:(raw,records)=>save(records,raw),exportJSON,merge});
})();

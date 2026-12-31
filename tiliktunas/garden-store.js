// Garden backups carry scan IDs only. FloraHistory owns the actual photos.
globalThis.FloraGardenStore=(()=>{
 const tr=globalThis.tr||(id=>id);
 const key='flora-garden-v1',maxBytes=4*1024*1024;
 const blocked=tr('Penyimpanan browser diblokir. Periksa izin situs.','Browser storage is blocked. Check site permissions.');
 const empty=()=>({version:1,plants:[],care:[],links:[]});
 let snapshot;

 function text(value,limit,required=false){
  if(typeof value!=='string'||/[<>\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(value)){
   throw Error(tr('Teks harus satu baris tanpa tanda kurung sudut atau karakter kontrol.','Use one line of text without angle brackets or control characters.'));
  }
  const clean=value.trim();
  if(required&&!clean)throw Error(tr('Masukkan nama tanaman.','Enter a plant name.'));
  if([...clean].length>limit)throw Error(tr('Panjang teks maksimal ','Use up to ')+limit+tr(' karakter.',' characters.'));
  return clean;
 }
 function id(value){
  if(typeof value!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value))throw Error(tr('ID kebun tidak valid.','Invalid garden ID.'));
  return value;
 }
 function interval(value){
  if(!Number.isInteger(value)||value<0||value>365)throw Error(tr('Jeda perawatan harus bilangan bulat 0–365 hari.','Use a whole number from 0 to 365 days for the care interval.'));
  return value;
 }
 function harvestTarget(input){
  if(typeof input!=='object'||Array.isArray(input)||!['area','shoot','whole'].includes(input.unit)){
   throw Error(tr('Pilih luas proyeksi, berat tajuk atau berat seluruh tanaman untuk target panen.','Choose projected area, shoot weight or whole plant weight for the harvest target.'));
  }
  const {unit,value}=input;
  const area=unit==='area';
  if(!Number.isFinite(value)||value<=0||value>(area?10000000:1000000)){
   throw Error(tr('Target panen harus lebih dari 0 dan maksimal ','Enter a harvest target greater than 0 and no more than ')+(area?tr('10.000.000 cm².','10,000,000 cm².'):tr('1.000.000 gram.','1,000,000 grams.')));
  }
  return {unit,value};
 }

 function date(value,planted){
  // Compare calendar dates, independent of the browser's UTC offset.
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||
     !Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value){
   throw Error(tr('Masukkan tanggal yang valid mulai tahun 1900.','Enter a valid date in 1900 or later.'));
  }
  if(planted&&value<planted)throw Error(tr('Tanggal catatan mendahului tanggal tanam.','The record date is before the planting date.'));
  return value;
 }
 // One target per plant and observation date. The garden can be restored
 // before photo history, so verify links here without depending on image data.
 function normalizeWeights(input,reference,scans){
  if(!Array.isArray(input))throw Error(tr('Daftar penimbangan tidak valid.','Invalid list of weight records.'));
  const ids=new Set(),dates=new Set(),finals=new Map(),weights=[];
  for(const row of input){
   const {plantId,date}=reference(row);
   const weightId=id(row.id);
   if(ids.has(weightId))throw Error(tr('ID penimbangan ganda.','Duplicate weight record ID.'));
   ids.add(weightId);
   const pair=plantId+':'+date;
   if(dates.has(pair))throw Error(tr('Tanaman sudah ditimbang pada tanggal ini. Ubah catatan yang ada.','This plant already has a weight for this date. Edit the existing record.'));
   dates.add(pair);

   const {time,grams,part,harvest,topId,sideId}=row;
   if(typeof time!=='string'||(time!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))){
    throw Error(tr('Masukkan jam timbang dalam format 24 jam atau kosongkan.','Use a 24-hour time for weighing or leave it blank.'));
   }
   if(!Number.isFinite(grams)||grams<=0||grams>1000000)throw Error(tr('Berat harus lebih dari 0 dan maksimal 1.000.000 gram.','Weight must be greater than 0 and no more than 1,000,000 grams.'));
   if(!['shoot','whole','other'].includes(part))throw Error(tr('Bagian tanaman yang ditimbang tidak dikenal.','Unknown plant part for this weight.'));
   if(typeof harvest!=='boolean')throw Error(tr('Status panen akhir tidak valid.','Invalid final harvest status.'));
   if(harvest){
    if(finals.has(plantId))throw Error(tr('Satu tanaman hanya dapat memiliki satu panen akhir.','Each plant can only have one final harvest.'));
    finals.set(plantId,date);
   }
   const note=text(row.note===undefined?'':row.note,180);
   if(topId!==null){
    const top=scans.get(topId);
    if(!top||top.plantId!==plantId||top.date!==date||top.view!=='top'){
     throw Error(tr('Pilih foto atas dari tanaman dan tanggal timbang yang sama atau lepas foto dari penimbangan.','Select an overhead photo of this plant taken on the weighing date or unlink the photo.'));
    }
   }
   if(sideId!==null){
    const side=scans.get(sideId);
    if(topId===null||!side||side.plantId!==plantId||side.date!==date||side.view!=='side'||!side.height){
     throw Error(tr('Foto samping memerlukan foto atas dan konfirmasi tinggi pada tanaman dan tanggal timbang yang sama.','A side photo requires an overhead photo and confirmed height for the same plant and weighing date.'));
    }
   }
   weights.push({id:weightId,plantId,date,time,grams,part,harvest,note,topId,sideId});
  }
  // The backup might list a final harvest before or after other readings.
  for(const w of weights){
   if(finals.has(w.plantId)&&w.date>finals.get(w.plantId))throw Error(tr('Tanggal timbang tidak boleh melewati panen akhir.','The weighing date cannot be after the final harvest.'));
  }
  return weights;
 }
 function validate(input){
  if(input?.version!==1||!Array.isArray(input.plants)||!Array.isArray(input.care)||!Array.isArray(input.links)){
   throw Error(tr('Format atau versi cadangan Kebun Digital tidak didukung.','Unsupported Garden backup format or version.'));
  }
  const data=empty(),plants=new Map(),logs=new Set(),scans=new Map();
  for(const p of input.plants){
   const plant={
    id:id(p?.id),name:text(p.name,60,true),species:text(p.species,80),planted:date(p.planted),
    location:text(p.location,80),medium:text(p.medium,80),
    waterEvery:interval(p.waterEvery),feedEvery:interval(p.feedEvery)
   };
   if(p.target!=null)plant.target=harvestTarget(p.target);
   if(plants.has(plant.id))throw Error(tr('ID tanaman ganda.','Duplicate plant ID.'));
   plants.set(plant.id,plant);
   data.plants.push(plant);
  }
  function reference(row){
   const plant=plants.get(row?.plantId);
   if(!plant)throw Error(tr('Catatan mengacu ke tanaman yang tidak tersedia.','This record refers to a missing plant.'));
   return {plantId:plant.id,date:date(row.date,plant.planted)};
  }
  for(const row of input.care){
   const log={id:id(row?.id),...reference(row),type:row.type,note:text(row.note,180)};
   if(!['water','feed'].includes(log.type))throw Error(tr('Jenis perawatan tidak dikenal.','Unknown care type.'));
   if(logs.has(log.id))throw Error(tr('ID catatan perawatan ganda.','Duplicate care record ID.'));
   logs.add(log.id);
   data.care.push(log);
  }
  for(const row of input.links){
   const link={...reference(row),scanId:row.scanId,view:row.view,height:row.height};
   if(!Number.isSafeInteger(link.scanId)||link.scanId<0||link.scanId>8640000000000000)throw Error(tr('ID pemindaian tidak valid.','Invalid scan ID.'));
   if(!['top','side','other'].includes(link.view)||typeof link.height!=='boolean'||(link.height&&link.view!=='side')){
    throw Error(tr('Periksa sudut foto. Tinggi hanya dapat dicatat dari samping.','Check the photo angle. Height can only be recorded from a side view.'));
   }
   if(scans.has(link.scanId))throw Error(tr('Satu foto hanya dapat dihubungkan sekali.','Each photo can only be linked once.'));
   scans.set(link.scanId,link);
   data.links.push(link);
  }
  if(input.weights!==undefined){
   const weights=normalizeWeights(input.weights,reference,scans);
   if(weights.length)data.weights=weights;
  }
  return data;
 }

 function checkSize(raw){
  if(typeof raw!=='string'||raw.length>maxBytes||new Blob([raw]).size>maxBytes){
   throw Error(tr('Ukuran data Kebun Digital maksimal 4 MiB.','Garden data must be 4 MiB or smaller.'));
  }
 }
 function decode(raw){
  checkSize(raw);
  let input;
  try{input=JSON.parse(raw)}catch{throw Error(tr('File JSON tidak dapat dibaca.','Unable to read the JSON file.'))}
  return validate(input);
 }
 function encode(data){
  const raw=JSON.stringify(data);
  checkSize(raw);
  return raw;
 }
 function read(){
  let raw=null,issue=null,data=empty();
  try{raw=localStorage.getItem(key)}catch{issue='blocked'}
  if(raw!==null){
   try{data=decode(raw)}catch{issue='damaged'}
  }
  snapshot={raw,issue};
  return {data,issue,raw};
 }
 function write(input){
  const previous=snapshot||read();
  if(previous.issue==='blocked')throw Error(blocked);
  if(previous.issue==='damaged')throw Error(tr('Data kebun tidak dapat dibaca. Data asli tetap disimpan.','Unable to read Garden data. The original data is still saved.'));
  // Older callers may omit this collection. Only an explicit array can
  // remove existing labels, and all retained links are validated again.
  if(input&&input.weights===undefined&&previous.raw!==null){
   const stored=JSON.parse(previous.raw);
   if(stored.weights?.length)input={...input,weights:stored.weights};
  }
  const data=validate(input),raw=encode(data);
  let current;
  try{current=localStorage.getItem(key)}catch{throw Error(blocked)}
  if(current!==previous.raw)throw Error(tr('Kebun berubah di tab lain. Muat ulang halaman.','The garden changed in another tab. Reload the page.'));
  try{localStorage.setItem(key,raw)}catch(error){
   if(error.name==='QuotaExceededError')throw Error(tr('Penyimpanan browser penuh. Cadangkan data sebelum mengosongkan ruang.','Browser storage is full. Back up your data before clearing space.'));
   throw Error(blocked);
  }
  snapshot={raw,issue:null};
  return data;
 }
 function exportJSON(data){return encode(validate(data))}
 function merge(input,raw){
  const current=validate(input),backup=decode(raw),added={plants:0,care:0,links:0};
  if(current.weights||backup.weights){
   current.weights??=[];
   backup.weights??=[];
   added.weights=0;
  }
  let skipped=0;
  for(const name of Object.keys(added)){
   const field=name==='links'?'scanId':'id';
   const existing=new Set(current[name].map(row=>row[field]));
   for(const row of backup[name]){
    if(existing.has(row[field])){skipped++;continue}
    current[name].push(row);
    added[name]++;
   }
  }
  // A local planting date may differ from the imported plant's date.
  // Recheck relationships and the combined size before offering to save.
  const data=validate(current);
  encode(data);
  return {data,added,skipped};
 }
 return Object.freeze({key,read,write,exportJSON,merge,maxBytes});
})();

// Pl@ntNet identification shared by server.js and the website. On the website
// the browser calls Pl@ntNet itself, with a key limited to authorized domains.
globalThis.FloraPlantNet=(()=>{
 const clean=value=>typeof value==='string'?value.trim():'';
 // Pl@ntNet also names photos without a plant, with scores around 1%.
 const minScore=.05;
 const failures={
  NO_MATCH:[422,'Tanaman belum dikenali. Coba foto daun yang lebih jelas.','No match found. Try a clearer photo of the leaves.'],
  BAD_RESPONSE:[502,'Data dari Pl@ntNet tidak valid. Coba lagi nanti.','Invalid response from Pl@ntNet. Try again later.'],
  TIMEOUT:[504,'Pl@ntNet terlalu lama merespons. Silakan coba lagi.','Pl@ntNet timed out. Try again later.'],
  QUOTA_EXCEEDED:[429,'Kuota Pl@ntNet habis. Coba lagi nanti.','Pl@ntNet quota exceeded. Try again later.'],
  KEY_REJECTED:[503,'Pl@ntNet menolak kunci API. Periksa kunci dan izinnya.','Pl@ntNet rejected the API key. Check the key and its permissions.'],
  IMAGE_REJECTED:[422,'Pl@ntNet menolak gambar ini. Pilih foto lain.','Pl@ntNet rejected this image. Choose another photo.'],
  PROVIDER_ERROR:[502,'Pl@ntNet sedang tidak tersedia. Coba lagi nanti.','Pl@ntNet is unavailable. Try again later.'],
  UNREACHABLE:[502,'Pl@ntNet tidak terhubung. Silakan coba lagi.','Could not connect to Pl@ntNet. Try again later.']
 };
 function failure(name){
  const [status,id,en]=failures[name];
  return {status,code:name==='UNREACHABLE'?'PROVIDER_ERROR':name,id,en};
 }
 function rejected(status){
  if(status===404)return 'NO_MATCH';
  if(status===429)return 'QUOTA_EXCEEDED';
  if(status===401||status===403)return 'KEY_REJECTED';
  if(status===408||status===504)return 'TIMEOUT';
  return [400,413,415,422].includes(status)?'IMAGE_REJECTED':'PROVIDER_ERROR';
 }
 function gbifId(value){
  if(Number.isSafeInteger(value)&&value>0)return String(value);
  return typeof value==='string'&&/^[1-9]\d*$/.test(value)?value:'';
 }
 async function findGbifId(latin,clientSignal){
  const url=new URL('https://api.gbif.org/v1/species/match');
  url.searchParams.set('name',latin);
  try{
   const signal=AbortSignal.any([clientSignal,AbortSignal.timeout(3500)]);
   const response=await fetch(url,{signal,redirect:'error'});
   if(response.ok){
    const match=await response.json();
    if(match?.matchType==='EXACT')return gbifId(match.usageKey);
   }else await response.body?.cancel();
  }catch{
   // GBIF enrichment is optional. The Pl@ntNet result is still useful.
  }
  return '';
 }
 // Species missing from the bundled names may still have an Indonesian name in GBIF.
 async function findLocalName(item,clientSignal){
  if(!item.id||FloraNames.lookup(item.latin).length)return;
  try{
   const signal=AbortSignal.any([clientSignal,AbortSignal.timeout(3500)]);
   const response=await fetch(new URL('https://api.gbif.org/v1/species/'+item.id+'/vernacularNames?limit=1000'),{signal,redirect:'error'});
   if(response.ok)item.name=FloraNames.fromGbif((await response.json())?.results,item.latin)||item.name;
   else await response.body?.cancel();
  }catch{
   // Keep the name from Pl@ntNet, or the scientific name.
  }
 }
 function candidates(results){
  const valid=[];
  for(const item of results){
   const species=item?.species,score=item?.score;
   const latin=clean(species?.scientificNameWithoutAuthor);
   if(!latin||!Number.isFinite(score)||score<0||score>1)continue;
   const names=species.commonNames;
   valid.push({
    score,latin,
    name:(Array.isArray(names)&&clean(names[0]))||latin,
    family:clean(species.family?.scientificNameWithoutAuthor)||'—',
    id:gbifId(item.gbif?.id)
   });
   if(valid.length===3)break;
  }
  return valid;
 }
 // Resolve to {results} or a failure. Reject only when the caller aborts.
 async function identify({key,photo,lang,signal:client}){
  const signal=AbortSignal.any([client,AbortSignal.timeout(25000)]);
  function send(language){
   const data=new FormData();
   data.append('images',photo,'photo.jpg');
   data.append('organs','auto');
   const url=new URL('https://my-api.plantnet.org/v2/identify/all');
   url.searchParams.set('api-key',key);
   if(language)url.searchParams.set('lang',language);
   return fetch(url,{method:'POST',body:data,signal,redirect:'error'});
  }
  try{
   let response=await send(lang);
   if(response.status===400&&lang){
    // The language only affects common names, so it must not block a match.
    await response.body?.cancel();
    response=await send();
   }
   if(!response.ok){
    await response.body?.cancel();
    return failure(rejected(response.status));
   }
   const payload=await response.json();
   if(!Array.isArray(payload?.results))return failure('BAD_RESPONSE');
   if(!payload.results.length)return failure('NO_MATCH');
   const results=candidates(payload.results);
   if(!results.length)return failure('BAD_RESPONSE');
   if(results[0].score<minScore)return failure('NO_MATCH');
   if(!results[0].id)results[0].id=await findGbifId(results[0].latin,client);
   if(lang==='id')await Promise.all(results.map(item=>findLocalName(item,client)));
   client.throwIfAborted();
   return {results};
  }catch(error){
   client.throwIfAborted();
   if(signal.aborted||error.name==='TimeoutError')return failure('TIMEOUT');
   return failure(error instanceof SyntaxError?'BAD_RESPONSE':'UNREACHABLE');
  }
 }
 return Object.freeze({identify});
})();

// View and actions for Riwayat, with favorites as a filter. All writes go through FloraHistory.
function createLibrary(){
 const search=$('#search'),filter=$('#filter'),backup=$('#backup'),entries=$('#entries');
 const warning=$('#storageWarning'),favorites=$('#favorites');
 const resultCount=n=>n+tr(' hasil',n===1?' result':' results');
 const date=new Intl.DateTimeFormat(uiLocale(),{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
 let state=FloraHistory.read(),savedOnly=false;

 function write(records){
  try{
   state.records=FloraHistory.write(records);
   return true;
  }catch(e){
   toast(e.message);
   return false;
  }
 }
 function nextId(){
  let id=Date.now();
  while(state.records.some(entry=>entry.id===id))id++;
  return id;
 }
 function store(entry,update=false){
  // A new scan can join records added by another tab without replacing them.
  if(!update)state=FloraHistory.read();
  const exists=state.records.some(row=>row.id===entry.id);
  if(exists!==update){
   toast(tr('Riwayat sudah berubah. Buka kembali Riwayat untuk melihat hasil terbaru.','History has changed. Reopen History to see the latest results.'));
   return false;
  }
  return write([entry,...state.records.filter(row=>row.id!==entry.id)]);
 }
 function remove(id){return write(state.records.filter(row=>row.id!==id))}

 function onlyFavorites(value){
  savedOnly=value;
  favorites.setAttribute('aria-pressed',value);
  const hash=value?'#saved':'#history';
  if(location.hash!==hash)history.replaceState(null,'',hash);
 }
 function reset(){
  search.value=filter.value='';
  render();
 }
 function render(){
  const term=search.value.trim().toLowerCase();
  const all=state.records.filter(row=>!savedOnly||row.saved);
  const list=all.filter(row=>(!filter.value||row.type===filter.value)&&
   (!term||[scanDisplay(row),...row.results,...row.results.map(localPlant)].some(item=>[item.name,item.latin,item.family,...(item.others||[])].some(text=>text?.toLowerCase().includes(term)))));
  $('#count').textContent=(list.length===all.length?'':list.length+tr(' dari ',' of '))+resultCount(all.length);
  if(!list.length){
   const title=all.length?tr('Tidak ada hasil yang cocok','No matching results'):savedOnly?tr('Belum ada favorit','No favorites yet'):tr('Belum ada pemindaian','No scans yet');
   entries.innerHTML='<div class="empty">'+icons.Sprout+'<h2>'+title+'</h2>'+
    (all.length?button('reset',tr('Hapus filter','Clear filters'),'RotateCcw'):savedOnly&&state.records.length?'<p>'+tr('Buka satu hasil, lalu pilih Jadikan favorit.','Open a result, then select Add to favorites.')+'</p>'+button('showAll',tr('Lihat semua riwayat','Show all history'),'History'):button('first',tr('Buka pemindai','Open scanner'),'ScanLine','primary'))+'</div>';
   if(all.length)on('reset',reset);
   else if($('#showAll'))on('showAll',()=>{onlyFavorites(false);render()});
   else on('first',()=>location.hash='#scan');
   return;
  }
  entries.innerHTML=list.map(x=>card(scanDisplay(x),photoFor(x),scanType(x.type)+' · '+date.format(x.id),x.saved)).join('');
  entries.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
   history.pushState(null,'','#scan');
   route();
   show(list[i]);
   stage.scrollIntoView({block:'nearest'});
  });
 }
 function download(json,name){
  const link=document.createElement('a');
  const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  link.href=url;
  link.download='tiliktunas-'+name+'-'+new Date().toISOString().slice(0,10)+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function recover(){
  const {raw,records}=state;
  modal('<h2>'+tr('Pulihkan riwayat?','Recover history?')+'</h2><p>'+tr('TilikTunas dapat membaca ','TilikTunas can read ')+resultCount(records.length)+
   tr('. Pemulihan akan mengganti data lama dengan hasil yang terbaca dan menghapus bagian yang rusak. Unduh salinan asli terlebih dahulu jika ingin menyimpannya.','. Recovery replaces the old data with readable results and removes damaged records. Download a copy first to keep the original data.')+'</p>'+
   button('downloadOriginal',tr('Unduh data asli','Download original data'),'Upload')+button('repair',tr('Pulihkan ','Recover ')+resultCount(records.length),'RotateCcw','primary'));
  on('downloadOriginal',()=>download(raw,'asli'));
  on('repair',()=>{
   dialog.close();
   try{
    FloraHistory.repair(raw,records);
    open(false);
    toast(tr('Riwayat dipulihkan.','History recovered.'));
   }catch(e){toast(e.message)}
  });
 }
 function refresh(){
  state=FloraHistory.read();
  return state;
 }
 function open(saved){
  onlyFavorites(saved);
  refresh();
  warning.hidden=!state.issue;
  $('#exportHistory').disabled=!state.records.length;
  $('#importHistory').disabled=!!state.issue;
  if(state.issue==='blocked'){
   warning.textContent=tr('Penyimpanan browser diblokir. Izinkan penyimpanan situs untuk membuka dan menyimpan hasil.','Browser storage is blocked. Allow site storage to open and save results.');
  }else if(state.issue){
   warning.innerHTML='<p>'+tr('Sebagian riwayat tidak dapat dibaca. Data asli tetap disimpan sampai kamu memilih pemulihan.','Part of your history cannot be read. Your original data stays in place until you choose to recover it.')+'</p>'+
    button('recover',tr('Tinjau pemulihan','Review recovery'),'RotateCcw');
   on('recover',recover);
  }
  reset();
 }

 search.oninput=filter.onchange=render;
 favorites.onclick=()=>{onlyFavorites(!savedOnly);render()};
 on('exportHistory',()=>{
  const {records}=state;
  modal('<h2>'+tr('Ekspor riwayat','Export history')+'</h2><p>'+tr('File JSON berisi seluruh ','The JSON file contains ')+resultCount(records.length)+
   tr(' yang terbaca, termasuk pratinjau foto pribadi dan penanda favorit. Jaga kerahasiaan file ini.',', including personal photo previews and favorites. Keep this file private.')+'</p>'+
   button('download',tr('Unduh cadangan','Download backup'),'Upload','primary'));
  on('download',()=>{
   dialog.close();
   try{download(FloraHistory.exportJSON(records),'riwayat')}catch(e){toast(e.message)}
  });
 });
 on('importHistory',()=>backup.click());
 backup.onchange=async()=>{
  const file=backup.files[0];
  backup.value='';
  if(!file)return;
  if(file.size>FloraHistory.maxBytes)return toast(tr('Pilih file JSON hingga 12 MiB.','Select a JSON file up to 12 MiB.'));
  const id=generation;
  try{
   const text=await file.text();
   if(generation!==id||dialog.open)return;
   const original=state;
   const merged=FloraHistory.merge(state.records,text);
   const skipped=merged.skipped+tr(' duplikat dilewati.',merged.skipped===1?' duplicate skipped.':' duplicates skipped.');
   if(!merged.added)return toast(tr('Tidak ada hasil baru. ','No new results. ')+skipped);
   modal('<h2>'+tr('Impor riwayat?','Import history?')+'</h2><p>'+merged.added+tr(' hasil baru akan ditambahkan. ',merged.added===1?' new result will be added. ':' new results will be added. ')+
    skipped+tr(' Semua hasil lama tetap ada.',' Your existing results will be kept.')+'</p>'+
    button('acceptImport',tr('Tambahkan hasil','Add results'),'Check','primary'));
   on('acceptImport',()=>{
    dialog.close();
    if(original!==state)return toast(tr('Riwayat sudah berubah. Ulangi impor.','History has changed. Import the file again.'));
    if(write(merged.records)){
     open(false);
     toast(resultCount(merged.added)+tr(' ditambahkan.',' added.'));
    }
   });
  }catch(e){toast(e.message||tr('Cadangan tidak dapat dibaca.','Unable to read the backup.'))}
 };
 addEventListener('storage',e=>{
  if(e.key!==null&&e.key!=='flora-v1')return;
  if(!$('#validation').hidden){
   if(dialog.open)dialog.close();
   trials.refresh();
   toast(tr('Riwayat diperbarui dari tab lain.','History updated from another tab.'));
   return;
  }
  if($('#library').hidden)return;
  if(dialog.open)dialog.close();
  open(savedOnly);
  toast(tr('Riwayat diperbarui dari tab lain.','History updated from another tab.'));
 });
 function exportEntry(entry){
  try{download(FloraHistory.exportJSON([entry]),'hasil')}catch(e){toast(e.message)}
 }
 return {nextId,store,remove,open,exportEntry,refresh};
}

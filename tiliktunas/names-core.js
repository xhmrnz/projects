// Familiar Indonesian names for scientific names. Shared by the browser and server.js.
// Entries below fill gaps or correct the generated list in plant-names.js. The first
// name is shown, the rest appear as other names.
globalThis.FloraNames=(()=>{
 const corrections=`
Aglaonema commutatum|Sri Rejeki|Aglonema
Allium cepa|Bawang Merah|Bawang Bombay
Allium fistulosum|Daun Bawang
Allium schoenoprasum|Kucai
Allium tuberosum|Kucai
Amaranthus tricolor|Bayam
Ananas comosus|Nanas|Nenas
Anthurium andraeanum|Anturium
Arachis hypogaea|Kacang Tanah
Asplenium nidus|Paku Sarang Burung|Kadaka
Averrhoa carambola|Belimbing|Belimbing Manis
Bougainvillea glabra|Bugenvil|Bunga Kertas
Bougainvillea spectabilis|Bugenvil|Bunga Kertas
Brassica oleracea|Kubis|Kol|Brokoli|Kembang Kol
Brassica rapa|Sawi|Caisim|Pakcoy
Capsicum annuum|Cabai|Cabe|Paprika
Capsicum frutescens|Cabai Rawit|Cabe Rawit
Chrysanthemum indicum|Krisan|Seruni
Chrysanthemum morifolium|Krisan|Seruni
Citrus aurantiifolia|Jeruk Nipis
Citrus aurantium|Jeruk Pahit
Citrus limon|Lemon
Citrus reticulata|Jeruk Keprok|Jeruk Mandarin
Citrus sinensis|Jeruk Manis
Cucumis melo|Melon
Cucumis sativus|Mentimun|Timun
Cucurbita maxima|Labu Kuning
Cucurbita moschata|Labu Kuning|Waluh
Daucus carota|Wortel
Dracaena sanderiana|Bambu Hoki|Bambu Rejeki
Dracaena trifasciata|Lidah Mertua
Ficus lyrata|Ketapang Biola|Biola Cantik
Fragaria ananassa|Stroberi
Glycine max|Kedelai
Gossypium hirsutum|Kapas
Hylocereus undatus|Buah Naga
Ixora coccinea|Asoka|Soka
Jasminum sambac|Melati|Melati Putih
Kalanchoe pinnata|Cocor Bebek|Sosor Bebek
Litchi chinensis|Leci
Mentha piperita|Daun Mint
Mentha spicata|Daun Mint
Monstera adansonii|Janda Bolong
Monstera deliciosa|Monstera
Musa acuminata|Pisang
Musa balbisiana|Pisang Klutuk|Pisang Batu
Nicotiana tabacum|Tembakau
Ocimum basilicum|Selasih|Kemangi
Pachyrhizus erosus|Bengkuang
Petroselinum crispum|Peterseli
Phalaenopsis amabilis|Anggrek Bulan
Pisum sativum|Kacang Polong|Kapri
Plumeria alba|Kamboja Putih
Plumeria rubra|Kamboja|Kamboja Merah
Raphanus sativus|Lobak
Rosa chinensis|Mawar
Rosmarinus officinalis|Rosemary
Salvia rosmarinus|Rosemary
Sansevieria trifasciata|Lidah Mertua
Sechium edule|Labu Siam
Solanum lycopersicum|Tomat
Sorghum bicolor|Sorgum
Spinacia oleracea|Bayam Jepang
Tagetes erecta|Tahi Kotok|Gemitir|Marigold
Vigna radiata|Kacang Hijau
Vigna unguiculata|Kacang Panjang|Kacang Tunggak
Vitis vinifera|Anggur
Zamioculcas zamiifolia|Pohon Dolar
Zinnia elegans|Zinia
`;
 // Compare species only. Hybrid signs, authors and varieties do not change the common name.
 function species(latin){
  if(typeof latin!=='string')return '';
  return latin.normalize('NFC').replace(/×/g,' ').trim().split(/\s+/).filter(word=>word.toLowerCase()!=='x').slice(0,2).join(' ').toLowerCase();
 }
 const title=name=>name.replace(/(^|\s)\p{Ll}/gu,c=>c.toUpperCase());
 const index=new Map();
 for(const line of ((globalThis.FloraPlantNames||'')+corrections).split('\n')){
  const [latin,...names]=line.trim().split('|');
  if(names.length)index.set(species(latin),names.map(title));
 }
 const lookup=latin=>index.get(species(latin))||[];

 // GBIF mixes national, regional and misspelled names. Prefer the one most sources agree on.
 function fromGbif(rows,latin){
  const votes=new Map();
  for(const row of Array.isArray(rows)?rows:[]){
   if(row?.language!=='ind'||typeof row.vernacularName!=='string')continue;
   const name=title(row.vernacularName.normalize('NFC').replace(/\s+/g,' ').trim());
   if(name.length>60||!/^\p{L}[\p{L}\p{M}\d '’().-]*$/u.test(name)||species(name)===species(latin))continue;
   votes.set(name,(votes.get(name)||0)+1);
  }
  let best='';
  for(const [name,count] of votes)if(!best||count>votes.get(best))best=name;
  return best;
 }
 return Object.freeze({lookup,fromGbif,species});
})();

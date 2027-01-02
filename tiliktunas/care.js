// Short care advice for plants people commonly grow in Indonesia, in our own words.
// Each row: scientific name | light | water | caution | source page.
// The source is a page of the NC State Extension Gardener Plant Toolbox, or a page number
// of NParks Flora & Fauna Web. Without one, the page is named after the plant.
// A genus alone covers every species in it that has no row of its own.
globalThis.FloraCare=(()=>{
 const table=`
Monstera deliciosa|bright|top|toxic
Monstera adansonii|bright|moist|toxic
Epipremnum aureum|low|top|toxic
Dracaena|bright|top|toxic
Dracaena trifasciata|bright|dry|toxic
Sansevieria trifasciata|bright|dry|toxic|dracaena-trifasciata
Dracaena fragrans|low|moist|toxic
Dracaena sanderiana|low|moist|toxic
Zamioculcas zamiifolia|low|dry|toxic
Spathiphyllum|low|top|toxic
Aglaonema|low|top|toxic
Anthurium|bright|top|toxic
Chlorophytum comosum|low|moist
Dieffenbachia seguine|bright|top|severe
Ficus elastica|bright|top|pets
Ficus lyrata|bright|moist|toxic
Ficus benjamina|mixed|top|pets
Philodendron|bright|moist|toxic
Philodendron hederaceum|low|moist|toxic
Philodendron bipinnatifidum|bright|moist|toxic
Thaumatophyllum bipinnatifidum|bright|moist|toxic|philodendron-bipinnatifidum
Syngonium podophyllum|bright|moist|toxic
Caladium|bright|moist|toxic
Caladium bicolor|low|moist|toxic
Alocasia|bright|moist|toxic
Colocasia esculenta|mixed|moist|toxic
Goeppertia|bright|moist
Calathea|bright|moist||goeppertia
Maranta leuconeura|bright|moist
Begonia|low|moist|toxic
Peperomia obtusifolia|bright|top
Pilea peperomioides|bright|moist
Hoya carnosa|bright|dry
Tradescantia zebrina|mixed|top|toxic
Coleus scutellarioides|bright|moist|toxic
Plectranthus scutellarioides|bright|moist|toxic|coleus-scutellarioides
Nephrolepis exaltata|low|moist
Asplenium nidus|bright|moist
Platycerium bifurcatum|bright|top
Heptapleurum arboricola|low|dry|toxic
Schefflera arboricola|low|dry|toxic|heptapleurum-arboricola
Polyscias fruticosa|bright|top|pets
Pachira aquatica|bright|moist|toxic
Chrysalidocarpus lutescens|mixed|moist|toxic
Dypsis lutescens|mixed|moist|toxic|chrysalidocarpus-lutescens
Rhapis excelsa|low|moist
Cycas revoluta|bright|top|severe
Phalaenopsis|low|orchid
Dendrobium|bright|orchid
Cattleya|bright|orchid
Oncidium|bright|orchid
Aloe vera|mixed|dry|toxic
Crassula ovata|mixed|dry|pets
Echeveria|mixed|dry
Sedum morganianum|mixed|dry
Kalanchoe blossfeldiana|bright|dry|toxic
Adenium obesum|sun|dry|toxic
Euphorbia milii|sun|top|toxic
Euphorbia pulcherrima|bright|top|toxic
Euphorbia tirucalli|mixed|dry|toxic
Codiaeum variegatum|mixed|top|toxic
Cordyline fruticosa|low|top|toxic
Bougainvillea|sun|dry
Bougainvillea glabra|mixed|dry
Hibiscus rosa-sinensis|mixed|moist
Jasminum|sun|moist
Ixora coccinea|sun|moist
Plumeria rubra|sun|top||3074
Plumeria obtusa|sun|top||3072
Rosa chinensis|mixed|moist
Gardenia jasminoides|mixed|moist|toxic
Hydrangea macrophylla|low|moist|toxic
Hippeastrum|mixed|moist|toxic
Dahlia|mixed|moist|toxic
Gerbera jamesonii|mixed|moist
Chrysanthemum morifolium|sun|moist|toxic|chrysanthemum-x-morifolium
Tagetes erecta|mixed|top|toxic
Helianthus annuus|sun|top
Zinnia elegans|sun|top
Cosmos bipinnatus|mixed|top
Impatiens balsamina|mixed|moist|toxic
Celosia argentea|sun|top
Catharanthus roseus|mixed|moist|toxic
Portulaca grandiflora|sun|dry
Pentas lanceolata|mixed|top
Cuphea hyssopifolia|sun|top
Ruellia simplex|mixed|moist
Lantana camara|sun|top|toxic
Duranta erecta|mixed|moist|severe
Allamanda cathartica|sun|moist|toxic
Antigonon leptopus|mixed|moist
Clitoria ternatea|sun|top
Strelitzia reginae|mixed|top|toxic
Canna generalis|mixed|moist||canna-x-generalis
Nelumbo nucifera|sun|wet
Nymphaea|mixed|wet
Orthosiphon aristatus|sun|top||2285
Capsicum annuum|sun|moist
Capsicum frutescens|mixed|moist
Solanum lycopersicum|sun|moist|leaves
Solanum melongena|sun|moist|leaves
Solanum tuberosum|sun|moist|leaves
Cucumis sativus|sun|moist
Cucumis melo|sun|moist
Citrullus lanatus|sun|moist
Cucurbita moschata|sun|moist
Cucurbita maxima|sun|moist
Momordica charantia|mixed|moist|seeds
Luffa aegyptiaca|sun|moist
Lactuca sativa|mixed|moist
Ipomoea aquatica|sun|wet||1422
Amaranthus tricolor|mixed|top
Spinacia oleracea|mixed|moist
Brassica rapa|mixed|moist||brassica-rapa-chinensis-group
Brassica juncea|mixed|moist
Brassica oleracea|mixed|moist
Abelmoschus esculentus|sun|moist
Vigna unguiculata|sun|top
Arachis hypogaea|sun|moist
Glycine max|sun|top
Manihot esculenta|mixed|top|raw
Ipomoea batatas|mixed|top
Daucus carota|mixed|moist||daucus-carota-subsp-sativus
Allium cepa|sun|moist|pets
Allium sativum|sun|moist|pets
Allium schoenoprasum|mixed|top|pets
Allium tuberosum|sun|moist
Apium graveolens|sun|moist
Petroselinum crispum|sun|moist|pets
Coriandrum sativum|mixed|moist
Ocimum basilicum|mixed|moist
Mentha spicata|mixed|moist|pets
Mentha piperita|mixed|moist|pets|mentha-x-piperita
Salvia rosmarinus|sun|top
Rosmarinus officinalis|sun|top||salvia-rosmarinus
Stevia rebaudiana|mixed|moist
Cymbopogon citratus|sun|moist|pets
Zingiber officinale|bright|moist
Curcuma longa|mixed|moist
Pandanus amaryllifolius|mixed|moist||2299
Moringa oleifera|sun|top||3034
Mangifera indica|sun|top||3013
Carica papaya|sun|top||2785
Psidium guajava|sun|top||2374
Musa acuminata|mixed|moist
Persea americana|sun|moist
Ananas comosus|bright|top
Citrus aurantiifolia|sun|top|pets|citrus-x-aurantiifolia
Citrus limon|sun|moist|pets|citrus-x-limon
Citrus sinensis|sun|moist|pets|citrus-x-sinensis
Citrus hystrix|mixed|top||3670
Selenicereus undatus|sun|top
Hylocereus undatus|sun|top||selenicereus-undatus
Fragaria ananassa|mixed|moist||fragaria-x-ananassa
Vitis vinifera|sun|top
Punica granatum|mixed|top
Ficus carica|mixed|moist|pets
`;
 const text={
  sun:['Matahari langsung, minimal 6 jam sehari.','Direct sun, at least 6 hours a day.'],
  mixed:['Matahari langsung atau teduh sebagian hari.','Direct sun, or shade for part of the day.'],
  bright:['Tempat terang, terlindung dari matahari terik.','A bright spot, away from harsh sun.'],
  low:['Tempat terang tanpa matahari terik. Tahan agak teduh.','A bright spot without harsh sun. Tolerates some shade.'],
  dry:['Siram setelah tanah benar-benar kering.','Water after the soil has dried out completely.'],
  top:['Siram saat permukaan tanah sudah kering.','Water when the surface of the soil feels dry.'],
  moist:['Jaga tanah tetap lembap, tetapi tidak tergenang.','Keep the soil moist, but not waterlogged.'],
  wet:['Butuh banyak air. Tumbuh di tanah basah atau di air.','Needs plenty of water. Grows in wet soil or in water.'],
  orchid:['Siram saat media tanamnya mulai kering. Jangan sampai terendam.','Water when the potting mix starts to dry. Never leave it standing in water.'],
  toxic:['Beracun jika termakan. Jauhkan dari anak dan hewan.','Poisonous if eaten. Keep away from children and pets.'],
  severe:['Sangat beracun jika termakan. Jauhkan dari anak dan hewan.','Highly poisonous if eaten. Keep away from children and pets.'],
  pets:['Berbahaya bagi kucing dan anjing jika termakan.','Harmful to cats and dogs if eaten.'],
  leaves:['Daunnya beracun, jangan dimakan.','The leaves are poisonous. Do not eat them.'],
  seeds:['Bijinya beracun, jangan dimakan.','The seeds are poisonous. Do not eat them.'],
  raw:['Umbi mentah beracun. Masak sampai matang.','The raw root is poisonous. Cook it thoroughly.']
 };
 const index=new Map();
 for(const line of table.trim().split('\n')){
  const [latin,light,water,caution='',page='']=line.split('|');
  const nparks=/^\d+$/.test(page);
  index.set(latin.toLowerCase(),{light,water,caution,
   source:nparks?'NParks Singapore':'NC State Extension',
   url:nparks?'https://www.nparks.gov.sg/florafaunaweb/flora/'+page[0]+'/'+page[1]+'/'+page:
    'https://plants.ces.ncsu.edu/plants/'+(page||latin.toLowerCase().replaceAll(' ','-'))+'/'});
 }
 function lookup(latin){
  const name=FloraNames.species(latin);
  return index.get(name)||index.get(name.split(' ')[0])||null;
 }
 // Empty when there is no advice for this plant.
 function html(latin){
  const care=lookup(latin);
  if(!care)return '';
  const line=(key,icon,label)=>'<li'+(icon==='Info'?' class="caution"':'')+'>'+icons[icon]+'<span><b>'+label+'</b>'+tr(...text[key])+'</span></li>';
  return '<section class="care"><h3>'+tr('Cara merawat','How to care for it')+'</h3><ul>'+
   line(care.light,'Sun',tr('Cahaya','Light'))+line(care.water,'Droplets',tr('Air','Water'))+
   (care.caution?line(care.caution,'Info',tr('Hati-hati','Caution')):'')+'</ul>'+
   '<p>'+tr('Panduan umum. ','General guide. ')+'<a href="'+care.url+'" target="_blank" rel="noopener">'+tr('Sumber: ','Source: ')+care.source+' ↗</a></p></section>';
 }
 return Object.freeze({lookup,html,names:[...index.keys()]});
})();

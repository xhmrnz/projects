// Fresh-weight prototype. Only the projected top-view area enters the fit.
// Identity groups the validation folds, never the predictors.
globalThis.FloraModel=(()=>{
 const minPlants=5;
 const positive=n=>Number.isFinite(n)&&n>0;
 const source=s=>s==null||s==='Lokal'||s==='Pl@ntNet';

 function eligible(row,species,part){
  if(typeof species!=='string'||!species.trim()||!['shoot','whole'].includes(part))return false;
  const f=row?.features;
  if(row?.status!=='ready'||!f||f.species!==species||f.part!==part)return false;
  if(row.demo||row.simulated||f.demo||f.simulated||!source(f.top_source)||!source(f.side_source))return false;
  if(typeof f.plant_id!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(f.plant_id))return false;
  const w=row.weight,p=row.plant;
  if(p?.id!=null&&p.id!==f.plant_id||w?.plantId!=null&&w.plantId!==f.plant_id)return false;
  if(p?.species!=null&&p.species!==species||w?.part!=null&&w.part!==part)return false;
  if(w?.grams!=null&&w.grams!==f.weight_g)return false;
  return positive(f.area_cm2)&&positive(f.weight_g)&&f.weight_g<=1000000;
 }

 // Merge centered sums, avoiding subtraction of large uncentered moments.
 // Empty sets are null. Each merge returns an immutable-by-convention summary.
 function merge(a,b){
  if(!a||!b)return a||b;
  const n=a.n+b.n,ratio=b.n/n,k=a.n*ratio;
  const dx=b.x-a.x,dy=b.y-a.y;
  return {
   n,x:a.x+dx*ratio,y:a.y+dy*ratio,
   xx:a.xx+b.xx+k*dx*dx,xy:a.xy+b.xy+k*dx*dy,yy:a.yy+b.yy+k*dy*dy
  };
 }
 function line(s){
  if(!positive(s.xx)||Math.sqrt(s.xx/s.n)<=Number.EPSILON*s.x)return null;
  const slope=s.xy/s.xx,intercept=s.y-slope*s.x;
  return Number.isFinite(slope)&&Number.isFinite(intercept)?{intercept,slope}:null;
 }
 function scores(points,key,total){
  let absolute=0,squared=0;
  for(const p of points){
   const error=p[key]-p.actual;
   absolute+=Math.abs(error);
   squared+=error*error;
  }
  const r2=total.yy===0?null:1-squared/total.yy;
  if(!Number.isFinite(squared)||!Number.isFinite(absolute)||(r2!==null&&!Number.isFinite(r2)))return null;
  return {mae:absolute/total.n,rmse:Math.sqrt(squared/total.n),r2};
 }
 function train(rows,{species,part}={}){
  const groups=new Map(),samples=[];
  let minArea=Infinity,maxArea=-Infinity;
  for(const row of rows){
   if(!eligible(row,species,part))continue;
   const {area_cm2:x,weight_g:y,plant_id:id}=row.features;
   const previous=groups.get(id);
   groups.set(id,merge(previous,{n:1,x,y,xx:0,xy:0,yy:0}));
   samples.push(row);
   minArea=Math.min(x,minArea);
   maxArea=Math.max(x,maxArea);
  }
  const count=samples.length,plants=groups.size;
  const unavailable=status=>({status,count,plants,model:null,metrics:null,baseline:null,points:[]});
  if(plants<minPlants)return unavailable('insufficient');

  // Leave one plant out, including ALL of its dates. Prefix and suffix
  // summaries build each fold without scanning the full dataset again or
  // subtracting the held-out plant's statistics from a global aggregate.
  const ids=[...groups.keys()],suffix=Array(plants+1).fill(null);
  for(let i=plants-1;i>=0;i--)suffix[i]=merge(groups.get(ids[i]),suffix[i+1]);
  const total=suffix[0],fit=line(total);
  if(!fit||!Number.isFinite(total.yy))return unavailable('degenerate');
  const folds=new Map();
  let prefix=null;
  for(let i=0;i<plants;i++){
   const training=merge(prefix,suffix[i+1]);
   const params=line(training);
   if(!params)return unavailable('degenerate');
   folds.set(ids[i],{...params,baseline:training.y});
   prefix=merge(prefix,groups.get(ids[i]));
  }
  // Do not clip held-out predictions or remove difficult cases from scores.
  const points=samples.map(row=>{
   const {area_cm2:area,weight_g:actual,plant_id:id}=row.features;
   const {slope,intercept,baseline}=folds.get(id);
   return {row,actual,area,predicted:intercept+slope*area,baseline};
  });
  const metrics=scores(points,'predicted',total),baseline=scores(points,'baseline',total);
  if(!metrics||!baseline)return unavailable('degenerate');
  const status=fit.slope>0&&metrics.mae<baseline.mae?'ready':'weak';
  const model={species,part,minArea,maxArea,...fit};
  return {status,count,plants,model,metrics,baseline,points};
 }

 function predict(report,area){
  const m=report?.model;
  if(report?.status!=='ready'||!m||!positive(area)||!positive(m.slope)||
     !Number.isFinite(m.intercept)||!positive(m.minArea)||!positive(m.maxArea)||
     area<m.minArea||area>m.maxArea)return null;
  const estimate=m.intercept+m.slope*area;
  return positive(estimate)?estimate:null;
 }
 return Object.freeze({minPlants,train,predict,eligible});
})();

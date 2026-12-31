// Short-term projection of calibrated top-view area. Dates represent local
// calendar days, so use UTC midnight only as a day index independent of DST.
globalThis.FloraForecast=(()=>{
 const ms=86400000;
 const dateAt=day=>new Date(day*ms).toISOString().split('T')[0];
 function index(date){
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return NaN;
  const day=Date.parse(date+'T00:00:00Z')/ms;
  return Number.isFinite(day)&&dateAt(day)===date?day:NaN;
 }
 // OLS with an intercept using differences. Subtract before multiplying
 // so that absolute timestamps and the initial size do not dominate.
 function rate(samples){
  let xy=0,xx=0;
  for(let i=0;i<samples.length;i++){
   for(let j=i+1;j<samples.length;j++){
    const a=samples[i],b=samples[j],dx=b.day-a.day;
    xy+=dx*(b.value-a.value);
    xx+=dx*dx;
   }
  }
  return xy/xx;
 }

 function project(points,{today,target}={}){
  const result={status:'insufficient',latest:null,slope:null,mae:null,horizon:0,
   series:[],targetStatus:'unset',targetDate:null};
  const quality=reason=>({...result,status:'quality',reason});
  if(!Array.isArray(points))return quality('invalid');
  if(points.length<5)return {...result,missing:5-points.length};
  const now=index(today);
  if(!Number.isFinite(now))return quality('invalid');
  const samples=[];
  let method;
  for(const point of points.slice(-5)){
   const day=index(point?.date);
   if(!Number.isFinite(day)||day>now||(samples.length&&day<=samples.at(-1).day)||
      !Number.isFinite(point.value)||point.value<=0)return quality('invalid');
   if(point.edge)return quality('edge');
   const methods=point.methods;
   if(!Array.isArray(methods)||methods.length!==1||!['manual','aruco'].includes(methods[0])||
      (method&&methods[0]!==method))return quality('method');
   method=methods[0];
   samples.push({day,value:point.value});
  }

  const last=samples.at(-1),horizon=Math.min(14,last.day-samples[0].day);
  const slope=rate(samples),recent=rate(samples.slice(-3));
  // Predict observations four and five using only their earlier dates.
  // Each prediction starts at the most recent measurement in its own fit.
  let mae=0;
  for(const i of [3,4]){
   const prev=samples[i-1],next=samples[i];
   const predicted=prev.value+rate(samples.slice(0,i))*(next.day-prev.day);
   mae+=Math.abs(predicted-next.value)/2;
  }
  if(![slope,recent,mae].every(Number.isFinite))return quality('invalid');
  const hasTarget=Number.isFinite(target)&&target>0;
  const reached=hasTarget&&last.value>=target;
  const report={...result,latest:{date:dateAt(last.day),value:last.value},
   slope,mae,horizon,targetStatus:reached?'reached':'unset'};
  if(now-last.day>=horizon)return {...report,status:'stale'};
  if(slope<=0||recent<=0)return {...report,status:'flat'};
  for(let i=1;i<=horizon;i++){
   const date=dateAt(last.day+i),value=last.value+slope*i;
   if(date.length!==10||!Number.isFinite(value))return quality('invalid');
   report.series.push({date,value});
  }
  if(hasTarget&&!reached){
   // Checking projected calendar days also handles an exact day boundary.
   const crossing=report.series.find(p=>p.value>=target);
   report.targetDate=crossing?.date??null;
   report.targetStatus=!crossing?'beyond':crossing.date<today?'overdue':'within';
  }
  return {...report,status:'ready'};
 }
 return Object.freeze({project});
})();

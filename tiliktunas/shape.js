// Turns one picture into points for the 3D view. A single photo holds no depth, so this is an
// illustration: a cutout plant gets a round pot and leaves on all sides, a full photo gets a soft relief.
const SHAPE_SIZE=230;

function shapeBlur(values,w,h,r){
 const pass=(from,step,lines,length,jump)=>{
  const to=new Float32Array(from.length);
  for(let line=0;line<lines;line++){
   let sum=0;
   const at=i=>line*jump+Math.max(0,Math.min(length-1,i))*step;
   for(let i=-r;i<=r;i++)sum+=from[at(i)];
   for(let i=0;i<length;i++){
    to[at(i)]=sum/(2*r+1);
    sum+=from[at(i+r+1)]-from[at(i-r)];
   }
  }
  return to;
 };
 return pass(pass(values,1,h,w,w),w,w,h,1);
}
// Distance in pixels from each marked cell to the nearest unmarked one.
function shapeDistance(mask,w,h){
 const d=new Float32Array(w*h),D=Math.SQRT2;
 const get=(x,y)=>x<0||y<0||x>=w||y>=h?0:d[y*w+x];
 for(let i=0;i<d.length;i++)d[i]=mask[i]?1e6:0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(mask[y*w+x])
  d[y*w+x]=Math.min(d[y*w+x],get(x-1,y)+1,get(x,y-1)+1,get(x-1,y-1)+D,get(x+1,y-1)+D);
 for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--)if(mask[y*w+x])
  d[y*w+x]=Math.min(d[y*w+x],get(x+1,y)+1,get(x,y+1)+1,get(x+1,y+1)+D,get(x-1,y+1)+D);
 return d;
}
function shapeParts(mask,w,h){
 const label=new Int16Array(w*h).fill(-1),parts=[];
 for(let start=0;start<mask.length;start++){
  if(!mask[start]||label[start]>=0)continue;
  const cells=[start];
  label[start]=parts.length;
  for(let n=0;n<cells.length;n++){
   const i=cells[n],x=i%w;
   for(const j of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<mask.length&&mask[j]&&label[j]<0){label[j]=parts.length;cells.push(j)}
  }
  parts.push(cells);
 }
 return {label,parts};
}

// The pot is the largest solid area without green that reaches the bottom of the plant.
function shapePot(opaque,green,w,h,bottom){
 const plain=Float32Array.from(opaque,(v,i)=>v&&!green[i]?1:0),soft=shapeBlur(plain,w,h,2);
 const {parts}=shapeParts(Uint8Array.from(opaque,(v,i)=>v&&soft[i]>.5?1:0),w,h);
 const cells=parts.sort((a,b)=>b.length-a.length)[0];
 if(!cells||cells.length<w*h*.012)return null;
 const rows=new Map();
 for(const i of cells){
  const y=Math.floor(i/w),x=i%w,row=rows.get(y)||[x,x,0];
  rows.set(y,[Math.min(row[0],x),Math.max(row[1],x),row[2]+1]);
 }
 const ys=[...rows.keys()].sort((a,b)=>a-b),top=ys[0],last=ys.at(-1);
 if(last<bottom-3||last-top<8||[...rows.values()].reduce((s,[a,b,n])=>s+n/(b-a+1),0)/rows.size<.75)return null;
 const middle=list=>list.sort((a,b)=>a-b)[list.length>>1];
 const axis=middle([...rows.values()].map(([a,b])=>(a+b)/2));
 const wide=ys.map(y=>{const [a,b]=rows.get(y);return Math.max(b-axis,axis-a)+.5});
 // Leaves in front of the pot hide part of some rows, so only the rounded base follows the picture.
 const full=middle([...wide]),tip=full*.17,base=last-(last-top)*.2;
 const radius=new Map(ys.map((y,n)=>[y,y<base?full:Math.min(full,wide[n])]));
 return {cells:new Set(cells),axis,radius,full,tip,rim:Math.min(last-4,Math.round(top+tip)),last};
}

function shapeCutout(frame,opaque,green){
 const {width:w,height:h,data}=frame,points=[];
 let top=h,bottom=0,sum=0,total=0;
 for(let i=0;i<opaque.length;i++)if(opaque[i]){const y=Math.floor(i/w);top=Math.min(top,y);bottom=Math.max(bottom,y);sum+=i%w;total++}
 if(!total)return points;
 const pot=shapePot(opaque,green,w,h,bottom),axis=pot?pot.axis:sum/total,ground=pot?pot.rim:bottom;
 const middle=(top+bottom)/2,unit=Math.max(w,h);
 const put=(x,y,z,i,shade)=>points.push([x/unit,(middle-y)/unit,z/unit,data[i*4]*shade|0,data[i*4+1]*shade|0,data[i*4+2]*shade|0]);

 if(pot){
  const dark=i=>data[i*4]+data[i*4+1]+data[i*4+2]<330;
  const wall=new Uint8Array(w*h);
  for(const i of pot.cells)wall[i]=Math.floor(i/w)>pot.rim+pot.tip*2||!dark(i)?1:0;
  // A hidden spot takes the colour of the nearest visible pot cell in its row.
  const near=(x,y)=>{
   const row=Math.max(0,Math.min(h-1,Math.round(y)))*w,at=Math.max(0,Math.min(w-1,Math.round(x)));
   for(let n=0;n<w;n++){
    if(at-n>=0&&wall[row+at-n])return row+at-n;
    if(at+n<w&&wall[row+at+n])return row+at+n;
   }
   return -1;
  };
  for(let y=pot.rim;y<=pot.last;y+=.8){
   const r=pot.radius.get(Math.round(y))||pot.full,steps=Math.ceil(2*Math.PI*r*1.15);
   for(let n=0;n<steps;n++){
    const a=2*Math.PI*n/steps,sin=Math.sin(a),cos=Math.cos(a);
    // The photo looks slightly down, so the front of each ring sits lower in the picture.
    const i=near(axis+sin*(r-2),Math.min(pot.last-2,y+pot.tip*Math.abs(cos)));
    if(i>=0)put(sin*r,y,cos*r,i,cos<0?.86+.14*(1+cos):1);
   }
  }
  const edge=pot.full*.93;
  const soil=[...pot.cells].filter(i=>dark(i)&&Math.floor(i/w)<=pot.rim+pot.tip);
  for(let r=0;r<pot.full;r+=.85){
   const steps=Math.max(1,Math.ceil(2*Math.PI*r*1.15));
   for(let n=0;n<steps;n++){
    const a=2*Math.PI*n/steps,x=Math.sin(a)*r,z=Math.cos(a)*r;
    const i=r<edge&&soil.length?soil[(n*7919+Math.round(r*131))%soil.length]:near(axis+x*.9,pot.rim+pot.tip*1.6);
    if(i>=0)put(x,r<edge?pot.rim+1.5:pot.rim,z,i,1);
    const base=near(axis+x*.9,pot.last-3),low=pot.radius.get(pot.last)||pot.full;
    if(base>=0&&r<low)put(x,pot.last,z,base,.7);
   }
  }
 }

 // Leaves are the thick parts of the remaining picture. Stems connect them to the soil.
 const plant=Uint8Array.from(opaque,(v,i)=>v&&!pot?.cells.has(i)?1:0);
 for(const cells of shapeParts(plant,w,h).parts)if(cells.length<unit*.25)for(const i of cells)plant[i]=0;
 const grown=shapeDistance(Uint8Array.from(shapeDistance(Uint8Array.from(plant,v=>1-v),w,h),d=>d>2?1:0),w,h);
 const closed=Uint8Array.from(grown,(d,i)=>plant[i]||d===0?1:0);
 const solid=shapeDistance(closed,w,h),thick=unit*.02;
 const {parts}=shapeParts(Uint8Array.from(solid,d=>d>thick?1:0),w,h);
 let reach=1;
 for(let i=0;i<plant.length;i++)if(plant[i])reach=Math.max(reach,Math.abs(i%w-axis));
 const leaves=[],owner=new Int16Array(w*h).fill(-1),far=new Float32Array(w*h).fill(1e6),queue=[];
 for(const cells of parts){
  if(cells.length<unit*.1)continue;
  const cx=cells.reduce((s,i)=>s+i%w,0)/cells.length,cy=cells.reduce((s,i)=>s+Math.floor(i/w),0)/cells.length;
  // The bundle of stems above the soil is not a leaf.
  if(pot&&cy>ground-(ground-top)*.3&&Math.abs(cx-axis)<pot.full*.6)continue;
  const size=Math.sqrt(cells.length/Math.PI)+thick;
  for(const i of cells)if(plant[i]){owner[i]=leaves.length;far[i]=0;queue.push(i)}
  leaves.push({x:cx-axis,y:cy,size});
 }
 if(!leaves.length)leaves.push({x:0,y:(top+ground)/2,size:reach});
 for(let n=0;n<queue.length;n++){
  const i=queue[n],x=i%w;
  for(const j of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<plant.length&&plant[j]&&owner[j]<0){owner[j]=owner[i];far[j]=far[i]+1;queue.push(j)}
 }
 const depth=new Float32Array(w*h),stems=[];
 for(let i=0;i<plant.length;i++)if(plant[i]){
  if(owner[i]<0)owner[i]=0;
  const leaf=leaves[owner[i]],x=i%w-axis,y=Math.floor(i/w);
  if(far[i]>thick*1.8&&leaves.length>1){if(y<ground)stems.push(i);continue}
  const u=x-leaf.x,v=y-leaf.y,front=.5*Math.sqrt(Math.max(0,reach*reach-leaf.x*leaf.x));
  depth[i]=front-.9*u*leaf.x/reach+.45*v-(u*u+v*v)/(4*leaf.size);
 }
 // Let every stem run smoothly from the middle of the pot to its leaf.
 for(let n=0;n<160;n++)for(let k=0;k<stems.length;k++){
  const i=stems[n%2?k:stems.length-1-k],x=i%w;
  let s=0,c=0;
  if(x&&plant[i-1]){s+=depth[i-1];c++}
  if(x<w-1&&plant[i+1]){s+=depth[i+1];c++}
  if(i>=w&&plant[i-w]){s+=depth[i-w];c++}
  if(i+w<plant.length&&plant[i+w]){s+=depth[i+w];c++}
  if(c)depth[i]=s/c;
 }
 for(const leaf of leaves)leaf.z=.5*Math.sqrt(Math.max(0,reach*reach-leaf.x*leaf.x));
 // The same leaves, turned around the pot, stand in for the sides the photo cannot show.
 for(const [turn,tall,shade] of [[0,1,1],[100,.93,.9],[183,.97,.86],[262,.9,.9]]){
  const a=turn*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const keep=leaves.map(leaf=>!turn||leaf.z*c-leaf.x*s<reach*.12);
  for(let i=0;i<plant.length;i++)if(plant[i]&&keep[owner[i]]&&!(far[i]>thick*1.8&&Math.floor(i/w)>ground+2)){
   const x=i%w-axis,y=Math.floor(i/w),z=depth[i];
   put(x*c+z*s,ground+(y-ground)*(y<ground?tall:1),z*c-x*s,i,shade);
  }
 }
 return points;
}

function shapeRelief(frame,opaque,green){
 const {width:w,height:h,data}=frame,unit=Math.max(w,h),points=[];
 const light=shapeBlur(Float32Array.from(opaque,(v,i)=>v?(data[i*4]+2*data[i*4+1]+data[i*4+2])/1020:0),w,h,6);
 const leafy=shapeBlur(Float32Array.from(green),w,h,10),soft=shapeBlur(light,w,h,4);
 for(let i=0;i<opaque.length;i++)if(opaque[i])
  points.push([(i%w-w/2)/unit,(h/2-Math.floor(i/w))/unit,(soft[i]-.4)*.2+(leafy[i]-.5)*.07,data[i*4],data[i*4+1],data[i*4+2]]);
 return points;
}

// Returns the points and whether the shape can be viewed from every side.
function shapePoints(frame){
 const {data}=frame,count=frame.width*frame.height,opaque=new Uint8Array(count),green=new Uint8Array(count);
 let clear=0;
 for(let i=0;i<count;i++){
  opaque[i]=data[i*4+3]>=128?1:0;
  if(!opaque[i]){clear++;continue}
  const [r,g,b]=[data[i*4],data[i*4+1],data[i*4+2]];
  green[i]=g>r*1.06&&g>b*1.08&&g>42?1:0;
 }
 const round=count>400&&clear>count*.15;
 return {round,points:(round?shapeCutout:shapeRelief)(frame,opaque,green)};
}

// The standalone build puts OpenCV's gzipped JS in this worker as a data URL.
// On localhost only the segmentation view requests the installed OpenCV module.
async function loadVision(){
 if(self.cvArchive){
  const archive=await fetch(self.cvArchive);
  const source=archive.body.pipeThrough(new DecompressionStream('gzip'));
  const url=URL.createObjectURL(await new Response(source,{headers:{'Content-Type':'text/javascript'}}).blob());
  try{importScripts(url)}finally{URL.revokeObjectURL(url)}
 }else{
  importScripts('opencv.js','segment-core.js','aruco.js');
 }
 return self.cv;
}

let image,vision;
self.onmessage=async({data})=>{
 const {id,sensitivity}=data;
 try{
  if(data.rgba)image={rgba:data.rgba,width:data.width,height:data.height};
  vision??=loadVision();
  const cv=await vision;
  const {rgba,width,height}=image;
  // Marker corners depend only on the photo, not on the green threshold.
  image.marker??=self.detectFloraMarker(cv,rgba,width,height);
  const {mask,outline,area,box,colors,touchesEdge}=self.segmentPlant(cv,rgba,width,height,sensitivity);
  const summary={width,height,sensitivity,area,box,colors,touchesEdge};
  self.postMessage({id,summary,mask,outline,marker:image.marker},[mask.buffer,outline.buffer]);
 }catch{
  self.postMessage({id,error:true});
 }
};

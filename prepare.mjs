// One-time build of the web viewer's mip previews and quarter-scale light field.
// Full resolution input files and their original indices are never overwritten.
import fs from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {loadImage,createCanvas}=require(process.env.PREVIEW_CANVAS||'@napi-rs/canvas')
await import('./media/index.js')
const data=globalThis.__akIndex,preview={}
function read(k) {
 const file=fs.readFileSync('media/'+k+'.js','utf8'),prefix='globalThis.__akData("'+k+'","'
 if(!file.startsWith(prefix)||!file.endsWith('");'))throw Error(k)
 return Buffer.from(file.slice(prefix.length,-3),'base64')
}
function save(id,bytes){
 const str='globalThis.__akData("'+id+'","'+bytes.toString('base64')+'");'
 fs.writeFileSync('media/'+id+'.js',str)
 console.log(id,Math.round(str.length/1000),'kB')
 return [id,str.length]
}
for(const [id,[[W,H],n,packs]] of Object.entries(data.images)){
 if(id==='7')continue
 const w=Math.round(W/4),h=Math.round(H/4),cv=createCanvas(w,h),ctx=cv.getContext('2d'),chunks=[]
 ctx.imageSmoothingQuality='high'
 for(const [key] of packs){
  const a=read(key)
  let p=a.readUInt32LE(0)+4
  for(const size of JSON.parse(a.subarray(4,p))){
   const im=await loadImage(a.subarray(p,p+size))
   ctx.drawImage(im,0,0,w,h)
   chunks.push(cv.toBuffer('image/jpeg',84))
   p+=size
  }
 }
 if(chunks.length!==n)throw Error('Unexpected layer count '+id)
 const head=Buffer.from(JSON.stringify(chunks.map(x=>x.length))),prefix=Buffer.alloc(4)
 prefix.writeUInt32LE(head.length)
 preview[id]=[[w,h],n,[save('preview'+id,Buffer.concat([prefix,head,...chunks]))]]
}
const w=768,h=640,N=w*h*12
const compact=Buffer.alloc(w*h*36*4/16)
for(let block=0;block<3;block++){
 const raw=gunzipSync(read('light'+block))
 if(raw.length!==4*N)throw Error('Light dimensions')
 for(let c=0;c<4;c++){
  for(let y=0;y<h*12;y++)for(let x=1;x<w;x++) {
   const i=N*c+y*w+x
   raw[i]+=raw[i-1]
  }
  for(let y=0;y<h*12;y+=4)for(let x=0;x<w;x+=4) {
   let sum=0
   for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)sum+=raw[N*c+(y+dy)*w+x+dx]
   compact[4*((y/4+block*12*h/4)*w/4+x/4)+c]=Math.round(sum/16)
  }
 }
}
save('lightPreview',gzipSync(compact,{level:7}))
fs.writeFileSync('media/preview.js','globalThis.__akPreview='+JSON.stringify(preview)+';')

import * as T from 'three'
import {gunzipSync} from 'fflate'
import {MeshoptDecoder as decoder} from 'meshoptimizer'

export const config=globalThis.__akIndex
const waiting=new Map()
const utf8=new TextDecoder('utf-8')
export const microtask=()=>new Promise(resolve=>setTimeout(resolve,0))
export function unpack64(b64){
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(b64)
 const s=atob(b64),bytes=new Uint8Array(s.length)
 for(let j=0;j<s.length;j++)bytes[j]=s.charCodeAt(j)
 return bytes
}
globalThis.__akData=(id,text)=>{
 const item=waiting.get(id)
 if(!item)return
 waiting.delete(id)
 item.tag?.remove()
 item.resolve(text)
}
export function raw(id){
 if(waiting.has(id))return waiting.get(id).promise
 const item={attempt:0}
 item.promise=new Promise((resolve,reject)=>Object.assign(item,{resolve,reject}))
 waiting.set(id,item)
 function request(){
  const tag=item.tag=document.createElement('script')
  // Each media script calls __akData before its load event. A load event
  // without that callback also indicates an interrupted or invalid response.
  tag.onload=tag.onerror=()=>{
   if(waiting.get(id)!==item||item.tag!==tag)return
   tag.remove();item.tag=null
   if(globalThis.location?.protocol?.startsWith('http')&&item.attempt<2){
    ++item.attempt
    setTimeout(request,item.attempt*600)
   }else{
    waiting.delete(id)
    item.reject(new Error('读取失败  media/'+id+'.js'))
   }
  }
  tag.async=true
  tag.src='media/'+id+'.js'+(item.attempt?'?retry='+item.attempt:'')
  document.head.appendChild(tag)
 }
 request()
 return item.promise
}
async function inflate(a){
 if(globalThis.DecompressionStream){
  try{
   const flow=new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))
   return new Uint8Array(await new Response(flow).arrayBuffer())
  }catch(e){/* Browsers with partial DecompressionStream support use the local decoder. */}
 }
 return gunzipSync(a)
}
export async function file(id,gzip=true){
 const a=unpack64(await raw(id))
 return gzip?inflate(a):a
}
export async function value(id){
 return JSON.parse(utf8.decode(await file(id)))
}
function split(a){
 const n=new DataView(a.buffer,a.byteOffset,4).getUint32(0,true)
 if(!n||n>a.length-4)throw Error('数据包不完整')
 return [JSON.parse(utf8.decode(a.subarray(4,4+n))),4+n]
}
export async function geometry(id){
 const blob=await file(id)
 await decoder.ready
 const [head,offset]=split(blob)
 let cursor=offset
 const result=[]
 for(const [glass,proto,kind,lod,nv,stride,vbytes,ranges,origin,step,b,limits] of head){
  const v=new Uint8Array(nv*stride)
  decoder.decodeVertexBuffer(v,nv,stride,blob.subarray(cursor,cursor+vbytes))
  cursor+=vbytes
  const indices=[]
  for(const [n,size] of ranges){
   const width=nv>65535?4:2
   const a=new Uint8Array(n*width)
   decoder.decodeIndexBuffer(a,n,width,blob.subarray(cursor,cursor+size))
   cursor+=size
   indices.push(width===2?new Uint16Array(a.buffer):new Uint32Array(a.buffer))
  }
  result.push({glass,proto,kind,lod,stride,vertices:new Uint16Array(v.buffer),indices,origin,step,b,limits})
 }
 if(cursor!==blob.byteLength)throw Error('网格解码长度错误 '+id)
 return result
}
export async function images(group,scale,progress,preview=false){
 const [[W,H],depth,files]=preview?globalThis.__akPreview[group]:config.images[group]
 const w=Math.max(1,Math.round(W*scale)),h=Math.max(1,Math.round(H*scale))
 const dest=new Uint8Array(w*h*4*depth)
 const cvs=document.createElement('canvas');cvs.width=w;cvs.height=h
 const ctx=cvs.getContext('2d',{willReadFrequently:true,alpha:false})
 ctx.setTransform(1,0,0,-1,0,h)
 ctx.imageSmoothingQuality='high'
 let index=0
 for(const [name,bytes]of files){
  const a=await file(name,false)
  const [sizes,offset]=split(a)
  let p=offset
  for(const n of sizes){
   const blob=new Blob([a.subarray(p,p+n)],{type:'image/jpeg'})
   let im
   if(globalThis.createImageBitmap){
    try{im=await createImageBitmap(blob,{colorSpaceConversion:'none'})}catch{}
   }
   if(!im){
    im=new Image()
    im.src=URL.createObjectURL(blob)
    await im.decode()
    URL.revokeObjectURL(im.src)
   }
   ctx.drawImage(im,0,0,w,h);im.close?.()
   dest.set(ctx.getImageData(0,0,w,h).data,index*w*h*4)
   p+=n;index++
   progress?.(index/depth)
  }
  await microtask()
 }
 if(index!==depth) throw Error('纹理层缺失 '+group)
 cvs.width=1;cvs.height=1
 const tex=new T.DataArrayTexture(dest,w,h,depth)
 tex.wrapS=tex.wrapT=group==6||group==7?T.RepeatWrapping:T.ClampToEdgeWrapping
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipMapLinearFilter
 tex.generateMipmaps=true;tex.needsUpdate=true;tex.flipY=false
 return tex
}
export async function previewLights(){
 const [data,cover]=await Promise.all([file('lightPreview'),file('roof')])
 if(data.length!==192*160*36*4)throw Error('快速光照数据缺失')
 const light=new T.Data3DTexture(data,192,160,36)
 light.format=T.RGBAFormat
 light.minFilter=light.magFilter=T.LinearFilter
 light.needsUpdate=true
 const roof=new T.DataTexture(cover,768,640)
 roof.magFilter=roof.minFilter=T.LinearFilter
 roof.needsUpdate=true
 return {light,roof}
}
export async function lights(keepRoof){
 const width=768,height=640,depth=36
 const data=new Uint8Array(width*height*depth*4)
 const N=width*height*12
 for(let j=0;j<3;j++){
  const src=await file('light'+j)
  if(src.length!==N*4)throw Error('光照探针数据缺失')
  for(let c=0;c<4;c++){
   let i=c*N,ix=j*N*4+c
   for(let z=0;z<12*height;z++){
    let prev=0
    for(let u=0;u<width;u++,ix+=4) data[ix]=prev=(prev+src[i++])&255
   }
  }
  await microtask()
 }
 const light=new T.Data3DTexture(data,width,height,depth)
 light.format=T.RGBAFormat
 light.minFilter=light.magFilter=T.LinearFilter
 light.needsUpdate=true
 if(keepRoof)return {light,roof:keepRoof}
 const roof=new T.DataTexture(await file('roof'),width,height)
 roof.magFilter=roof.minFilter=T.LinearFilter
 roof.needsUpdate=true
 return {light,roof}
}
export async function poseTextures(meta){
 const [w,h]=meta.stride
 const bytes=await file('stride'),n=w*h
 if(bytes.length!==n*8)throw Error('动作缓存损坏')
 const pixels=new Uint8Array(bytes.length)
 for(let j=0;j<8;j++) for(let k=0;k<n;k++)pixels[8*k+j]=bytes[j*n+k]
 const tex=new T.DataTexture(new Int16Array(pixels.buffer),w,h,T.RGBAIntegerFormat,T.ShortType)
 tex.internalFormat='RGBA16I';tex.needsUpdate=true
 return tex
}
export async function materials(){
 const bytes=await file('mat')
 const tex=new T.DataTexture(new Float32Array(bytes.buffer),2048,6,T.RGBAFormat,T.FloatType);tex.needsUpdate=true
 return tex
}
export async function cameraTracks(meta){
 const a=await file('tracks')
 const v=new Float32Array(a.buffer)
 const result={}
 let k=0
 for(const b of meta.bookmarks){
  const length=b.end*6
  result[b.id]={...b,path:v.subarray(k,k+length),duration:(b.end-1)/24}
  k+=length
 }
 if(k!==v.length)throw Error('摄影轨迹长度错误')
 return result
}
export async function parallel(array,concurrency,fn){
 let next=0
 async function work(){for(;;){let i=next++;if(i>=array.length)return;await fn(array[i],i)}}
 return Promise.all(Array.from({length:Math.max(1,Math.min(array.length,concurrency))},work))
}

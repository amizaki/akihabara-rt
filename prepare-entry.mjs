// Repack the unmodified Exit 3 triangles close to the opening camera.
// A separate source id per draw lets the viewer swap whole tiles without overlap.
import fs from 'node:fs'
import {gzipSync} from 'node:zlib'
import {MeshoptEncoder as encoder} from 'meshoptimizer'
import {user,cam,io,root} from './tests/test-support.mjs'
await encoder.ready
user.go('A');user.resize(16/9)
const {x:X,y:Y,z:Z}=cam.position
const radians=user.pose[5],forward=[-Math.sin(radians),Math.cos(radians)]
const heads=[],blocks=[],entries=io.config.geo.map(([id,layer,b])=>({id,layer,b}))
const bytes=t=>new Uint8Array(t.buffer,t.byteOffset,t.byteLength)
const interval=(lo,v,hi)=>Math.max(0,lo-v,v-hi)
function distance(b){
 return Math.hypot(interval(b[0],X,b[3]),interval(b[1],Y,b[4]),interval(b[2],Z,b[5]))
}
let faces=0
for(const {id,layer,b} of entries){
 const reach=[74,48,21][layer]
 if(!reach||distance(b)>reach)continue
 const parts=await io.geometry(id)
 for(const p of parts){
  if(distance(p.b)>reach)continue
  const stride=p.stride,dim=stride/2,src=p.vertices,idx=p.indices[0]
  const count=src.length/dim,remap=new Int32Array(count).fill(-1)
  const v=new Uint16Array(src.length),ind=new Uint32Array(idx.length)
  const keep=new Uint32Array(idx.length/3+1),s=p.step,o=p.origin
  let n=0,m=0
  // A triangle touching the near sphere or the forward cone survives.
  for(let j=0;j<idx.length;j+=3){
   const a=idx[j]*dim,b=idx[j+1]*dim,c=idx[j+2]*dim
   const x0=src[a]*s[0]+o[0]-X,x1=src[b]*s[0]+o[0]-X,x2=src[c]*s[0]+o[0]-X
   const y0=src[a+1]*s[1]+o[1]-Y,y1=src[b+1]*s[1]+o[1]-Y,y2=src[c+1]*s[1]+o[1]-Y
   const z0=src[a+2]*s[2]+o[2]-Z,z1=src[b+2]*s[2]+o[2]-Z,z2=src[c+2]*s[2]+o[2]-Z
   const dx=interval(Math.min(x0,x1,x2),0,Math.max(x0,x1,x2))
   const dy=interval(Math.min(y0,y1,y2),0,Math.max(y0,y1,y2))
   const dz=interval(Math.min(z0,z1,z2),0,Math.max(z0,z1,z2))
   const d=Math.sqrt(dx*dx+dy*dy+dz*dz)
   const dot=Math.max(x0*forward[0]+y0*forward[1],x1*forward[0]+y1*forward[1],x2*forward[0]+y2*forward[1])
   const level=d>46?8:d>25?10:d>12?12:15
   if(d<reach&&j<p.limits[level]&&(d<13||dot>.38*d-8)){
    for(let k=j;k<j+3;k++){
     const t=idx[k]
     if(remap[t]===-1){remap[t]=n;v.set(src.subarray(t*dim,t*dim+dim),n++*dim)}
     ind[m++]=remap[t]
    }
   }
   keep[1+j/3]=m
  }
  if(!n)continue
  const limits=p.limits.map(k=>keep[k/3])
  if(limits[15]!==m)throw Error(id)
  const vertices=encoder.encodeVertexBuffer(bytes(v.subarray(0,n*dim)),n,stride)
  const indices=encoder.encodeIndexBuffer(bytes(ind.subarray(0,m)),m,4)
  heads.push([p.glass,0,p.kind,id,n,stride,vertices.length,[[m,indices.length]],o,s,p.b,limits])
  blocks.push(vertices,indices)
  faces+=m/3
 }
}
const header=Buffer.from(JSON.stringify(heads)),sz=Buffer.alloc(4)
sz.writeUInt32LE(header.length)
const pack=gzipSync(Buffer.concat([sz,header,...blocks]),{level:7})
const output='globalThis.__akData("entry","'+pack.toString('base64')+'");'
fs.writeFileSync(root+'/media/entry.js',output)
console.log('Exit 3',heads.length,'draws',faces,'triangles',output.length,'bytes')

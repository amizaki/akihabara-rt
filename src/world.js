import * as T from 'three'
import {config,geometry,parallel,microtask} from './io.js'
import {pedestrian,roadAt,carAt,trainAt} from './flow.js'
const cutoff=[4.85,2.41,1.32,.79,.485,.287,.194,.129,.084,.054,.036,.023,.015,.01,.006,0]
const box=b=>new T.Box3(new T.Vector3(...b.slice(0,3)),new T.Vector3(...b.slice(3)))
const distances={walker:[5.9,13.5,31,75],rest:[5,15,30,76],motor:[12,35,76,164],train:[27,75,138,328],bush:[3.1,8,17,39],tree:[6.2,16,32,113],prop:[6.7,14,31,67]}
const isHuman=k=>k==='walker'||k==='rest'
function batchParts(source){
 const {stride,vertices,indices}=source
 const width=stride/2
 const v=new T.InterleavedBuffer(vertices,width)
 const attrs={position:new T.InterleavedBufferAttribute(v,4,0,false),info:new T.InterleavedBufferAttribute(v,4,4,false)}
 if(stride===20)attrs.ward=new T.InterleavedBufferAttribute(v,2,8,false)
 const ind=indices.map(x=>new T.BufferAttribute(x,1))
 source.vertices=null;source.indices=null
 return {attrs,ind}
}
function build(part,attributes,index,draw,materials,group){
 const geo=draw?new T.InstancedBufferGeometry():new T.BufferGeometry()
 for(const [name,a]of Object.entries(attributes))geo.setAttribute(name,a)
 if(draw){
  for(const [k,key] of ['tr0','tr1','tr2','motion'].entries())
   geo.setAttribute(key,new T.InterleavedBufferAttribute(draw.buffer,4,4*k,false))
  geo.instanceCount=0
 }
 geo.setIndex(index)
 geo.boundingBox=box(part.b);geo.boundingSphere=new T.Sphere()
 geo.boundingBox.getBoundingSphere(geo.boundingSphere)
 const slot=(part.stride===20?2:draw?1:0)
 const mat=materials[part.glass?'glass':'base'][slot]
 const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;mesh.matrixAutoUpdate=false
 mesh.position.fromArray(part.origin);mesh.scale.fromArray(part.step);mesh.updateMatrix()
 mesh.name=part.proto?'instance-'+part.proto:'street'
 mesh.userData={solid:mat,depth:materials.depth[slot]}
 mesh.visible=false
 ;(part.glass?group.glass:group.solid).add(mesh)
 return mesh
}
function instanceGroup(max){
 const a=new Float32Array(16*max)
 const b=new T.InstancedInterleavedBuffer(a,16)
 b.setUsage(T.DynamicDrawUsage)
 return {data:a,buffer:b,count:0,meshes:[]}
}
const direction=new T.Euler(),rotation=new T.Matrix4()
function writeTransform(draw,x,y,z,rx,ry,rz,sx,sy,sz,phase,gait,seed){
 const i=16*draw.count++,v=draw.data
 const c=Math.cos(rz),s=Math.sin(rz)
 if(Math.abs(rx)+Math.abs(ry)<1e-6){
  v[i]=c*sx;v[i+1]=-s*sy;v[i+2]=0
  v[i+4]=s*sx;v[i+5]=c*sy;v[i+6]=0
  v[i+8]=0;v[i+9]=0;v[i+10]=sz
 }else{
  const m=rotation.makeRotationFromEuler(direction.set(rx,ry,rz,'ZYX')).elements
  for(let r=0;r<3;r++){
   v[i+4*r]=m[r]*sx;v[i+4*r+1]=m[4+r]*sy;v[i+4*r+2]=m[8+r]*sz
  }
 }
 v[i+3]=x; v[i+7]=y;v[i+11]=z
 v[i+12]=phase;v[i+13]=gait?.[0]||0;v[i+14]=gait?.[1]||0;v[i+15]=seed
}
function distanceToBounds(p,b){
 const x=Math.max(b[0]-p.x,0,p.x-b[3])
 const y=Math.max(b[1]-p.y,0,p.y-b[4])
 const z=Math.max(b[2]-p.z,0,p.z-b[5])
 return Math.sqrt(x*x+y*y+z*z)
}
export class District{
 constructor(meta,materials,options){
  this.meta=meta;this.materials=materials
  this.options=options
  this.solid=new T.Scene();this.glass=new T.Scene()
  this.camFrustum=new T.Frustum()
  this.matrix=new T.Matrix4();this.center=new T.Vector3();this.sphere=new T.Sphere()
  this.entries=config.geo.map(([id,layer,b,bytes,hash,tri])=>({id,layer,b,bytes,hash,tri,loading:null,meshes:null,last:0}))
  this.types=meta.types
  this.prototypes=this.types.map((type,i)=>({id:i,type,range:distances[type],max:0,radius:0,center:new T.Vector3(),groups:[],box:new T.Box3()}))
  for(const a of meta.items)this.prototypes[a[0]].max++
  for(const a of meta.people)this.prototypes[a[0]].max++
  for(const l of meta.lanes)for(const a of l.cars)this.prototypes[a[0]].max++
  this.wtmp=new Float64Array(5);this.vehTmp=new Float64Array(5)
  this.contact=[];this.front=[];this.preview=[];this.prepared=[];this.inUse=0;this.active=[];this.cached=0;this.running=0;this.loaded=0;this.queue=[];this.time=0
 }
 addPart(e,p){
  const {attrs,ind}=batchParts(p)
  if(!p.proto){
   const mesh=build(p,attrs,ind[0],null,this.materials,this)
   e.meshes.push({mesh,limits:p.limits,b:p.b,bb:box(p.b),glass:p.glass})
   return
  }
  const def=this.prototypes[p.proto]
  if(!def.max)return
  def.box.union(box(p.b));def.box.getCenter(def.center)
  def.radius=def.box.getSize(this.center).length()*.5
  if(!def.groups.length)def.groups=[0,1,2,3].map(()=>instanceGroup(def.max))
  const plants=p.kind===3||p.kind===4
  for(let i=0;i<4;i++){
   if(plants&&p.lod!==i)continue
   const g=def.groups[i]
   const mesh=build(p,attrs,ind[Math.min(i,ind.length-1)],g,this.materials,this)
   g.meshes.push(mesh)
  }
 }
 async opening(){
  const parts=await geometry('entry')
  const byID=new Map(this.entries.map(e=>[e.id,e]))
  for(const part of parts){
   const e=byID.get(part.lod)
   if(!e||e.layer===3)throw Error('出口分区索引不匹配')
   e.meshes??=[]
   e.draft=true
   this.addPart(e,part)
  }
 }
 release(e){
  for(const {mesh} of e.meshes){
   mesh.removeFromParent()
   mesh.geometry.dispose()
  }
  e.meshes=null
  if(!e.draft){this.cached-=e.bytes;this.loaded--}
  e.draft=false
 }
 load(e){
  if(e.meshes&&!e.draft)return Promise.resolve()
  if(e.loading)return e.loading
  e.loading=(async()=>{
   try{
    const parts=await geometry(e.id)
    if(e.draft)this.release(e)
    e.meshes=[]
    for(const a of parts)this.addPart(e,a)
    e.last=this.time
    this.cached+=e.bytes;this.loaded++
   }finally{e.loading=null}
  })()
  return e.loading
 }
 range(z){
  const rise=Math.max(0,z-7.)
  return [Math.min(1510,535+rise*6.5),Math.min(177,134+rise*.42),60]
 }
 wanted(p,near,range=this.range(p.z)){
  const cam=this.view
  const fr=cam&&this.camFrustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  return e=>{
   if(e.layer===3)return true
   const d=distanceToBounds(p,e.b)
   return d<near[e.layer]||d<range[e.layer]&&(!fr||fr.intersectsBox(e.bb??=box(e.b)))
  }
 }
 async start(p,progress,quick=false){
  // Prioritise the current street and its immediate surroundings. Keep the
  // larger footprint for aerial cameras and for the optional full launch.
  const near=quick && p.z<14
  const visible=near?this.wanted(p,[26,18,10],[85,52,22]):this.wanted(p,[174,94,48])
  const initial=this.entries.filter(e=>!(e.layer===3&&quick)&&visible(e))
  initial.sort((a,b)=>(b.layer===3)-(a.layer===3)||distanceToBounds(p,a.b)-distanceToBounds(p,b.b))
  let total=initial.reduce((s,e)=>s+e.bytes,0),done=0
  await parallel(initial,3,async e=>{
   await this.load(e);done+=e.bytes
   progress?.(done/total)
  })
 }
 async loadCast(){
  const pending=this.entries.filter(e=>e.layer===3&&!e.meshes)
  // Two lanes, one for the crowd and the other for vehicles and street objects.
  const order=['c343','c346','c344','c347','c345','c351','c352','c348','c353','c354','c349','c350']
  pending.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id))
  await parallel(pending,2,e=>this.load(e))
 }
 async jump(p,progress){
  const filter=this.wanted(p,[158,83,39]);const entries=this.entries.filter(e=>e.layer!==3&&(!e.meshes||e.draft)&&filter(e))
  let count=0
  if(!entries.length)return
  await parallel(entries,3,async e=>{await this.load(e);progress?.(++count/entries.length)})
 }
 service(p){
  this.time++
  if(this.time%9||this.fault)return
  const q=[],range=this.range(p.z)
  for(const e of this.entries){
   if(e.layer===3)continue
   const d=distanceToBounds(p,e.b)
   const r=range[e.layer]+12
   if(d<r){
    e.last=this.time
    if(!e.loading&&(!e.meshes||e.draft)){
     e.priority=d/(r*.62)+e.layer*.097-(e.draft?.35:0)
     q.push(e)
    }
   }else if(e.layer>0&&e.meshes&&this.time-e.last>147&&d>r+34&&this.cached>91000000){
    this.release(e)
   }
  }
  q.sort((a,b)=>a.priority-b.priority)
  if(q.length>0&&this.running<2){
   this.running++
   this.load(q[0]).catch(e=>{console.error(e);this.fault=e}).finally(()=>{this.running--})
  }
 }
 stats(){
  return {packs:this.loaded,total:this.entries.length,contact:this.contact.length,lights:this.front.length}
 }
 place(k,x,y,z,rx,ry,rz,sx,sy,sz,phase,serial,travel=null){
  const def=this.prototypes[k]
  if(!def.groups.length)return
  const range=def.range,type=def.type
  const dx=x-this.eye.x,dy=y-this.eye.y,dz=z-this.eye.z
  const r2=dx*dx+dy*dy+dz*dz
  const scalar=this.detail
  if(r2>(range[3]*scalar+def.radius)**2)return
  const dist=Math.sqrt(r2)
  const radius=def.radius*Math.max(sx,sy,sz)
  const center=this.sphere.center.set(x,y,z+def.center.z*sz)
  this.sphere.radius=radius+Math.abs(def.center.y)+Math.abs(def.center.x)+.19
  const hidden=!this.camFrustum.intersectsSphere(this.sphere)
  if(hidden&&dist>this.offscreen)return
  if(isHuman(type)&&dx*dx+dy*dy<.262&&dz<.3&&dz>-2.3)return
  if(type==='motor'&&Math.abs(dz)<2.63&&Math.abs(dx*Math.cos(rz)+dy*Math.sin(rz))<1.01&&Math.abs(dy*Math.cos(rz)-dx*Math.sin(rz))<2.49)return
  const lod=Math.min(3,dist<range[0]*scalar?0:dist<range[1]*scalar?1:dist<range[2]*scalar?2:3)
  const n=this.inUse++,a=this.prepared[n]??=( {data:new Float32Array(16),sphere:new T.Sphere(),count:0} )
  a.definition=def;a.lod=lod;a.distance=dist;a.screen=!hidden;a.sphere.copy(this.sphere)
  a.count=0
  writeTransform(a,x,y,z,rx,ry,rz,sx,sy,sz,phase,this.meta.stride[2][k],serial)
  if(travel!==null&&type==='motor'&&dist<60){
   const shape=this.meta.rims[k]
   if(shape){
    a.data[12]=(travel/shape[0])%(Math.PI*2)
    a.data[13]=shape[0];a.data[14]=shape[2]-shape[1];a.data[15]=shape[3]
   }
  }
  if(!hidden&&dist<34&&(isHuman(type)||type==='motor')){
   this.contact.push([x,y,z,rz,type==='motor'?1:0,dist])
  }
  if(type==='motor'&&dist<33)this.front.push([x,y,z,rz,dist,def.box.min.y,def.box.max.y])
 }
 moving(cam,clock,links,weather,routeTime){
  this.eye=cam.position;this.camFrustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  this.contact.length=0;this.front.length=0
  const eye=this.eye
  const opt=this.options
  this.detail=opt.detail;this.offscreen=opt.shadows?24:opt.reflect?13:4
  this.inUse=0
  let num=0
  for(const a of this.meta.items){
   let [k,x,y,z,rx,ry,rz,sx,sy,sz,rail]=a
   num++
   if(rail){x+=trainAt(clock,rail);if(x<-454||x>434)continue}
   if(weather<.08&&this.meta.codes[k].endsWith('rain'))continue
   this.place(k,x,y,z,rx,ry,rz,sx,sy,sz,-1,num%83)
  }
  for(const w of this.meta.people){
   ++num
   const k=w[0],s=w[1],start=w[7][0]
   if(weather<.08&&this.meta.codes[k].endsWith('rain'))continue
   if(Math.abs(eye.x-start[0])>130||Math.abs(eye.y-start[1])>130)continue
   const p=pedestrian(w,clock,this.wtmp)
   this.place(k,p[0],p[1],p[2],0,0,p[3],s,s,s,p[4],num%83)
  }
  for(const lane of this.meta.lanes){
   const spans=links?.[lane.k]
   const d=roadAt(lane,spans?routeTime:clock,spans)
   for(const car of lane.cars){
    const p=carAt(lane,car,d,this.vehTmp)
    this.place(car[0],p[0],p[1],p[2],p[3],0,p[4],1,1,1,-1,++num%83,-lane.di*(d+car[1]))
   }
  }
 }
 chooseInstances(frustum,view){
  const onScreen=view==='main',cast=view==='shadow',probe=view==='probe'
  for(const g of this.active){
   g.count=0
   for(const mesh of g.meshes)mesh.visible=false
  }
  this.active.length=0
  for(let i=0;i<this.inUse;i++){
   const a=this.prepared[i],def=a.definition
   if(onScreen?!a.screen:!frustum.intersectsSphere(a.sphere))continue
   let lod=a.lod
   if(!onScreen){
    if(probe&&a.distance>26.)continue
    if(cast&&a.distance>92.||!cast&&a.distance>111.)continue
    const offset=(def.type==='tree'||def.type==='bush')?1:0
    if(probe)lod=3
    else if(cast)lod=Math.min(3,Math.max(1,lod+1+offset))
    else lod=Math.min(3,lod+Number(a.distance>3.6)+offset)
   }
   const g=def.groups[lod]
   if(!g.count)this.active.push(g)
   g.data.set(a.data,16*g.count++)
  }
  for(const g of this.active){
   g.buffer.clearUpdateRanges();g.buffer.addUpdateRange(0,g.count*16);g.buffer.needsUpdate=true
   for(const mesh of g.meshes){
    mesh.visible=true;mesh.geometry.instanceCount=g.count
    mesh.material=cast?mesh.userData.depth:mesh.userData.solid
   }
  }
 }
 select(camera,view='main'){
  const fr=this.camFrustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  const p=this.eye,shadow=view==='shadow',reflect=view==='reflect',probe=view==='probe'
  const ranges=this.range(p.z)
  const factor=(probe?4.27:shadow?2.47:reflect?1.97:1.)/this.options.detail
  for(const e of this.entries){
   if(!e.meshes||e.layer===3)continue
   const r=distanceToBounds(p,e.b)
   const valid=r<(probe?(e.layer===0?102:e.layer===1?18:0):shadow?125:reflect?156:ranges[e.layer])
   for(const row of e.meshes){
    const obj=row.mesh
    obj.visible=false
    if(!valid||((shadow||probe)&&row.glass)||!fr.intersectsBox(row.bb))continue
    if(reflect&&row.b[5]<this.mirrorZ-.04)continue
    const d=distanceToBounds(p,row.b)
    if(d>ranges[e.layer])continue
    const threshold=Math.max(probe?.111:shadow?.206:reflect?.072:.006,d*(probe?.0092:shadow?.0051:reflect?.00452:.00222))*factor
    let j=0
    while(j<15&&cutoff[j+1]>=threshold)j++
    if(threshold<.0062)j=15
    if(!row.limits[j])continue
    obj.geometry.setDrawRange(0,row.limits[j]);obj.visible=true
    obj.material=shadow?obj.userData.depth:obj.userData.solid
   }
  }
  this.chooseInstances(fr,view)
 }
 update(camera,traveller,wet){
  this.service(camera.position)
  const cut=traveller.free&&!traveller.keepSignal?null:traveller.itinerary.road
  this.moving(camera,traveller.flow,cut,wet,traveller.roadTime)
 }
}

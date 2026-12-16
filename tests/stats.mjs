import {io,meta,tracks,cam,user,bytes,T,storeResult} from './test-support.mjs'
import assert from 'node:assert/strict'
const {District}=await import('../src/world.js')
const mat={base:[1,2,3],glass:[4,5,6],depth:[7,8,9]}
const conf={detail:1.107,shadows:true,reflect:true}
const world=new District(meta,mat,conf)
const begin=performance.now()
const results=[]
let vertices=0,triangles=0,actors=0,materialMax=0,invalid=0
const old=world.addPart.bind(world)
world.addPart=(e,p)=>{
 const n=p.vertices.length*2/p.stride
 for(let i=3;i<p.vertices.length;i+=p.stride/2)materialMax=Math.max(materialMax,p.vertices[i])
 for(let idx of p.indices){
  for(let i=0;i<idx.length;i++)invalid+=idx[i]>=n
  assert.equal(idx.length%3,0)
 }
 if(!p.proto)assert.ok(p.limits[15]===p.indices[0].length)
 vertices+=n;triangles+=p.indices[0].length/3
 if(p.proto)actors+=p.indices[0].length/3
 old(e,p)
}
for(const e of world.entries)await world.load(e)
assert.ok(invalid===0&&materialMax<2048)
console.log('loaded',Math.round(performance.now()-begin),'ms, bytes',bytes(),world.entries.length,vertices,'vertices',triangles,actors,'triangles, materials',materialMax+1,'invalid',invalid)
const layer=new Map()
for(let e of world.entries)for(let r of e.meshes)layer.set(r.mesh,e.layer)
const sun=new T.OrthographicCamera(-56,56,56,-56,.1,294)
sun.up.set(0,0,1)
const mirror=new T.PerspectiveCamera()
function pass(cam,k){
 world.select(cam,k)
 const bins={};let batches=0,count=0
 for(let scene of k==='shadow'?[world.solid]:[world.solid,world.glass]){
  for(let m of scene.children)if(m.visible){
   const g=m.geometry
   const n=(g.instanceCount??1)*Math.min(g.drawRange.count,g.index.count)/3
   const tag=layer.has(m)?layer.get(m):meta.types[Number(m.name.split('-')[1])]
   const d=bins[tag]??=[0,0]
   d[0]++;d[1]+=n
   count+=n;batches++
  }
 }
 return {batches,count,bins}
}
const base=new T.Vector3(),dir=new T.Vector3(),sunDir=new T.Vector3(-.58,-.51,.63).normalize()
function profile(k,t){
 if(typeof k==='string'){user.go(k);user.seek(t)}
 else user.visit(meta.stills.find(q=>q[0]===k))
 world.update(cam,user,1.)
 cam.getWorldDirection(dir)
 base.copy(cam.position).addScaledVector(dir,13.25)
 sun.position.copy(base).addScaledVector(sunDir,182);sun.lookAt(base);sun.updateMatrixWorld()
 const shadow=pass(sun,'shadow')
 mirror.projectionMatrix.copy(cam.projectionMatrix)
 mirror.matrixWorld.makeScale(1,1,-1).multiply(cam.matrixWorld);mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert()
 world.mirrorZ=.061
 const reflection=cam.position.z<28.5?pass(mirror,'reflect'):{batches:0,count:0}
 const main=pass(cam,'main')
 const total=main.count+shadow.count+reflection.count
 const count=main.batches+shadow.batches+reflection.batches
 results.push({k,t,main,shadow,reflection,total,count})
 const group=Object.entries(main.bins).map(([k,v])=>k+':'+v[0]+'/'+Math.round(v[1]/1000))
 console.log(k,t,count,Math.round(total/1000),'k',Math.round(shadow.count/1000),Math.round(reflection.count/1000),group.join(' '))
}
for(let [id,t]of [['A',0],['A',43],['A',179.6],['A',239],['P',0],['Q',130],['U',31],['N',79],[24,0],[5,0]])profile(id,t)
for(const d of world.prototypes)for(const g of d.groups)assert.ok(g.count<=d.max)
storeResult('bench-'+(process.argv[2]||'initial'),results)
console.log('overall',Math.round(results.reduce((a,b)=>a+b.total,0)/1e3),'k',results.reduce((a,b)=>a+b.count,0),'batches')

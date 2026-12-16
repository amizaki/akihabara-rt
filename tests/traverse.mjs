// Spatial and controller regression against the packaged tracks; no drawing surface required.
import {meta,user as m,cam,tracks,floor,flow,storeResult} from './test-support.mjs'
import assert from 'node:assert/strict'
const report={},pi=Math.PI
const fields=x=>Array.from(x)
assert.equal(Object.keys(tracks).length,34)
assert.equal(meta.stills.length,878)
assert.equal(new Set(meta.stills.map(s=>s[0])).size,878)
const sum={frames:0,steps:0,km:0,marks:0,ok:0,stopped:0,handovers:0,maxSpeed:0,ground:0,sample:0}
const seconds=[],speed=new Float64Array(8)
let positionError=0,stuck=[],singular=[],jump=0
for(const k of Object.keys(tracks)){
 const r=tracks[k]
 assert.equal(r.path.length,r.end*6)
 assert.ok(r.mm>6&&r.shift<.6&&r.index.length>0)
 m.go(k)
 m.resize(1.91)
 assert.ok(!m.free&&!m.pause&&!m.done)
 const info=report[k]={bookmarks:r.index.length,seconds:r.duration,peak:0,coarse:0,clear:0,distance:r.length,snap:0}
 for(const [f,label]of r.index){
  assert.ok(label&&f<=r.end&&f>=1,k+' '+f)
  m.seek((f-1)/24);assert.ok(fields(m.pose).every(Number.isFinite))
 }
 sum.marks+=r.index.length;sum.km+=r.length/1000;seconds.push(r.duration)
 const p=r.path
 for(let i=0;i<r.end;i++){
  const a=i*6,xyz=flow.cameraPose(r,i/24,speed)
  assert.ok(Number.isFinite(xyz.reduce((x,y)=>x+y,0)))
  for(let j=0;j<6;j++)positionError=Math.max(positionError,Math.abs(xyz[j]-p[a+j]))
  if(i>0){
   const v=24*Math.hypot(p[a]-p[a-6],p[a+1]-p[a-5],p[a+2]-p[a-4])
   info.peak=Math.max(v,info.peak);sum.maxSpeed=Math.max(v,sum.maxSpeed)
  }
  if(Number.isFinite(floor.sample(p[a],p[a+1],p[a+2]-1.637)))info.coarse++
  if(Number.isFinite(floor.step(p[a],p[a+1],p[a+2]-1.637)))info.clear++
  sum.frames++
 }
 sum.sample+=info.coarse;sum.ground+=info.clear
 m.go(k)
 for(let j=0;j<10;j++){
  m.step(1/24);sum.steps++
  assert.ok(m.t>0&&m.flow>0)
 }
 m.toggle()
 const u=m.t,z=m.flow;m.step(.2);assert.ok(m.pause&&m.t===u&&m.flow>z)
 m.toggle();m.step(1/24);assert.ok(m.t>u)
 m.rate=2;m.step(.07);assert.ok(Math.abs(m.t-u-.14-1/24)<.00001)
 m.rate=1
 for(const t of [.015,.245,.5,.84,.99]){
  m.seek(r.duration*t)
  const before=Array.from(m.pose)
  assert.equal(cam.position.x,before[0])
  m.manual();m.step(0)
  const d=Math.hypot(...fields(m.pose).slice(0,3).map((x,i)=>x-before[i]))
  if(d>.000001)singular.push([k,d])
  m.follow()
  const dx=Math.hypot(...fields(m.pose).slice(0,3).map((x,i)=>x-before[i]))
  jump=Math.max(dx,jump);info.snap=Math.max(dx,info.snap);sum.handovers++
  assert.equal(m.routeID,k)
  assert.ok(!m.free)
 }
 m.go(k);m.seek(r.duration-.008);m.step(.11)
 assert.ok(m.pause&&m.done&&m.progress===1)
 m.toggle();m.step(.015)
 if(m.t>.014&&!m.pause)sum.ok++
}
assert.equal(sum.frames,101254);assert.equal(sum.ok,34)
assert.ok(positionError<.0001&&jump<.12)
for(const item of meta.stills){
 m.visit(item);assert.ok(m.free)
 assert.ok(item[2].trim().length>0)
 const p0=Array.from(m.pose)
 m.step(.018)
 const d=Math.hypot(m.pose[0]-p0[0],m.pose[1]-p0[1],m.pose[2]-p0[2])
 if(d>.00001)singular.push([item[0],d])
 assert.ok(cam.projectionMatrix.elements.every(Number.isFinite))
}
assert.equal(singular.length,0)
m.go('A')
const first=fields(m.pose),firstFloor=floor.sample(...first.slice(0,2),first[2]-1.637)
const canWalk=m.walkToggle()
m.keys.add('KeyW');for(let i=0;i<80;i++)m.step(.025);m.keys.delete('KeyW')
const walkDist=Math.hypot(m.pose[0]-first[0],m.pose[1]-first[1])
console.log('entrance',firstFloor,canWalk,walkDist.toFixed(3),fields(m.pose.slice(0,3)))
m.keys.add('KeyE');m.step(.1);m.keys.delete('KeyE')
assert.ok(m.free&&!m.grounded)
m.go('A')
for(let aspect of [.535,1,1.75,2.38]){
 m.resize(aspect)
 for(const key of ['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE']){
  m.go('A');m.manual()
  const p0=cam.position.clone()
  m.keys.add(key)
  for(let j=0;j<30;j++)m.step(1/30)
  assert.ok(cam.position.distanceTo(p0)>1.9,'movement '+key)
  m.keys.delete(key)
 }
}
const positions=new Float64Array(5),next=new Float64Array(5)
let bad=0,partial=0,lowest=1,motion=0,samples=0
for(const lane of meta.lanes){
 for(const car of lane.cars){
  assert.ok(meta.rims[car[0]])
  motion++
  for(let j=0;j<300;j++){
   const t=j/12
   const d1=flow.laneAt(lane,t,null),d2=flow.laneAt(lane,t+1/24,null)
   flow.carAt(lane,car,d1,positions);flow.carAt(lane,car,d2,next)
   const [x,y,z,a,b]=positions
   const dx=next[0]-x,dy=next[1]-y,dz=next[2]-z
   if(Math.abs(dy)>1)continue
   samples++
   const dot=(Math.sin(b)*Math.cos(a)*dx-Math.cos(b)*Math.cos(a)*dy-Math.sin(a)*dz)/Math.max(.0001,Math.hypot(dx,dy,dz))
   if(dot<.965)bad++
   lowest=Math.min(lowest,dot)
  }
 }
}
assert.equal(bad,0)
assert.equal(motion,370)
assert.equal(meta.people.length,951)
let strideMin=100,stepCount=0
for(const p of meta.people){
 for(let i=0;i<66;i++){
  const sec=i*.3339
  flow.pedestrian(p,sec,positions)
  flow.pedestrian(p,sec+.01,next)
  const [x,y,z,yaw,phase]=positions
  const dx=next[0]-x,dy=next[1]-y
  assert.ok(phase>=0&&phase<=1&&Number.isFinite(positions.reduce((a,b)=>a+b,0)))
  if(Math.hypot(dx,dy)<p[2]*.0088)continue
  const facing=(Math.sin(yaw)*dx-Math.cos(yaw)*dy)/Math.hypot(dx,dy)
  strideMin=Math.min(strideMin,facing);stepCount++
 }
}
for(let k of [-1,1])assert.ok((flow.trainAt(5,k)-flow.trainAt(-10,k))*k>0)
console.log('navigation',sum,seconds.reduce((a,b)=>a+b),'s, worst handover m',jump,'errors',positionError)
console.log('motion',motion,samples,lowest,'pedestrian min',strideMin,stepCount)
console.log('floor exceptions',Object.entries(report).filter(([k,v])=>v.clear/tracks[k].end<.95).map(([k,v])=>[k,(v.clear/tracks[k].end).toFixed(2)]))
storeResult('traversal',{report,sum,samples,lowest,stepCount,strideMin,jump,positionError,entrance:{firstFloor,canWalk,walkDist}})

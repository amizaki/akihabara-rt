import {user as m,meta,tracks,flow,storeResult,floor} from './test-support.mjs'
import assert from 'node:assert/strict'
const summary={links:0,frames:0,distance:0,axis:0,worstSpatial:0,turnRate:0,topSpeed:0,intersection:0,failed:[]}
const spans=[],joined=[]
const tau=Math.PI*2,wrap=(n,d)=>(n+d*1.5)%d-d*.5
for(const r of Object.values(tracks)){
 m.go(r.id)
 const link=m.itinerary.exit
 if(!link)continue
 m.linked=true
 const s=r.duration-.092
 m.seek(s)
 const start=m.roadTime
 const record=()=>[...meta.lanes].map(lane=>{
  const spans=m.itinerary.road[lane.k]
  return flow.roadAt(lane,spans?m.roadTime:m.flow,spans)
 })
 let previous=record(),delta=0
 const segment=r.id+' → '+link.id
 while(delta<link.duration+.26){
  const p=m.pose.slice()
  const dt=1/60
  m.step(dt);delta+=dt;summary.frames++
  const q=m.pose
  const space=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
  const turn=Math.hypot(...[3,4,5].map(i=>wrap(p[i]-q[i],tau)))*180/Math.PI
  summary.worstSpatial=Math.max(space,summary.worstSpatial)
  summary.turnRate=Math.max(turn/dt,summary.turnRate)
  assert.ok(space<.040&&turn/dt<30,segment+' '+space+' '+turn/dt)
  assert.ok(Math.abs(m.flow-(s+delta))<1e-5&&Math.abs(m.roadTime-(start+delta))<1e-5)
  const next=record()
  meta.lanes.forEach((l,i)=>{
   const v=wrap(next[i]-previous[i],l.b-l.a)/dt
   summary.topSpeed=Math.max(Math.abs(v),summary.topSpeed)
   assert.ok(Math.abs(v)<20&&v*l.di<1e-5,segment+' '+i+' '+v)
  })
  previous=next
  if(!Number.isFinite(floor.step(q[0],q[1],q[2]-1.637)))summary.failed.push([segment,delta])
 }
 assert.equal(m.routeID,link.id)
 assert.ok(!m.pivot&&!m.pause)
 summary.links++
 joined.push([segment,link.duration])
}
for(const [key,cut] of Object.entries(meta.signals)){
 m.go(key)
 const when=m.itinerary
 for(const lane of meta.lanes)if(lane.k===cut[0]){
  for(let t=cut[2]-2.95;t<cut[3]+2.95;t+=.15){
   const a=flow.roadAt(lane,t+when.start,when.road[cut[0]])
   const b=flow.laneAt(lane,t,cut)
   assert.ok(Math.abs(wrap(a-b,lane.b-lane.a))<.0001)
   summary.intersection++
  }
 }
}
for(const r of Object.values(tracks)){
 m.go(r.id)
 m.seek(m.duration-.01)
 m.linked=false;m.step(.03)
 assert.ok(m.done&&m.pause)
 m.go(r.id)
 let h=m.pose[2]-1.637
 for(let i=0;i<r.end;i++){
  let offset=i*6
  const x=r.path[offset],y=r.path[offset+1]
  const support=floor.step(x,y,h)
  if(Number.isFinite(support))h=support
  else{summary.axis++;h=r.path[offset+2]-1.637}
  if(i>0)summary.distance+=Math.hypot(x-r.path[offset-6],y-r.path[offset-5])
 }
}
console.log(JSON.stringify(summary).slice(0,600))
storeResult('continuous',{summary,joined})

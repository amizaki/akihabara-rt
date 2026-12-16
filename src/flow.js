import * as T from 'three'
const pi=Math.PI, tau=2*pi
export const sat=(x)=>Math.max(0,Math.min(1,x))
export function cubic(t){let u=sat(t);return u*u*(3-2*u)}
function ramp(t){return t<=0?0:t<3?t*t/6:t-1.5}
const wrap=(x,n)=>x-Math.floor(x/n)*n
function at(line,f,state){
 const t=sat(f)*(line.length-1),j=Math.min(Math.floor(t),line.length-2)
 const a=line[j],b=line[j+1],s=t-j
 for(let i=0;i<a.length;i++)state[i]=a[i]+s*(b[i]-a[i])
 return state
}
export function pedestrian(w,sec,out){
 const [code,scale,v,offset,d,stride,phase,pts]=w
 const time=d/v,ease=.51,turn=1.17,across=time+ease,lap=across+turn
 const t=wrap(sec+offset,2*lap),rev=t>=lap,u=rev?t-lap:t
 let f
 if(u<ease)f=u*u/(2*ease)
 else if(u<time)f=u-ease*.5
 else if(u<across)f=time-(across-u)**2/(2*ease)
 else f=time
 const roll=cubic((u-across+.13)/(turn+.26))
 f*=v
 at(pts,(rev?d-f:f)/d,out)
 out[3]+=(rev?1-roll:roll)*pi
 out[4]=wrap(phase+f/stride+(Math.ceil(d/stride+.61)-d/stride)*roll,1)
 return out
}
export function laneAt(lane,seconds,cut){
 const v=-lane.v*lane.di
 if(!cut||cut[0]!==lane.k)return lane.offset+v*seconds
 return cut[1]-lane.a+v*(ramp(seconds-cut[3])-ramp(cut[2]-seconds))
}
export function carAt(lane,car,start,out){
 const d=lane.b-lane.a
 return at(lane.points,wrap(car[1]+start,d)/d,out)
}
function railDistance(t){return .438*Math.min(Math.max(t,0),17)**2+Math.max(0,t-17)*14.892}
export function trainAt(sec,dir){
 const t=wrap(sec-(dir<0?.64:22.27)+40,103)-40
 const center=(dir<0?-202.992:36.888)+19.99*4.5
 return -5.6+dir*(railDistance(t-18.07)-railDistance(-t))-center
}
export function cameraPose(route,t,out){
 const f=Math.max(0,Math.min(t*24,route.end-1))
 const j=Math.min(Math.floor(f),route.end-2),a=j*6,k=f-j,v=route.path
 for(let i=0;i<6;i++){
  const d=v[a+i+6]-v[a+i]
  out[i]=v[a+i]+k*(i>=3&&Math.abs(d)>pi?d-Math.sign(d)*tau:d)
 }
 out[6]=route.mm;out[7]=route.shift
 return out
}
export function applyPose(camera,pose,aspect){
 const [x,y,z,rx,ry,rz,mm,shift]=pose
 camera.up.set(0,0,1)
 camera.position.set(x,y,z)
 camera.rotation.set(rx,ry,rz,'ZYX')
 camera.aspect=aspect
 camera.near=Math.max(.055,Math.min(1.88,(z-22.)*.0093))
 // Preserve the original horizontal gate. Taller viewports keep a legible vertical gate.
 const frame=Math.min(1.98,Math.max(1.15,aspect))
 camera.fov=2*Math.atan(18/(mm*frame))*180/pi
 camera.updateProjectionMatrix()
 camera.projectionMatrix.elements[9]=2*shift*frame
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
 camera.updateMatrixWorld()
}
// Consecutive routes start at the same landing, apron or corner. A pivot lasts
// long enough to stay below 27 degrees per second, including the ease in/out.
const journeys=[['A','Q','S'],['D','M'],['I','N','O'],['T','U'],['V','W','X','Y'],['AA','AB','AC','AD','AE']]
export function connections(tracks,signals){
 const time={}
 for(const chain of journeys.concat(Object.keys(tracks).filter(k=>!journeys.flat().includes(k)).map(k=>[k]))){
  const road=Object.create(null)
  let offset=0,prev=null
  for(const id of chain){
   if(!tracks[id])continue
   const r=tracks[id]
   if(prev){
    const a=cameraPose(prev,prev.duration,new Float64Array(8)),b=cameraPose(r,0,new Float64Array(8))
    if(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])>.10)throw Error('路线接点过远 '+prev.id+' → '+id)
    for(let j=3;j<6;j++)b[j]=a[j]+wrap(b[j]-a[j]+pi,tau)-pi
    const duration=Math.max(.82,Math.hypot(b[3]-a[3],b[5]-a[5])*1.52/.47)
    time[prev.id].exit={id,a,b,duration}
    offset+=duration
   }
   const signal=signals[id]
   if(signal){
    const [k,y,start,end]=signal
    ;(road[k]??=[]).push([k,y,start+offset,end+offset])
   }
   time[id]={start:offset,road}
   offset+=r.duration;prev=r
  }
 }
 return time
}
// Match the same lane's two signal stops without popping to a different car
// phase at a route boundary. Distribute the shortest cyclic correction over
// the entire free-flow stretch. Endpoints retain their measured speed.
export function roadAt(lane,t,spans){
 if(!spans?.length)return laneAt(lane,t,null)
 let cut=spans[0]
 for(let i=1;i<spans.length;i++){
  const next=spans[i],depart=cut[3]+3,approach=next[2]-3
  if(t<=depart)break
  if(t<approach){
   const a=laneAt(lane,t,cut),b=laneAt(lane,t,next),d=lane.b-lane.a
   return a+(wrap(b-a+.5*d,d)-.5*d)*cubic((t-depart)/(approach-depart))
  }
  cut=next
 }
 return laneAt(lane,t,cut)
}
export class Floor{
 constructor(meta,tile){
  const data=this.height=new Int16Array(tile.buffer,tile.byteOffset,tile.byteLength/2)
  this.blocks=new Map();this.decoded=new Map()
  let off=0
  while(off<data.length){
   const x=data[off],y=data[off+1],runs=data[off+2],k=x+y*2048
   if(!this.blocks.has(k))this.blocks.set(k,[])
   this.blocks.get(k).push(off)
   if(runs<0||runs>511)throw Error('步道高程数据无效')
   off+=3+(runs?2*runs:1024)
  }
  if(off!==data.length)throw Error('步道数据不完整')
 }
 layers(k){
  const warmed=this.decoded.get(k)
  if(warmed)return warmed
  const block=this.blocks.get(k)
  if(!block)return null
  const a=this.height,levels=[]
  for(let base of block){
   const count=a[base+2]
   if(count===0){levels.push(a.subarray(base+3,base+1027));continue}
   const h=new Int16Array(1024)
   let j=0,x=base+3
   for(let i=0;i<count;i++){
    let next=j+a[x];h.fill(a[x+1],j,next);j=next;x+=2
   }
   if(j!==1024)throw Error('步道区块不完整')
   levels.push(h)
  }
  if(this.decoded.size>384)this.decoded.delete(this.decoded.keys().next().value)
  this.decoded.set(k,levels);return levels
 }
 sample(x,y,z,limit=.29){
  const ix=Math.floor(x*8),iy=Math.floor(y*8)
  const levels=this.layers((ix>>5)+(iy>>5)*2048)
  let best=NaN,distance=limit
  if(levels)for(const tile of levels){
   let floor=tile[(iy&31)*32+(ix&31)]*.001,d=Math.abs(floor-z)
   if(floor>-20&&d<distance){best=floor;distance=d}
  }
  return best
 }
 step(x,y,z){
  let h=this.sample(x,y,z)
  if(!Number.isFinite(h))return NaN
  for(let a=0;a<4;a++){
   const xx=x+(a===0?.185:a===1?-.185:0),yy=y+(a===2?.185:a===3?-.185:0)
   if(!Number.isFinite(this.sample(xx,yy,h,.351)))return NaN
  }
  return h
 }
}
export class Traveller{
 constructor(meta,routes,camera,floor){
  this.meta=meta;this.routes=routes;this.cam=camera;this.floor=floor
  this.aspect=16/9;this.pose=new Float64Array(8)
  this.mode='tour';this.route=routes.A;this.t=0;this.age=0
  this.flow=0;this.rate=1;this.lens=23.2;this.signalOffset=0;this.keepSignal=false
  this.pause=false;this.grounded=false;this.keys=new Set()
  this.velocity=new T.Vector3();this.touch=[0,0,0]
  this.plan=connections(routes,meta.signals);this.linked=false;this.pivot=null
  this.routeID='A';this.go('A',0,true)
 }
 get duration(){return this.route.duration}
 get progress(){return this.t/this.duration}
 get free(){return this.mode==='free'}
 get done(){return !this.free&&!this.pivot&&this.t>=this.duration-.0001}
 get itinerary(){return this.plan[this.routeID]}
 get roadTime(){return this.free?this.flow+this.signalOffset:this.itinerary.start+this.t-(this.pivot?this.pivot.left:0)}
 get nextRoute(){return this.itinerary.exit?.id}
 stepTour(delta){
  if(this.pivot){
   const p=this.pivot
   const span=Math.min(p.left,delta)
   p.left-=span;delta-=span;this.flow+=span
   const v=cubic(1-p.left/p.duration)
   for(let i=0;i<8;i++)this.pose[i]=p.a[i]+v*(p.b[i]-p.a[i])
   applyPose(this.cam,this.pose,this.aspect)
   if(p.left>0)return
   this.pivot=null
  }
  const t=this.t,clock=this.flow
  this.seek(t+delta)
  this.flow=clock+(this.t-t)
  const exit=this.itinerary.exit
  if(this.done&&this.linked&&exit){
   const clock=this.flow,over=Math.max(0,t+delta-this.duration)
   this.go(exit.id);this.flow=clock
   this.pivot={...exit,left:exit.duration}
   this.stepTour(over)
  }
 }
 resize(aspect){this.aspect=aspect;applyPose(this.cam,this.pose,this.aspect)}
 go(id,frame=0,play=true){
  this.mode='tour';this.route=this.routes[id];this.routeID=id
  this.pause=!play;this.seek(frame/24);this.keepSignal=false
  this.velocity.set(0,0,0);this.keys.clear()
 }
 seek(seconds){
  this.pivot=null
  this.t=Math.min(this.duration,Math.max(0,seconds));this.flow=this.t
  if(this.done)this.pause=true
  cameraPose(this.route,this.t,this.pose)
  applyPose(this.cam,this.pose,this.aspect)
 }
 visit(spot){
  this.pose.set(spot[1])
  this.manual(true);this.grounded=false;this.keepSignal=false
  applyPose(this.cam,this.pose,this.aspect)
 }
 manual(force=false){
  if(this.free&&!force)return
  this.keepSignal=!this.free&&!force;this.signalOffset=this.roadTime-this.flow;this.pivot=null
  this.mode='free';this.pause=false;this.keys.clear()
  this.yaw=-this.pose[5];this.pitch=this.pose[3]-pi/2
  this.velocity.set(0,0,0);this.lens=this.pose[6]
  this.grounded=false
 }
 follow(){
  const p=this.pose
  let closest=Infinity,t=0,id=this.routeID
  const nearest=route=>{
   const path=route.path
   for(let i=0;i<path.length;i+=6){
    const d=(path[i]-p[0])**2+(path[i+1]-p[1])**2+1.45*(path[i+2]-p[2])**2
    if(d<closest){closest=d;t=i/6;id=route.id}
   }
  }
  nearest(this.route)
  if(closest>49)for(const route of Object.values(this.routes))if(route!==this.route)nearest(route)
  this.go(id,t,true)
 }
 toggle(){
  if(this.free){this.follow();return}
  if(this.done)this.seek(0)
  this.pause=!this.pause
 }
 look(dx,dy){
  if(!this.free)return
  this.yaw+=dx
  this.pitch=Math.max(-1.52,Math.min(1.52,this.pitch+dy))
 }
 walkToggle(){
  if(!this.free)this.manual()
  if(this.grounded){this.grounded=false;return true}
  const p=this.pose,h=this.floor.step(p[0],p[1],p[2]-1.637)
  if(!Number.isFinite(h))return false
  this.grounded=true;this.footHeight=h;p[2]=h+1.637
  return true
 }
 step(dt){
  this.age+=dt
  if(this.free){
   this.flow+=dt
   const has=(k)=>Number(this.keys.has(k))
   const p=this.pose
   this.look((has('ArrowRight')-has('ArrowLeft'))*dt*1.42,(has('ArrowUp')-has('ArrowDown'))*dt*1.21)
   const dx=has('KeyD')-has('KeyA')+this.touch[0],dy=has('KeyW')-has('KeyS')+this.touch[1],dz=has('KeyE')-has('KeyQ')+this.touch[2]
   const gain=(has('ShiftLeft')||has('ShiftRight')?(this.grounded?4.2:9.6):(this.grounded?1.62:2.37))/Math.max(1,Math.hypot(dx,dy,dz))
   const c=Math.cos(this.yaw),s=Math.sin(this.yaw),smooth=1-Math.exp(-13.4*dt)
   const v=this.velocity
   v.x+=((dy*s+dx*c)*gain-v.x)*smooth
   v.y+=((dy*c-dx*s)*gain-v.y)*smooth
   v.z+=(dz*gain-v.z)*smooth
   if(dz)this.grounded=false
   if(this.grounded){
    const ticks=Math.max(1,Math.ceil(Math.hypot(v.x,v.y)*dt/.056))
    const ax=v.x*dt/ticks,ay=v.y*dt/ticks
    for(let i=0;i<ticks;i++)for(let j=0;j<2;j++){
     const x=p[0]+(j===0?ax:0),y=p[1]+(j===1?ay:0)
     const h=this.floor.step(x,y,this.footHeight)
     if(Number.isFinite(h)){p[0]=x;p[1]=y;this.footHeight=h}
    }
    p[2]+=(this.footHeight+1.637-p[2])*(1.-Math.exp(-dt*14.63))
   }else{
    p[0]=Math.max(-428,Math.min(378,p[0]+dt*v.x))
    p[1]=Math.max(-379,Math.min(407,p[1]+dt*v.y))
    p[2]=Math.max(-8,Math.min(420,p[2]+dt*v.z))
   }
   p[3]=this.pitch+pi/2;p[5]=-this.yaw
   p[4]*=Math.exp(-dt*2.4);p[6]+=(this.lens-p[6])*smooth
   applyPose(this.cam,p,this.aspect)
  }else if(!this.pause){
   this.stepTour(dt*this.rate)
  }else this.flow+=dt
 }
}

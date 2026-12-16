// Original spatial ambience. Created only after the listener turns it on.
export class StreetSound{
 constructor(){this.enabled=false;this.passed=0}
 async toggle(){
  if(!this.ctx)this.setup()
  this.enabled=!this.enabled
  await this.ctx.resume()
  this.main.gain.setTargetAtTime(this.enabled?.29:0,this.ctx.currentTime,.134)
  return this.enabled
 }
 setup(){
  const ctx=this.ctx=new (globalThis.AudioContext||globalThis.webkitAudioContext)()
  const rate=ctx.sampleRate
  this.main=ctx.createGain();this.main.gain.value=0
  const comp=ctx.createDynamicsCompressor()
  comp.threshold.value=-15;comp.ratio.value=3.5
  this.main.connect(comp);comp.connect(ctx.destination)
  const data=this.noise=ctx.createBuffer(2,rate*11,rate)
  for(let c=0;c<2;c++){
   const samples=data.getChannelData(c)
   for(let j=0;j<samples.length;j++)samples[j]=Math.random()*2-1
  }
  const source=ctx.createBufferSource();source.buffer=data;source.loop=true
  this.rain=this.bus(source,'bandpass',3290,.41,.046)
  this.floor=this.bus(source,'lowpass',312,.72,.56)
  this.road=this.bus(source,'bandpass',989,.565,.116)
  this.air=this.bus(source,'highpass',5123,.71,.03)
  this.train=this.bus(source,'bandpass',159,.93,.13)
  this.car=this.bus(source,'bandpass',242,1.1,.14)
  source.start()
  this.vehicles=[]
  for(let i=0;i<3;i++){
   const osc=ctx.createOscillator()
   osc.type=i===2?'triangle':'sine';osc.frequency.value=[59,111,177][i]
   const g=ctx.createGain();g.gain.value=0
   osc.connect(g);g.connect(this.main);osc.start()
   this.vehicles.push({osc,g})
  }
 }
 bus(source,type,f,q,amp){
  const ctx=this.ctx
  const filter=ctx.createBiquadFilter()
  filter.type=type;filter.frequency.value=f;filter.Q.value=q
  const pan=ctx.createStereoPanner()
  const gain=ctx.createGain();gain.gain.value=amp
  source.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(this.main)
  return {filter,gain:gain.gain,pan:pan.pan}
 }
 step(volume,pan){
  const ctx=this.ctx,t=ctx.currentTime
  for(let i=0;i<2;i++){
   const node=ctx.createBufferSource();node.buffer=this.noise
   const b=ctx.createBiquadFilter();b.type='bandpass';b.Q.value=i?.71:1.28
   b.frequency.value=(i?1430:183)*(.82+Math.random()*.35)
   const p=ctx.createStereoPanner();p.pan.value=pan
   const gain=ctx.createGain();const u=t+i*.023
   gain.gain.setValueAtTime(.00001,u)
   gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume*(i?.117:.775)),u+.012)
   gain.gain.exponentialRampToValueAtTime(.0001,u+.113)
   node.connect(b);b.connect(gain);gain.connect(p);p.connect(this.main)
   node.start(u,Math.random()*4,.139)
  }
 }
 update(engine,traveller,dt){
  if(!this.enabled)return
  const t=this.ctx.currentTime,p=traveller.pose,cam=engine.main
  const at=(param,x,s=.38)=>param.setTargetAtTime(x,t,s)
  const [x,y,z]=p
  const sheltered=z<0||(x>-73&&x<154&&Math.abs(y)<13.6&&z<12)||Math.abs(x+18)<25&&Math.abs(y)<105
  const w=engine.weather
  at(this.rain.gain,w.rain*(sheltered?.033:.146)+w.wet*.011)
  at(this.floor.gain,sheltered?.42:.528);at(this.air.gain,sheltered?.009:.017+w.rain*.009)
  at(this.road.gain,(sheltered?.032:.092)+w.rain*.077)
  const phase=(traveller.flow+67)%103
  const distance=Math.hypot(y,Math.abs(z-14),Math.max(0,Math.abs(x)-215))
  const train=Math.exp(-distance/28)*Math.exp(-((phase-99)**2)/65)
  at(this.train.gain,.065+.86*train)
  const first=engine.world.front[0]
  let inten=0,pan=0
  if(first){
   inten=Math.exp(-Math.max(0.,first[4]-1.75)*.127)
   pan=Math.min(1,Math.max(-1,((first[0]-x)*Math.cos(p[5])+(first[1]-y)*Math.sin(p[5]))/Math.max(.1,first[4])))
  }
  at(this.car.pan,pan,.115);at(this.car.gain,.73*inten,.198)
  this.vehicles.forEach(({osc,g},i)=>{
   at(osc.frequency,[52.,105.,154.][i]*(1.03+.066*Math.sin(t*.56)+inten*.07),.245)
   at(g.gain,.009+(i===0?.106:.056)*inten+.044*train,.273)
  })
  this.passed+=dt
  const walking=traveller.free?traveller.velocity.length()>.14:!traveller.pause
  if(walking&&this.passed>.513/(traveller.free?1.:Math.max(.42,traveller.rate))){
   this.passed=0;this.step(.29+.18*Math.random(),Math.random()*.45-.225)
  }
  if(Math.random()<dt*2.7)this.step(.137,Math.random()*2-1)
 }
}

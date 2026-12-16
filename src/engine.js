import * as T from 'three'
import {District} from './world.js'
import {images,lights,previewLights,parallel,materials,poseTextures,microtask} from './io.js'
import depth from './depth.glsl'
import vertex from './street.vert.glsl'
import surface from './street.frag.glsl'
import shared from './base.glsl'
import sky from './sky.frag.glsl'
import post from './post.glsl'
import resolveShader from './resolve.glsl'
import bloom from './bloom.glsl'
import rainVertex from './rain.vert.glsl'
import {cubic,sat} from './flow.js'
const V2=T.Vector2,V3=T.Vector3,V4=T.Vector4,M4=T.Matrix4,M3=T.Matrix3
const uniform=value=>({value})
const values=map=>Object.fromEntries(Object.entries(map).map(([k,v])=>[k,uniform(v)]))
const triangleV=`precision highp float;
in vec3 position;out vec2 uv;
void main(){gl_Position=vec4(position,1.);uv=position.xy*.5+.5;}`
const tri=new T.BufferGeometry()
tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
function makeShader(uniforms,vertexShader,fragmentShader,params){
 return new T.RawShaderMaterial({uniforms,vertexShader,fragmentShader,glslVersion:T.GLSL3,...params})
}
function screen(frag,uniforms){
 const mat=makeShader(uniforms,triangleV,frag,{depthWrite:false,depthTest:false})
 const scene=new T.Scene(),mesh=new T.Mesh(tri,mat);mesh.frustumCulled=false;scene.add(mesh)
 return scene
}
function buildMaterials(u){
 const mat={base:[],glass:[],depth:[]}
 for(let i=0;i<3;i++){
  const defs=i===2?{ENTITY:1,CLOTH:1}:i===1?{ENTITY:1}:{}
  const params={side:T.DoubleSide,defines:defs}
  mat.base.push(makeShader(u,vertex,depth+shared+surface,params))
  mat.glass.push(makeShader(u,vertex,depth+shared+surface,{...params,defines:{...defs,WINDOW:1},transparent:true,depthWrite:false,forceSinglePass:true}))
  mat.depth.push(makeShader(u,vertex,'precision highp float;out vec4 shadow;void main(){shadow=vec4(1.);}',{...params,colorWrite:false}))
 }
 return mat
}
const shadowDimension=level=>level==='ultra'?3072:level==='high'?2048:1536
const qProfiles={
 low:{scale:.665,detail:.651,mirror:.38,reflect:false,shadows:false,ao:0,cap:1036800},
 balanced:{scale:.864,detail:.883,mirror:.43,reflect:true,shadows:true,ao:.698,cap:1555200},
 high:{scale:1.18,detail:1.107,mirror:.618,reflect:true,shadows:true,ao:1.,cap:3186000},
 ultra:{scale:1.54,detail:1.26,mirror:.76,reflect:true,shadows:true,ao:1.17,cap:4622400}
}
export const climates={
 after:{title:'雨后',en:'After the rain',wet:.981,cloud:.84,rain:0,mist:.163,sun:.072},
 rain:{title:'阵雨',en:'Rainfall',wet:1,cloud:1,rain:1,mist:.46,sun:0},
 grey:{title:'阴天',en:'Overcast',wet:.046,cloud:.99,rain:0,mist:.239,sun:.021},
 clear:{title:'晴天',en:'Clear sky',wet:0,cloud:.016,rain:0,mist:.029,sun:1},
 mist:{title:'薄雾',en:'Mist',wet:.57,cloud:.83,rain:0,mist:1,sun:.027}
}
const shadowsV=`precision highp float;
in vec3 position;in vec4 contact;in float vehicle;
uniform mat4 projectionMatrix;uniform mat4 viewMatrix;
out vec2 loc;
void main(){
 float s=sin(contact.w),c=cos(contact.w);
 vec2 xy=position.xy*mix(vec2(.618,.848),vec2(1.49,2.728),vehicle);
 vec2 delta=vec2(xy.x*c-xy.y*s,xy.x*s+xy.y*c);
 gl_Position=projectionMatrix*viewMatrix*vec4(contact.xyz+vec3(delta,.0141),1.);
 loc=position.xy;
}`
const shadowsF=`precision highp float;in vec2 loc;out vec4 color;
void main(){
 gl_FragDepth=cityDepth(gl_FragCoord.w);
 float a=smoothstep(.0,1.,max(0.,1.-dot(loc,loc)));
 color=vec4(.003,.003,.005,.52*a*a);
}`
const blank=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1)
blank.needsUpdate=true
function shadowSpots(){
 const b=new T.InstancedBufferGeometry(),n=220
 b.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3));b.setIndex([0,1,2,0,2,3])
 const u=new T.InstancedBufferAttribute(new Float32Array(4*n),4)
 const v=new T.InstancedBufferAttribute(new Float32Array(n),1)
 b.setAttribute('contact',u);b.setAttribute('vehicle',v)
 const m=makeShader({},shadowsV,depth+shadowsF,{transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
 const s=new T.Scene(),object=new T.Mesh(b,m);object.frustumCulled=false;s.add(object)
 return {s,fill(list){
  const count=Math.min(list.length,n)
  for(let i=0;i<count;i++){
   const [x,y,z,rz,car]=list[i];u.setXYZW(i,x,y,z,rz);v.setX(i,car)
  }
  b.instanceCount=count;u.needsUpdate=true;v.needsUpdate=true
 }}
}
function particles(uniforms){
 const mat=makeShader(uniforms,rainVertex,depth+`precision highp float;in float vL;out vec4 beauty;
  void main(){gl_FragDepth=cityDepth(gl_FragCoord.w);beauty=vec4(.56,.698,.791,vL);}`,{transparent:true,depthTest:true,depthWrite:false,blending:T.AdditiveBlending})
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(2*10624*3),3))
 const mesh=new T.LineSegments(g,mat)
 mesh.frustumCulled=false
 const scene=new T.Scene();scene.add(mesh)
 return scene
}
export class Engine{
 constructor(canvas,onFault,options){
  this.frame=0;this.quality=options.quality||'balanced'
  this.climate=options.climate||'after';this.hour=options.hour??16.6
  this.opt={...qProfiles[this.quality]}
  this.adaptive=options.adaptive!==false
  this.weather={...climates[this.climate]}
  this.bad=null
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:true,stencil:false,powerPreference:'high-performance',preserveDrawingBuffer:false})
  if(!gl)throw Error('当前浏览器没有可用的 WebGL 2 图形环境。请在启用硬件加速的新版 Chrome 或 Safari 中打开本地网页。')
  this.renderer=new T.WebGLRenderer({canvas,context:gl,antialias:false,alpha:false})
  const r=this.renderer
  r.autoClear=false;r.setPixelRatio(1);r.info.autoReset=false;r.sortObjects=true
  r.toneMapping=T.NoToneMapping
  this.maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE)
  this.floating=!!gl.getExtension('EXT_color_buffer_float')
  this.textureType=this.floating?T.HalfFloatType:T.UnsignedByteType
  this.maxAniso=gl.getExtension('EXT_texture_filter_anisotropic')?.MAX_TEXTURE_MAX_ANISOTROPY_EXT
  this.serial=gl.getExtension('WEBGL_debug_renderer_info')
  this.gpu=this.serial?gl.getParameter(this.serial.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
  this.cpu=/swiftshader|llvmpipe|software rasterizer/i.test(this.gpu)
  if(this.cpu&&this.adaptive){this.quality='low';Object.assign(this.opt,qProfiles.low)}
  r.debug.onShaderError=(gl,p,v,f)=>{
   const message=[gl.getProgramInfoLog(p),gl.getShaderInfoLog(v),gl.getShaderInfoLog(f)].filter(Boolean).join(' / ')
   this.bad=message||'GLSL 编译失败'
   console.error('AKIBA shader',this.bad);onFault(this.bad)
  }
  canvas.addEventListener('webglcontextlost',ev=>{ev.preventDefault();onFault('浏览器释放了图形资源。请重新打开页面并选择轻量画质。')})
  this.main=new T.PerspectiveCamera(56.,1,.055,1632.)
  this.refcam=new T.PerspectiveCamera()
  this.refcam.matrixAutoUpdate=false;this.refcam.matrixWorldAutoUpdate=false
  this.shadowcam=new T.OrthographicCamera(-56,56,56,-56,.1,294.)
  this.shadowcam.up.set(0,0,1)
  const depthSide=shadowDimension(this.quality)
  this.shadow=new T.WebGLRenderTarget(depthSide,depthSide,{depthTexture:new T.DepthTexture(depthSide,depthSide,T.UnsignedIntType),minFilter:T.NearestFilter,magFilter:T.NearestFilter})
  this.image=new T.WebGLRenderTarget(4,4,{type:this.textureType,depthTexture:new T.DepthTexture(4,4,T.UnsignedIntType)})
  this.mirror=new T.WebGLRenderTarget(4,4,{type:this.textureType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter})
  this.probes=[0,1,2].map(()=>({
    cube:new T.WebGLCubeRenderTarget(this.quality==='ultra'?256:160,{type:this.textureType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter}),
    center:new V3(),hour:0,age:0
   }))
  this.probeCamera=new T.CubeCamera(.102,168,this.probes[0].cube)
  this.probeCamera.coordinateSystem=r.coordinateSystem
  this.probeCamera.updateCoordinateSystem()
  this.refIndex=-1;this.piece=0
  this.blooms=[0,1,2].map(()=>new T.WebGLRenderTarget(4,4,{type:this.textureType,depthBuffer:false}))
  this.u=values({
   envFront:null,envLast:null,probeAt:new V3(),probeOld:new V3(),probeMix:1,environment:0,mirrorVP:new M4(),mirrorPass:0,mirrorTex:blank,mirrorHeight:.071,reflection:0,
   lightVP:new M4(),shadowSize:new V2(1/depthSide,1/depthSide),castShadow:0,shadowTex:blank,
   skyRay:new M4(),skySpace:new M3(),
   headlights:Array.from({length:8},()=>new V4()),headlights2:Array.from({length:8},()=>new V4()),countCars:0,
   detailLevel:1,clockSec:0,sunDir:new V3(),sunTint:new V3(),zenith:new V3(),horizon:new V3(),haze:new V3(),daylight:new V3(),
   occupancy:.72,day:.72,cloud:.81,violet:.1,rain:0,wet:.97,density:.0024,lamps:1,sun:.16,
   skies:null,roof:null,volume:null,gait:null,materialTable:null,signage:null,posters:null,akibamap:null,survey:null,peopleTex:null,concrete:null
  })
  this.sky=screen(shared+sky,this.u)
  this.postU=values({sceneTex:this.image.texture,depthTex:this.image.depthTexture,texel:new V2(),bloom0:this.blooms[0].texture,bloom1:this.blooms[1].texture,bloom2:this.blooms[2].texture,exposure:1,glow:.12,sharp:.084,grade:.56,amount:1})
  this.screencam=new T.OrthographicCamera(-1,1,1,-1,0,1)
  this.post=screen(depth+post,this.postU)
  this.postU.temporal=uniform(0)
  this.history=[0,1].map(()=>new T.WebGLRenderTarget(4,4,{type:this.textureType,depthBuffer:false}))
  this.previousVP=new M4();this.vp=new M4();this.eye=new V3();this.axis=new V3()
  this.temporalU=values({source:this.image.texture,depthTex:this.image.depthTexture,history:blank,
   reprojection:new M4(),clipInfo:new V2(),texel:this.postU.texel.value,keep:0})
  this.temporal=screen(depth+resolveShader,this.temporalU)
  this.samples=0
  this.blU=values({src:blank,threshold:1.0,texel:new V2()})
  this.bloom=screen(bloom,this.blU)
  this.clouds=particles(this.u);this.contacts=shadowSpots()
  this.mat=buildMaterials(this.u)
  this.tmp=new V3();this.constant=new V3()
  this.width=0;this.height=0
  this.needsShadow=true;this.shadowOrigin=new V3(1e5,0,0);this.shadowAngle=0
 }
 uploadTexture(key,tex){
  const prev=this.u[key].value
  this.renderer.initTexture(tex)
  if(this.renderer.properties.get(tex).__version===tex.version)tex.image.data=null
  this.u[key].value=tex
  prev?.dispose()
 }
 async animateCrowd(meta){
  this.uploadTexture('gait',await poseTextures(meta))
  await this.world.loadCast()
 }
 async refine(){
  // Only one full texture array is decoded at a time to bound peak memory.
  let failure
  for(const refresh of this.upgrades){
   await microtask()
   try{await refresh();this.samples=0}catch(error){failure=error}
  }
  this.upgrades.length=0
  if(failure)throw failure
 }
 async init(meta,progress,quick=false){
  const u=this.u,scale=this.cpu?.54:innerWidth<720?.63:this.quality==='low'?.72:1.
  let completed=0
  this.upgrades=[]
  this.world=new District(meta,this.mat,this.opt);this.world.view=this.main
  const tasks=[
   [12,'整合天空与店铺光照',async update=>{let l=await (quick?previewLights():lights());u.volume.value=l.light;u.roof.value=l.roof}],
   [6,'载入街区材质',async update=>{if(!quick)u.gait.value=await poseTextures(meta);u.materialTable.value=await materials()}],
  ]
  for(const [group,key,label,weight]of [[3,'akibamap','车站导视',8],[1,'signage','临街招牌',23],[2,'posters','商店橱窗',9],[4,'survey','实测建筑立面',6],[5,'peopleTex','行人与服装',5],[6,'concrete','金属与路面',9],[7,'skies','天空环境',3]]){
   tasks.push([weight,label,async update=>{
    const reduced=quick&&!!globalThis.__akPreview[group]
    const install=async(small,report)=>{
     const tex=await images(group,small?1:Math.min(scale,this.maxTexture/(group===3?4096:2304)),report,small)
     tex.anisotropy=this.quality==='low'?1:Math.min(4,this.renderer.capabilities.getMaxAnisotropy())
     this.uploadTexture(key,tex)
    }
    if(reduced)this.upgrades.push(()=>install(false))
    await install(reduced,update)
   }])
  }
  const total=tasks.reduce((n,a)=>n+a[0],0)
  if(quick)this.upgrades.push(async()=>this.uploadTexture('volume',(await lights(u.roof.value)).light))
  await parallel(tasks,quick?2:1,async ([weight,label,fn])=>{
   let current=0
   const note=q=>{completed+=weight*(q-current);current=q;progress(completed/total,label)}
   note(0)
   await fn(note)
   note(1)
   await microtask()
  })
  for(const k of ['volume','roof','gait','materialTable']){
   const t=u[k].value
   if(!t)continue
   this.renderer.initTexture(t)
   if(this.renderer.properties.get(t).__version===t.version)t.image.data=null
  }
 }
 resize(w,h){
  this.width=w;this.height=h
  const opt=this.opt
  const d=Math.min(opt.scale*Math.min(1.32,window.devicePixelRatio||1),Math.sqrt(opt.cap/(w*h)))
  const W=Math.max(4,Math.floor(w*d)),H=Math.max(4,Math.floor(h*d))
  this.renderer.setSize(W,H,false)
  this.image.setSize(W,H)
  this.samples=0
  for(const t of this.history)t.setSize(W,H)
  this.mirror.setSize(Math.floor(W*opt.mirror),Math.floor(H*opt.mirror))
  this.postU.texel.value.set(1/W,1/H)
  for(let j=0;j<3;j++) this.blooms[j].setSize(Math.max(2,W>>(2+j)),Math.max(2,H>>(2+j)))
  this.needsShadow=true
 }
 qualityTo(id){
  if(!qProfiles[id])return
  this.quality=id;Object.assign(this.opt,qProfiles[id])
  const d=shadowDimension(id)
  for(const p of this.probes)p.cube.setSize(id==='ultra'?256:160,id==='ultra'?256:160)
  this.refIndex=-1;this.piece=0;this.u.envFront.value=null;this.u.envLast.value=null
  this.shadow.setSize(d,d);this.u.shadowSize.value.set(1/d,1/d)
  this.resize(this.width,this.height)
 }
 weatherTo(id,snap=false){
  if(!climates[id])return
  this.climate=id
  if(snap)Object.assign(this.weather,climates[id])
  this.needsShadow=true
 }
 light(dt,age){
  const {u,hour,weather:w}=this,cl=climates[this.climate]
  for(const key of ['rain','wet','cloud','mist','sun'])w[key]+=(cl[key]-w[key])*(1.-Math.exp(-dt*3.7))
  const h=(hour-6.16)*Math.PI/12.34
  const elev=Math.sin(h)
  const day=cubic((elev+.176)/.379)
  const violet=Math.exp(-((elev-.017)**2)/.026)
  const evening=violet*(1.-w.cloud*.68)
  const amount=day*(.463+.537*sat(elev*2.68))*(1.-w.mist*.52-w.rain*.192)
  const sunDir=u.sunDir.value.set(Math.cos(h),-elev*.56,Math.max(.07,elev*.866)).normalize()
  u.sunTint.value.set(1.09,1.004,.872).lerp(this.tmp.set(1.62,.683,.297),.78*evening)
  u.occupancy.value=.042+.67*cubic((hour-6.58)/2.13)*(1.-cubic((hour-17.47)/6.4))
  u.day.value=day;u.violet.value=violet;u.cloud.value=w.cloud;u.rain.value=w.rain
  u.wet.value=w.wet;u.sun.value=day*w.sun*1.746*sat(elev*6.22);u.clockSec.value=age
  u.zenith.value.set(.136,.424,1.18).lerp(this.tmp.set(.813,.932,1.105),w.cloud).multiplyScalar(amount).add(this.tmp.set(.0024,.0045,.0126))
  u.horizon.value.set(1.11,1.53,2.21).lerp(this.tmp.set(.98,1.07,1.157),w.cloud).multiplyScalar(amount).add(this.tmp.set(.019,.026,.048))
  u.horizon.value.lerp(this.tmp.set(1.97,.735,.379),evening*.749)
  u.daylight.value.set(.664,.812,1.04).lerp(this.tmp.set(.879,.914,.939),.897*w.cloud).multiplyScalar(amount).add(this.tmp.set(.026,.036,.052))
  u.daylight.value.lerp(this.tmp.set(.52,.329,.314),evening*.56)
  u.haze.value.copy(u.horizon.value).multiplyScalar(.37).lerp(this.tmp.set(.108,.135,.175),.077)
  u.lamps.value=.886+(1.-day)*.738+w.cloud*.082
  u.density.value=.000367+.000209*w.cloud+.00986*w.mist*w.mist+.00047*violet+.00138*w.rain
  u.detailLevel.value=this.quality==='low'?0:1
  this.postU.exposure.value=(.665+.178*w.cloud+.255*w.rain+.359*(1.-amount))*(.981+evening*.058)
  this.postU.glow.value=.107+.133*(1.-day)+.063*w.rain
  this.postU.amount.value=this.opt.ao
  this.postU.sharp.value=this.quality==='low'?.083:.119
  this.postU.grade.value=day
 }
 shadowPass(){
  const {main:camera,renderer:r,world,shadowcam:c,u}=this
  u.castShadow.value=0
  if(!this.opt.shadows||u.sun.value<.013)return
  const refresh=this.needsShadow||this.shadowOrigin.distanceToSquared(camera.position)>.33||Math.abs(this.shadowAngle-this.hour)>.001||this.frame%6===0
  if(refresh){
   this.needsShadow=false;this.shadowOrigin.copy(camera.position);this.shadowAngle=this.hour
   const focus=this.tmp.copy(camera.position)
   camera.getWorldDirection(this.constant)
   focus.addScaledVector(this.constant,13.25)
   const grid=112/this.shadow.width
   for(const name of ['x','y','z'])focus[name]=Math.round(focus[name]/grid)*grid
   c.position.copy(focus).addScaledVector(u.sunDir.value,182.)
   c.lookAt(focus);c.updateMatrixWorld()
   u.lightVP.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
   r.setRenderTarget(this.shadow);r.clear()
   world.select(c,'shadow');r.render(world.solid,c)
  }
  u.castShadow.value=1
  u.shadowTex.value=this.shadow.depthTexture
 }
 setSky(cam){
  this.u.skyRay.value.copy(cam.projectionMatrixInverse)
  this.u.skySpace.value.setFromMatrix4(cam.matrixWorld)
 }
 surroundings(dt,age){
  const {u,main,world,renderer:r,probeCamera:camera,probes}=this
  u.environment.value=0
  if(this.quality!=='high'&&this.quality!=='ultra'||main.position.z>38.)return
  let current=probes[this.refIndex]
  const jump=!current||main.position.distanceToSquared(current.center)>94.||Math.abs(this.hour-current.hour)>2.4
  const needs=jump||this.piece||main.position.distanceToSquared(current.center)>1.96||Math.abs(this.hour-current.hour)>.095||age-current.age>2.04||current.climate!==this.climate
  u.probeMix.value=Math.min(1.,u.probeMix.value+dt*4.12)
  if(needs&&(jump||this.quality==='ultra'||this.frame%2===0)){
   const slot=(this.refIndex+1)%3,target=probes[slot]
   if(this.piece===0||jump){
    this.piece=0
    target.center.copy(main.position)
    camera.position.copy(target.center);camera.updateMatrixWorld(true)
   }
   u.mirrorTex.value=blank;u.reflection.value=0;u.mirrorPass.value=2
   const end=jump?6:this.piece+1
   do{
    const face=camera.children[this.piece]
    r.setRenderTarget(target.cube,this.piece);r.clear()
    this.setSky(face)
    r.render(this.sky,this.screencam)
    world.select(face,'probe')
    r.render(world.solid,face)
    this.piece++
   }while(this.piece<end)
   u.mirrorPass.value=0
   if(this.piece===6){
    target.age=age;target.hour=this.hour;target.climate=this.climate
    u.envLast.value=(jump?target:current).cube.texture
    u.probeOld.value.copy((jump?target:current).center)
    u.envFront.value=target.cube.texture
    u.probeAt.value.copy(target.center);u.probeMix.value=jump?1.:0.
    this.refIndex=slot;this.piece=0
   }
  }
  u.environment.value=Number(this.refIndex>=0)
 }
 reflect(traveller){
  const {renderer:r,refcam:cam,main,world,u}=this
  u.reflection.value=0;u.mirrorTex.value=blank;u.mirrorPass.value=0
  if(!this.opt.reflect||this.weather.wet<.06)return
  const z=main.position.z
  if(z<-5.8||z>28.5)return
  const target=z-1.636
  let plane=traveller.floor?.sample(main.position.x,main.position.y,target)
  if(!Number.isFinite(plane))plane=(z>5.?target:.079)
  plane=z<.185?Math.min(-.1,Math.round(plane*20)*.05):z<3.9?.055:Math.round(plane*20)*.05
  this.mirrorFlip??=new M4()
  this.mirrorFlip.makeScale(1,1,-1)
  this.mirrorFlip.elements[14]=plane*2
  cam.projectionMatrix.copy(main.projectionMatrix)
  cam.projectionMatrixInverse.copy(main.projectionMatrixInverse)
  cam.matrixWorld.multiplyMatrices(this.mirrorFlip,main.matrixWorld)
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
  cam.position.setFromMatrixPosition(cam.matrixWorld)
  u.mirrorVP.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
  u.mirrorHeight.value=plane;u.mirrorPass.value=1;world.mirrorZ=plane
  world.select(cam,'reflect')
  r.setRenderTarget(this.mirror);r.clear()
  this.setSky(cam)
  r.render(this.sky,this.screencam)
  r.render(world.solid,cam)
  if(this.quality!=='balanced')r.render(world.glass,cam)
  u.mirrorTex.value=this.mirror.texture;u.mirrorPass.value=0;u.reflection.value=1
 }
 prepareHistory(cam){
  if(!this.floating||this.quality==='low')return false
  cam.getWorldDirection(this.tmp)
  const jump=this.samples>0&&(this.eye.distanceToSquared(cam.position)>1.2||this.axis.dot(this.tmp)<.972||Math.abs(this.previousHour-this.hour)>.139)
  if(jump)this.samples=0
  // Keep the raster grid locked to the physical lens in every pass. Motion
  // is accumulated by reprojection, never by moving the camera between samples.
  this.eye.copy(cam.position);this.axis.copy(this.tmp)
  this.previousHour=this.hour
  return true
 }
 resolve(cam){
  const {renderer:r,temporalU:u}=this
  const prev=this.history[this.frame%2],next=this.history[1-this.frame%2]
  this.vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
  u.reprojection.value.copy(this.vp).invert().premultiply(this.previousVP)
  u.clipInfo.value.set(cam.near,cam.far)
  u.history.value=prev.texture
  u.keep.value=Math.min(this.quality==='ultra'?.883:.852,this.samples/(this.samples+1))
  this.previousVP.copy(this.vp);this.samples++
  r.setRenderTarget(next)
  r.render(this.temporal,this.screencam)
  return next
 }
 render(traveller,dt){
  const {renderer:r,main:cam,world,u}=this
  this.frame++;r.info.reset()
  this.light(dt,traveller.age)
  const taa=this.prepareHistory(cam)
  world.update(cam,traveller,this.weather.wet)
  this.contacts.fill(world.contact)
  const lamps=world.front
  lamps.sort((a,b)=>a[4]-b[4])
  u.countCars.value=Math.min(8,lamps.length)
  for(let i=0;i<u.countCars.value;i++){
   const [x,y,z,rz,d,min,max]=lamps[i]
   u.headlights.value[i].set(x,y,z,.786+.28*(1.-u.day.value))
   u.headlights2.value[i].set(Math.sin(rz),-Math.cos(rz),-min,max)
  }
  this.shadowPass()
  this.surroundings(dt,traveller.age)
  this.reflect(traveller)
  world.select(cam)
  r.setRenderTarget(this.image);r.clear()
  this.setSky(cam)
  r.render(this.sky,this.screencam)
  r.render(world.solid,cam)
  r.render(this.contacts.s,cam)
  r.render(world.glass,cam)
  if(this.weather.rain>.01)r.render(this.clouds,cam)
  let current=taa?this.resolve(cam):this.image
  this.postU.sceneTex.value=current.texture
  this.postU.temporal.value=taa?.52:0
  for(let j=0;j<3;j++){
   const next=this.blooms[j]
   this.blU.threshold.value=j?0:(this.floating?1.052:.66)
   this.blU.texel.value.set(1.267/current.width,1.267/current.height)
   this.blU.src.value=current.texture
   r.setRenderTarget(next);r.render(this.bloom,this.screencam)
   current=next
  }
  r.setRenderTarget(null);r.render(this.post,this.screencam)
  const info=r.info.render
  this.stats={calls:info.calls,tri:info.triangles,frames:this.frame,geo:r.info.memory.geometries,...world.stats()}
 }
}

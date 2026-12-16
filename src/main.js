import {config,file,value,cameraTracks,microtask} from './io.js'
import {Traveller,Floor,sat} from './flow.js'
import {Engine,climates} from './engine.js'
import {MapBook,fmt,bookmark} from './wayfinding.js'
import {StreetSound} from './sound.js'
const $=id=>document.getElementById(id)
const all=s=>[...document.querySelectorAll(s)]
const icon=name=>'<svg class="ico" aria-hidden="true"><use href="#'+name+'"></use></svg>'
function swap(el,name){
 const use=el.querySelector('use')
 if(use?.getAttribute('href')!=='#'+name)use?.setAttribute('href','#'+name)
}
for(const item of all('[data-icon]'))item.insertAdjacentHTML('afterbegin',icon(item.dataset.icon))
let loading=0,started=false,halted=false,menu=null,moving=false,notice,last=0,measure=0,didScrub=false
let engine,walk,map
let timer=0,draws=0,shownFPS=0,stable=0,quiet=false
const sound=new StreetSound()
const canvas=$('scene'),q=new URLSearchParams(location.search)
const limit=(x,a,b)=>Math.max(a,Math.min(b,x))
const isNarrow=innerWidth<700||navigator.hardwareConcurrency&&navigator.hardwareConcurrency<6
const wants=['low','balanced','high','ultra'].includes(q.get('quality'))?q.get('quality'):(isNarrow?'balanced':'high')
const initial=Object.hasOwn(climates,q.get('weather'))?q.get('weather'):'after'
const hour=q.has('hour')?limit(+q.get('hour')||0,0,23.983):16.6
let lastMode='',lastGround=null
const status=(pct,msg)=>{
 loading=Math.max(loading,Math.min(1,pct))
 $('fill').style.width=(loading*100)+'%'
 $('loadNumber').textContent=Math.floor(loading*100)+'%'
 $('loadLabel').textContent=msg
}
function fail(error){
 halted=true
 $('loading').hidden=true;$('transition').hidden=true
 $('failure').hidden=false
 const message=error?.message||String(error)
 $('reason').textContent=message.slice(0,950)
 console.error('[秋葉原]',error)
}
$('reload').onclick=()=>location.reload()
window.addEventListener('error',e=>{if(!halted&&e.message)fail(e.message)})
window.addEventListener('unhandledrejection',e=>{if(!halted)fail(e.reason)})
function toast(message,seconds=2.7){
 clearTimeout(notice)
 $('toast').textContent=message;$('toast').hidden=false
 notice=setTimeout(()=>$('toast').hidden=true,seconds*1000)
}
function setQuiet(hide){
 quiet=hide;$('hud').classList.toggle('quiet',quiet)
 $('hud').inert=quiet
 if(hide)canvas.focus({preventScroll:true})
 if(hide)toast('轻点画面或按 H 显示界面',1.87)
}
function toggleMenu(id=null){
 if(menu)$(menu).hidden=true
 if(menu===id)id=null
 menu=id;$('shade').hidden=!id
 for(const el of all('[data-open]'))el.setAttribute('aria-expanded',String(el.dataset.open===id))
 walk.keys.clear();walk.touch.fill(0)
 $('hud').inert=Boolean(id)||quiet
 if(id){
  if(quiet)setQuiet(false)
  $('hud').inert=true
  $(id).hidden=false
  if(id==='routes')map.switch(!walk.free)
  $(id).querySelector('button')?.focus({preventScroll:true})
 }else canvas.focus({preventScroll:true})
}
function refreshGround(){
 lastGround=walk.grounded
 const button=$('walk')
 button.textContent=walk.grounded?'地面步行':'自由飞行'
 button.classList.toggle('is-on',walk.grounded)
 button.setAttribute('aria-pressed',String(walk.grounded))
 button.title=(walk.grounded?'切换为自由飞行':'切换为地面步行')+' · G'
}
function openControl(){
 const f=walk.free
 $('tour').setAttribute('aria-pressed',String(!f));$('pilot').setAttribute('aria-pressed',String(f))
 $('journey').hidden=f;$('manual').hidden=!f;$('mobileSticks').hidden=!f
 document.body.classList.toggle('free',f)
 refreshGround()
 $('height').textContent=walk.pose[2].toFixed(1)+' m'
 if(lastMode!==walk.mode&&walk.free&&lastMode)toast(matchMedia('(pointer:coarse)').matches?'拖动环顾 · 左侧摇杆移动':'拖动环顾 · WASD 移动 · Q / E 升降')
 lastMode=walk.mode
 const t=walk.route
 $('lineName').textContent=t.id
 $('routeName').textContent=t.title
 $('duration').textContent=fmt(t.duration)
 $('marks').replaceChildren()
 for(const [f,title]of t.index.slice(1)){
  const notch=document.createElement('i');notch.style.left=100*(f-1)/(t.end-1)+'%'
  $('marks').appendChild(notch)
 }
 sync()
}
function sync(){
 if(!walk.free){
  const seconds=Math.round(walk.progress*10000)
  if(!didScrub)$('scrub').value=seconds
  $('scrub').style.setProperty('--fill',seconds*.01+'%')
  $('here').textContent=fmt(walk.t)
  $('place').textContent=bookmark(walk.route,walk.t)
  swap($('go'),walk.done?'restart':walk.pause?'play':'pause')
  $('go').setAttribute('aria-label',walk.done?'重播路线':walk.pause?'播放游览':'暂停游览')
  $('prev').disabled=walk.t<=.01
  $('next').disabled=walk.done
 }else{
  if(lastGround!==walk.grounded)refreshGround()
  $('height').textContent=walk.pose[2].toFixed(1)+' m'
 }
}
function weather(){
 const mm=Math.round(engine.hour*60)
 const s=String(Math.floor(mm/60)).padStart(2,'0')+':'+String(mm%60).padStart(2,'0')
 $('local').textContent=s;$('hm').textContent=s;$('day').value=mm
 const id=engine.climate
 $('wx').textContent=climates[id].title
 $('weatherIcon').innerHTML=icon(({after:'after',rain:'rain',grey:'cloud',mist:'fog',clear:'sun'})[id])
 for(const b of all('[data-weather]'))b.setAttribute('aria-pressed',String(id===b.dataset.weather))
 for(const b of all('[data-quality]'))b.setAttribute('aria-pressed',String(engine.quality===b.dataset.quality))
 $('adaptive').setAttribute('aria-checked',String(engine.adaptive))
 $('through').setAttribute('aria-checked',String(walk.linked))
 $('day').setAttribute('aria-valuetext',s)
}
function resize(){
 if(!walk||!engine)return
 engine.resize(innerWidth,innerHeight)
 walk.resize(innerWidth/innerHeight)
 if(map){map.update();if(menu==='routes')map.fit()}
}
async function transfer(fn){
 if(moving)return
 moving=true;toggleMenu()
 $('transition').hidden=false
 const text=$('transition').querySelector('b')
 text.textContent='切换机位'
 const before=walk.free
 try{
  fn();openControl()
  await engine.world.jump(engine.main.position,p=>text.textContent='切换机位  '+Math.round(100*p)+'%')
  engine.needsShadow=true;engine.render(walk,.013)
  map.update()
 }finally{
  moving=false;last=performance.now();$('transition').hidden=true
 }
}
function stepStation(dir){
 let frames=walk.route.index.map(([f])=>(f-1)/24)
 let pos=walk.t
 let goal=dir>0?frames.find(f=>f>pos+.32)??walk.duration:frames.reverse().find(f=>f<pos-.68)??0
 const pause=walk.pause&&!walk.done
 transfer(()=>{walk.seek(goal);walk.pause=pause||walk.done})
}
function manual(){
 walk.manual();openControl()
}
function togglePlayback(){
 if(walk.free){transfer(()=>walk.follow());return}
 if(walk.done){transfer(()=>walk.go(walk.routeID));return}
 walk.toggle();sync()
}
function tour(){
 if(walk.free||walk.pause)togglePlayback()
}
function ground(){
 if(!walk.floor)return toast('正在读取步行路面，可先使用自由飞行。')
 if(!walk.walkToggle())toast('附近没有连续的可步行地面，请降到路面上方再试。')
 else toast(walk.grounded?'地面步行 · 高度随路面调整':'自由飞行 · Q / E 升降')
 openControl()
}
async function wide(){
 try{
  if(document.fullscreenElement)await document.exitFullscreen()
  else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()
  else if(document.webkitFullscreenElement)document.webkitExitFullscreen()
  else if(document.documentElement.webkitRequestFullscreen)document.documentElement.webkitRequestFullscreen()
  else toast('可使用浏览器的全屏功能')
 }catch{toast('请从浏览器菜单进入全屏')}
}
function wire(){
 all('[data-open]').forEach(b=>b.onclick=()=>toggleMenu(b.dataset.open))
 all('.x').forEach(b=>b.onclick=()=>toggleMenu())
 $('shade').onclick=()=>toggleMenu()
 for(const el of all('[data-hour]'))el.onclick=()=>{engine.hour=Number(el.dataset.hour);weather()}
 $('day').oninput=()=>{engine.hour=Number($('day').value)/60;weather()}
 for(const el of all('[data-weather]'))el.onclick=()=>{engine.weatherTo(el.dataset.weather);weather()}
 for(const el of all('[data-quality]'))el.onclick=()=>{
  engine.qualityTo(el.dataset.quality);engine.adaptive=false
  weather();toast(el.textContent+'画质',1.17)
 }
 $('adaptive').onclick=()=>{engine.adaptive=!engine.adaptive;weather()}
 $('through').onclick=()=>{
  walk.linked=!walk.linked;weather()
  if(!walk.free)toast(walk.linked?(walk.nextRoute?'本段将接续至 '+walk.nextRoute+' 线':'仅位置相接的路线会自动接续'):'将在本条路线终点停下')
 }
 $('showInfo').onclick=()=>{
  $('stats').hidden=!$('stats').hidden
  $('showInfo').setAttribute('aria-checked',String(!$('stats').hidden))
 }
 $('tour').onclick=tour;$('pilot').onclick=manual
 $('walk').onclick=ground
 $('hide').onclick=()=>setQuiet(true)
 $('wideButton').onclick=wide
 $('go').onclick=togglePlayback
 $('prev').onclick=()=>stepStation(-1);$('next').onclick=()=>stepStation(1)
 $('rate').onclick=()=>{
  const choices=[.5,.75,1,1.25,1.5,2,3]
  walk.rate=choices[(choices.indexOf(walk.rate)+1)%choices.length]
  $('rate').textContent=walk.rate+'×'
 }
 $('soundButton').onclick=async()=>{
  try{
   const on=await sound.toggle()
   swap($('soundButton'),on?'sound':'mute')
   $('soundButton').title=on?'关闭环境声':'开启环境声';$('soundButton').setAttribute('aria-label',$('soundButton').title)
  }catch{toast('浏览器暂时不能开启声音')}
 }
 const scrub=$('scrub')
 let priorPause=false
 scrub.oninput=()=>{
  if(!didScrub){priorPause=walk.pause&&!walk.done;walk.pause=true;didScrub=true}
  walk.seek(walk.duration*scrub.value/10000)
  sync()
 }
 const seekCommit=()=>{
  if(!didScrub)return
  didScrub=false
  transfer(()=>{walk.pause=priorPause||walk.done})
 }
 scrub.onchange=seekCommit;scrub.onpointercancel=seekCommit
 scrub.onpointermove=e=>{
  const r=scrub.getBoundingClientRect(),f=sat((e.clientX-r.left)/r.width)
  const t=f*walk.duration
  $('preview').hidden=false;$('preview').style.left=(100*limit(f,.18,.82))+'%'
  $('preview').textContent=fmt(t)+'   '+bookmark(walk.route,t)
 }
 scrub.onpointerleave=()=>$('preview').hidden=true
 const movement=['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']
 window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||moving)return
  const key=e.code
  if(key==='Escape'){if(menu)toggleMenu();else if(quiet)setQuiet(false);return}
  if(e.target.closest?.('input[type=search]'))return
  if(key==='KeyM'&&!e.repeat){toggleMenu('routes');return}
  if(menu)return
  if(key==='Space'&&e.target.tagName==='BUTTON'&&document.activeElement.matches(':focus-visible'))return
  if(key==='KeyV'||key==='Tab'){
   if(e.shiftKey||key==='Tab'&&e.target!==canvas&&e.target!==document.body)return
   e.preventDefault()
   if(!e.repeat)walk.free?tour():manual()
   return
  }
  if(key==='KeyH'&&!e.repeat)setQuiet(!quiet)
  if(key==='KeyF'&&!e.repeat)wide()
  if(key==='KeyG'&&!e.repeat)ground()
  if(key==='Space'&&!e.repeat){e.preventDefault();togglePlayback()}
  if(movement.includes(key)){
   if(e.target.tagName==='INPUT'&&key.startsWith('Arrow'))return
   if(!walk.free&&['ShiftLeft','ShiftRight'].includes(key))return
   if(!walk.free)manual()
   e.preventDefault();walk.keys.add(key)
  }
 })
 window.addEventListener('keyup',e=>walk.keys.delete(e.code))
 window.addEventListener('blur',()=>{walk.keys.clear();walk.touch.fill(0)})
 window.addEventListener('resize',resize)
 document.addEventListener('visibilitychange',()=>{last=performance.now()})
 let drag=null
 canvas.onpointerdown=e=>{
  if(e.button!==0)return
  canvas.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,total:0,id:e.pointerId}
 }
 canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  drag.x=e.clientX;drag.y=e.clientY;drag.total+=Math.abs(dx)+Math.abs(dy)
  if(drag.total<3)return
  if(!walk.free)manual()
  const g=1.71/Math.max(480,innerWidth)*23/walk.lens
  walk.look(-dx*g,dy*g)
 }
 canvas.onpointerup=e=>{
  if(drag?.id===e.pointerId){
   if(drag.total<5&&quiet)setQuiet(false)
   drag=null
  }
 }
 canvas.onpointercancel=()=>{drag=null}
 canvas.onwheel=e=>{
  if(!walk.free)return
  e.preventDefault()
  walk.lens=limit(walk.lens*Math.exp(-e.deltaY*.00079),13,64)
 },{passive:false}
 const joy=$('joy')
 let pointer=null
 function stick(e){
  const r=joy.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,p=Math.max(33,Math.hypot(x,y))
  walk.touch[0]=x/p;walk.touch[1]=-y/p
  joy.firstChild.style.transform='translate('+x/p*32+'px,'+y/p*32+'px)'
 }
 joy.onpointerdown=e=>{pointer=e.pointerId;joy.setPointerCapture(pointer);stick(e)}
 joy.onpointermove=e=>{if(e.pointerId===pointer)stick(e)}
 joy.onpointerup=joy.onpointercancel=()=>{pointer=null;walk.touch[0]=walk.touch[1]=0;joy.firstChild.style.transform=''}
 for(const [id,dir]of [['ascend',1],['descend',-1]]){
  const node=$(id)
  node.onpointerdown=e=>{node.setPointerCapture(e.pointerId);walk.touch[2]=dir}
  node.onpointerup=node.onpointercancel=()=>walk.touch[2]=0
 }
}
function frame(now){
 if(halted)return
 let delta=Math.max(0,(now-last)/1000);last=now
 if(!moving&&!document.hidden){
  let dt=Math.min(.135,delta)
  if(menu==='routes'||menu==='credits')dt=0
  const previous=walk.routeID
  walk.step(dt)
  if(previous!==walk.routeID){
   openControl()
   if(!quiet)toast('接续 '+walk.routeID+' 线 · '+walk.route.title,3.1)
  }
  engine.render(walk,Math.min(.14,delta))
  if(engine.world.fault)throw engine.world.fault
  sound.update(engine,walk,dt)
  sync()
  if(now-measure>125&&!quiet){map.update();measure=now}
  timer+=delta;draws++
  if(timer>1.23){
   shownFPS=draws/timer;draws=timer=0;stable++
   if(engine.adaptive&&!menu&&stable>1){
    const opt=engine.opt
    const factor=shownFPS<17?.793:shownFPS<24?.918:shownFPS>49?1.052:1.
    const old=opt.scale
    const target=limit(opt.scale*factor,.49,engine.quality==='ultra'?1.54:engine.quality==='high'?1.19:.9)
    if(Math.abs(old-target)>.03){opt.scale=target;engine.resize(innerWidth,innerHeight)}
   }
   const s=engine.stats
   $('stats').textContent=shownFPS.toFixed(1)+' fps  ·  '+engine.image.width+' × '+engine.image.height+'\n'+s.calls+' 批次  ·  '+(s.tri/1e6).toFixed(2)+' M 面\n'+s.packs+' / '+s.total+' 分区  ·  '+(walk.free?'自由视角':walk.routeID+' '+fmt(walk.t))
  }
 }
 requestAnimationFrame(frame)
}
async function start(){
 status(.012,'读取街区索引')
 if(!config)throw Error('找不到 media/index.js。请将网页与 media 文件夹保存在一起。')
 await microtask()
 engine=new Engine(canvas,fail,{quality:wants,hour,climate:initial,adaptive:!q.has('quality')})
 const quick=!!globalThis.__akPreview&&!q.has('full')
 const [meta,groundData]=await Promise.all([value('district'),quick?null:file('walkway')])
 status(.038,'校准摄影轨迹')
 const tracks=await cameraTracks(meta)
 const heights=groundData?new Floor(meta,groundData):null
 walk=new Traveller(meta,tracks,engine.main,heights)
 walk.linked=!q.has('single')
 const chosen=q.get('route')
 if(chosen&&Object.hasOwn(tracks,chosen))walk.go(chosen)
 if(q.has('t'))walk.seek(limit(Number(q.get('t'))||0,0,walk.duration))
 const shot=q.has('view')&&meta.stills.find(r=>r[0]===Number(q.get('view')))
 if(shot)walk.visit(shot)
 if(q.has('pause'))walk.pause=true
 if(q.has('free'))walk.manual()
 map=new MapBook(meta,walk,{route:(k,j)=>transfer(()=>walk.go(k,j)),spot:p=>transfer(()=>walk.visit(p))})
 resize();weather()
 status(.082,'整理灯光和材质')
 let tex=0,geo=0
 const report=label=>status(.082+.504*tex+.348*geo,label)
 const lighting=engine.init(meta,(p,label)=>{tex=p;report(label)},quick)
 const blocks=()=>engine.world.start(engine.main.position,p=>{geo=p;report('装入街区模型')},quick)
 const exit3=quick&&!shot&&walk.routeID==='A'&&walk.t<=4
 if(quick){
  const geometry=exit3?engine.world.opening().then(()=>{geo=1;report('3 号出口已就绪')}).catch(blocks):blocks()
  await Promise.all([lighting,geometry])
 }else{await lighting;await blocks()}
 status(.958,'建立反射与阴影')
 await microtask()
 engine.render(walk,.016)
 if(halted)return
 status(1,'就绪')
 wire();openControl();$('hud').hidden=false;map.update()
 if(q.has('clean')){$('hud').classList.add('quiet');$('hud').inert=true;quiet=true}
 if(q.has('stats'))$('showInfo').click()
 $('loading').classList.add('done')
 setTimeout(()=>$('loading').hidden=true,820)
 last=performance.now();started=true
 if(!quick){requestAnimationFrame(frame);return}
 requestAnimationFrame(now=>{
  frame(now)
  if(halted)return
  const stream=async()=>{
   const status=$('districtStatus')
   status.textContent='街区加载中'
   const result=await Promise.allSettled([
    engine.animateCrowd(meta),
    file('walkway').then(data=>{walk.floor=new Floor(meta,data)}),
    engine.refine()
   ])
   status.textContent='AKIHABARA'
   engine.needsShadow=true
   engine.samples=0
   if(result.some(x=>x.status==='rejected'))toast('部分街区资源未能读取，可刷新重试。',5)
  }
  return stream().catch(fail)
 })
}
start().catch(fail)

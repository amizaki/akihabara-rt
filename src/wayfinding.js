import {sat} from './flow.js'
const titles=[
 '3 号出口 → 电器街 → 中央通','高架桥下 → Radio Center → 北口','日比谷线 → 友都八喜西入口','电器街口 → 人行天桥 → UDX',
 '背街 → 万世桥 → 神田川','中央口 → 筑波快线 → 巴士站','万世桥 → 1912 楼梯 → 旧站台','佐久间町 → 神田交流桥',
 '日比谷线 → 3 号出口 → 昭和通口','昭和通口 → 秋叶原公园 → 神田川','UDX → 明神坂 → 友都八喜北侧','TX A2 → 地下一层 → 友都八喜 A3',
 'UDX 二楼 → CHABARA → 日本百货店','昭和通检票口 → 换乘大厅 → 6 号站台','6 号站台 → 山手线 → 昭和通口','中央通 → 神田明神通 → 文化区',
 'Bellesalle → 电脑零件街 → 骏河屋','Alba → Dospara → 秩父电机','APA 酒店 → 电子零件街 → Marutsu','南庭 → 披萨店 → 电脑零件街',
 '松井大楼 → 地下食堂 → 电子零件街','中央通 → TAITO → Animate','中央通 → 食品与药妆卖场','唐吉诃德 → TSUKUMO → 咖啡馆',
 '咖啡馆 → 吧台 → 露台','UDX 西侧步道 → 秋叶广场 → 中央通','3 号出口 → 面包店 → 华夫饼','昭和通 → 北侧巷道 → 高架下',
 '南侧巷道 → 铁路拱桥 → 酒店','酒店 → 富士荞麦面 → 平河町','平河町 → 药店 → 秋叶原公园','日比谷线 → 1 号出口 → 昭和通东侧',
 '2 号出口 → 地下通道 → 3 号出口','咖喱屋 → 木栈道 → 小吃摊内侧'
]
export function fmt(t){
 const seconds=Math.max(0,Math.floor(t))
 return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
}
const routeTag=k=>k.length===1?k:String(k)
function line(ctx,points,closed){
 if(!points?.length)return
 ctx.moveTo(points[0][0],points[0][1])
 for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1])
 if(closed)ctx.closePath()
}
function makeMap(meta){
 const map=meta.atlas,paths={}
 for(const k of ['building','tall','road','river','train','station'])paths[k]=new Path2D()
 for(const [h,p]of map.buildings)line(h>2?paths.tall:paths.building,p,true)
 for(const section of map.street)for(const p of section)line(paths.road,p,true)
 for(const p of map.guide)line(paths.train,p,false)
 line(paths.river,map.river,true)
 return paths
}
function dot(ctx,x,y,r,color){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
}
function here(route,t){
 let result=route.index[0][1]
 for(const [f,label]of route.index)if(f-1<=24*t+.03)result=label
 return result
}
export function bookmark(route,t){return here(route,t).replace(/\s+/g,' ')}
export class MapBook{
 constructor(meta,traveller,callbacks){
  this.meta=meta;this.traveller=traveller;this.hooks=callbacks
  this.mini=document.querySelector('#miniMap')
  this.canvas=document.querySelector('#map')
  this.shapes=makeMap(meta)
  this.search=document.querySelector('#query')
  this.detail=document.querySelector('#stations')
  this.onRoute=true
  this.list=document.querySelector('#routeList')
  let entries=Object.values(traveller.routes)
  entries.forEach((r,i)=>r.title=titles[i]||r.road)
  this.names=entries
  const featured=[3,24,1,7,46,5,249,121,481,88,308,39,146,678,665,873,51]
  this.spots=[...meta.stills].sort((a,b)=>(featured.includes(a[0])?featured.indexOf(a[0]):1000+a[0])-(featured.includes(b[0])?featured.indexOf(b[0]):1000+b[0]))
  this.select=traveller.route
  this.scale=1
  this.search.addEventListener('input',()=>this.rows(true))
  document.querySelector('#routeTab').onclick=()=>this.switch(true)
  document.querySelector('#spotTab').onclick=()=>this.switch(false)
  document.querySelector('#choose').onclick=()=>this.openSelection()
  document.querySelector('#plus').onclick=()=>this.zoom(1.5)
  document.querySelector('#minus').onclick=()=>this.zoom(1/1.5)
  document.querySelector('#center').onclick=()=>this.fit()
  this.canvas.onwheel=e=>{e.preventDefault();this.zoom(Math.exp(-.0019*e.deltaY),e.offsetX,e.offsetY)}
  let drag=null
  this.canvas.onpointerdown=e=>{
   this.canvas.setPointerCapture(e.pointerId)
   drag=[e.offsetX,e.offsetY,this.x,this.y]
  }
  this.canvas.onpointermove=e=>{
   if(!drag)return
   this.x=drag[2]-(e.offsetX-drag[0])/this.scale
   this.y=drag[3]+(e.offsetY-drag[1])/this.scale
   this.big()
  }
  this.canvas.onpointerup=e=>{
   if(this.matches===0){drag=null;return}
   if(drag&&Math.hypot(drag[0]-e.offsetX,drag[1]-e.offsetY)<5){
    const x=this.x+(e.offsetX-this.canvas.clientWidth/2)/this.scale
    const y=this.y-(e.offsetY-this.canvas.clientHeight/2)/this.scale
    if(this.onRoute){
     let target=0,min=25/this.scale
     const path=this.select.path
     for(let i=0;i<path.length;i+=6){
      const d=Math.hypot(x-path[i],y-path[i+1])
      if(d<min){min=d;target=i/6+1}
     }
     if(target)this.openSelection(target)
    }else{
     let min=27/this.scale,spot=null
     for(const p of this.spots){
      const d=Math.hypot(x-p[1][0],y-p[1][1])
      if(d<min){min=d;spot=p}
     }
     if(spot){this.select=spot;this.search.value='';this.rows();this.drawDetails(false)}
    }
   }
   drag=null
  }
  this.canvas.onpointercancel=()=>{drag=null}
 }
 switch(route){
  this.onRoute=route
  this.search.value=''
  this.select=route?this.traveller.route:this.spots[0]
  for(const [k,b]of [['routeTab',route],['spotTab',!route]])document.getElementById(k).setAttribute('aria-pressed',String(b))
  this.rows()
 }
 rows(filter=false){
  const key=this.search.value.trim().toLowerCase()
  const items=(this.onRoute?this.names:this.spots).filter(p=>(this.onRoute?[p.id,p.title,p.road,...p.index.map(i=>i[1])]:[p[0],p[2]]).join(' ').toLowerCase().includes(key))
  document.getElementById('total').textContent=items.length+(this.onRoute?' 条路线':' 个机位')
  this.list.replaceChildren()
  this.matches=items.length
  if(!this.matches){
   document.getElementById('targetName').textContent='未找到地点'
   document.getElementById('distance').textContent='试试路线编号或地标名称'
   const msg=document.createElement('div');msg.className='noResult';msg.textContent='没有匹配项，请试试其他名称。';this.list.append(msg)
   document.getElementById('choose').disabled=true
   this.detail.replaceChildren()
   return
  }
  document.getElementById('choose').disabled=false
  if(!items.includes(this.select))this.select=items[0]
  const frag=document.createDocumentFragment()
  for(const item of items){
   const el=document.createElement('button');el.className='row';el.classList.toggle('selected',item===this.select)
   const id=document.createElement('span'),name=document.createElement('span'),title=document.createElement('b'),note=document.createElement('small')
   id.className='routeTag';name.className='name'
   id.textContent=this.onRoute?routeTag(item.id):String(item[0]).padStart(2,'0')
   title.textContent=this.onRoute?item.title:item[2].replace(/\s+/g,' ')
   note.textContent=this.onRoute?Math.round(item.length)+' m   ·   '+fmt(item.duration)+'   ·   '+item.index.length+' 站':this.heightLabel(item)
   name.append(title,note);el.append(id,name)
   el.onclick=()=>{
    this.select=item
    this.list.querySelector('.selected')?.classList.remove('selected');el.classList.add('selected')
    this.drawDetails(true)
   }
   el.ondblclick=()=>this.openSelection()
   frag.append(el)
  }
  this.list.append(frag)
  const active=this.list.querySelector('.selected')
  if(active)this.list.scrollTop=filter?0:active.offsetTop-this.list.offsetTop-6
  this.drawDetails(true)
 }
 heightLabel(item){
  const [x,y,z]=item[1]
  return (z>22?'俯瞰':z<-.45?'地下':z>3.2?'高处':'街区')+'   ·   '+z.toFixed(1)+' m   ·   '+Math.round(item[1][6])+' mm'
 }
 drawDetails(zoom){
  const p=this.select
  document.getElementById('targetName').textContent=this.onRoute?this.select.id+'   '+p.title:p[2].replace(/\s+/g,' ')
  document.getElementById('distance').textContent=this.onRoute?Math.round(p.length)+' m  ·  '+fmt(p.duration)+'  ·  点选站点或地图上的路线出发':this.heightLabel(p)
  document.getElementById('choose').lastChild.textContent=this.onRoute?'开始游览':'前往机位'
  this.detail.replaceChildren()
  if(this.onRoute){
   for(const [frame,name]of p.index){
    const el=document.createElement('button');el.textContent=name.replace(/\s+/g,' ');el.title=fmt((frame-1)/24)
    el.onclick=()=>this.openSelection(frame);this.detail.append(el)
   }
  }
  if(zoom)this.fit();else this.big()
 }
 openSelection(frame=1){
  if(!this.select||this.matches===0)return
  if(this.onRoute)this.hooks.route(this.select.id,Math.max(0,frame-1))
  else this.hooks.spot(this.select)
 }
 fit(){
  let points=this.onRoute?this.select.xy:[this.select[1]]
  const xx=points.map(p=>p[0]),yy=points.map(p=>p[1])
  const x0=Math.min(...xx),y0=Math.min(...yy),x1=Math.max(...xx),y1=Math.max(...yy)
  const note=document.querySelector('.mapDetails').offsetHeight
  const w=this.canvas.clientWidth,h=this.canvas.clientHeight-note-27
  this.scale=Math.max(.28,Math.min(this.onRoute?6:2.6,(w-90)/(x1-x0+20),(h-40)/(y1-y0+12)))
  this.x=(x0+x1)/2;this.y=(y0+y1)/2-(note+16)/(2*this.scale)
  this.big()
 }
 zoom(g,x=this.canvas.clientWidth/2,y=this.canvas.clientHeight/2){
  let a=this.scale
  this.scale=Math.max(.27,Math.min(16.,a*g))
  this.x+=(x-this.canvas.clientWidth/2)*(1/a-1/this.scale)
  this.y-=(y-this.canvas.clientHeight/2)*(1/a-1/this.scale)
  this.big()
 }
 big(){this.draw(this.canvas,this.x,this.y,this.scale,this.onRoute?this.select:null,false)}
 update(){
  const p=this.traveller.pose
  this.draw(this.mini,p[0],p[1],this.mini.clientWidth/129,this.traveller.route,true)
 }
 draw(canvas,x,y,s,route,mini){
  let w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h||!s)return
  const ctx=canvas.getContext('2d'),k=Math.min(devicePixelRatio||1,2)
  if(canvas.width!==Math.round(w*k)||canvas.height!==Math.round(h*k)){
   canvas.width=Math.round(w*k);canvas.height=Math.round(h*k)
  }
  const xx=w*.5-x*s,yy=h*.5+y*s
  ctx.setTransform(k,0,0,k,0,0);ctx.fillStyle='#202d35';ctx.fillRect(0,0,w,h)
  ctx.save();ctx.translate(xx,yy);ctx.scale(s,-s)
  const shapes=this.shapes
  for(const [p,c]of [['road','#475761'],['river','#245370'],['building','#2d404b'],['tall','#334956']]){
   ctx.fillStyle=c;ctx.fill(shapes[p],'evenodd')
  }
  ctx.lineWidth=.73/s;ctx.strokeStyle='#1d303a';ctx.stroke(shapes.building);ctx.stroke(shapes.tall)
  ctx.strokeStyle='#526874';ctx.lineWidth=Math.min(5.,Math.max(1.6,1./s));ctx.stroke(shapes.train)
  ctx.strokeStyle='#293a44';ctx.lineWidth=Math.min(2.,Math.max(.82,.6/s));ctx.stroke(shapes.train)
  ctx.restore()
  ctx.lineJoin='round';ctx.lineCap='round'
  const px=q=>xx+q[0]*s,py=q=>yy-q[1]*s
  if(route){
   const trace=new Path2D()
   line(trace,route.xy.map(q=>[px(q),py(q)]),false)
   ctx.strokeStyle='#372c13';ctx.lineWidth=mini?4.3:7;ctx.stroke(trace)
   ctx.strokeStyle='#ffd357';ctx.lineWidth=mini?2.45:3.98;ctx.stroke(trace)
   if(!mini)for(const [frame]of route.index){
    const i=(frame-1)*6,q=route.path.subarray(i,i+2)
    dot(ctx,px(q),py(q),4.9,'#212c32');dot(ctx,px(q),py(q),3.4,'#ffd556')
   }
  }else for(const spot of this.spots){
   const q=spot[1];dot(ctx,px(q),py(q),2.2,'#75caccbb')
  }
  if(!mini){
   const labels=[]
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='500 12px "PingFang SC", sans-serif'
   for(const q of this.meta.atlas.stations){
    if(q[3]>s*1.85+.68)continue
    const a=px(q),b=py(q)-14,text=q[2]
    if(a<8||a>w-8||b<6||b>h-6)continue
    if(labels.some(p=>Math.abs(a-p[0])<72&&Math.abs(b-p[1])<18))continue
    labels.push([a,b])
    ctx.lineWidth=3.5;ctx.strokeStyle='#1a2832';ctx.fillStyle='#d4e4ec'
    ctx.strokeText(text,a,b);ctx.fillText(text,a,b)
   }
   const q=route?route.xy[0]:this.select[1]
   dot(ctx,px(q),py(q),9,'#141f24');dot(ctx,px(q),py(q),6.8,'#fff4c2');dot(ctx,px(q),py(q),3.5,'#c68023')
  }
  const v=this.traveller.pose
  ctx.save()
  ctx.translate(px(v),py(v));ctx.rotate(-v[5])
  const fill=ctx.createRadialGradient(0,0,0,0,0,34);fill.addColorStop(0,'#76e4ffbd');fill.addColorStop(1,'#83e7ff00')
  ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,34,-2.22,-.92);ctx.fill()
  ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,6);ctx.lineTo(0,4);ctx.lineTo(-6,6);ctx.closePath()
  ctx.strokeStyle='#162a32';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#edfafa';ctx.fill()
  ctx.restore()
 }
}

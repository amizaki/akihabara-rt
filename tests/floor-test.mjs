import {user as m,floor as f,tracks}from'./test-support.mjs'
for(let t of ['G','H']){
 const path=tracks[t].path
 let arr=[]
 for(let i=0;i<path.length;i+=6){
  const [x,y,z]=path.slice(i,i+3)
  let h=f.step(x,y,z-1.637)
  if(!Number.isFinite(h)){
   const b=(a,b)=>f.sample(a,b,z-1.637,.33)
   arr.push([i/6,x,y,z-1.637,b(x,y),b(x-.185,y),b(x+.185,y),b(x,y-.185),b(x,y+.185)].map(q=>Math.round(q*1e3)/1e3))
  }
 }
 console.log(t,arr.length,arr.filter((v,i)=>i%50===0||i===arr.length-1).map(row=>row.join(' ')))
}

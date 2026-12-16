// Local package reader for data/geometry unit tests. Does not start a server.
import fs from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dirname,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
export const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
export const media=root+'/media'
await import(pathToFileURL(media+'/index.js').href)
const seen=new Map(),expected=new Map(globalThis.__akIndex.geo.map(row=>[row[0],row]))
globalThis.document={createElement(){return {remove(){}}},head:{appendChild(tag){
 const key=tag.src.slice(6,-3),path=media+'/'+key+'.js'
 try{
  const source=fs.readFileSync(path,'utf8')
  const prefix='globalThis.__akData("'+key+'","'
  assert.ok(source.startsWith(prefix)&&source.endsWith('");'))
  const data=source.slice(prefix.length,-3)
  if(expected.has(key)){
   const row=expected.get(key)
   assert.equal(source.length,row[3])
   const raw=Buffer.from(data,'base64')
   assert.equal(createHash('sha256').update(raw).digest('hex').slice(0,12),row[4])
  }
  seen.set(key,source.length)
  globalThis.__akData(key,data)
 }catch(e){console.error(e);tag.onerror(e)}
}}}
if(!Uint8Array.fromBase64)Uint8Array.fromBase64=s=>new Uint8Array(Buffer.from(s,'base64'))
export const io=await import('../src/io.js')
export const meta=await io.value('district'),tracks=await io.cameraTracks(meta)
export const flow=await import('../src/flow.js'),T=await import('three')
export const floor=new flow.Floor(meta,await io.file('walkway'))
export const cam=new T.PerspectiveCamera(55.,1.86,.055,1632)
export const user=new flow.Traveller(meta,tracks,cam,floor)
export const bytes=()=>Array.from(seen.values()).reduce((a,b)=>a+b,0)
export function storeResult(name,object){
 const json=JSON.stringify(object)
 assert.ok(/^[\w.-]+$/.test(name)&&json.length<30000000)
 fs.mkdirSync(root+'/.test-results',{recursive:true})
 fs.writeFileSync(root+'/.test-results/'+name+'.json',json)
}

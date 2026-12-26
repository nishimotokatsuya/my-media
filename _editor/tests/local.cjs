const {Miniflare,convertV4MiniflareOptions}=require('miniflare')
const {readFileSync}=require('node:fs')
const {randomBytes}=require('node:crypto')
const {resolve}=require('node:path')
async function local(){
  const key=randomBytes(32).toString('hex')
  const mf=new Miniflare(convertV4MiniflareOptions({
    cf:false, modules:true, scriptPath:resolve('.build/compiled/worker.js'), compatibilityDate:'2026-11-01',
    d1Databases:['DB'],bindings:{ADMIN_KEY:key},host:'127.0.0.1',port:0
  }))
  try{
    const db=await mf.getD1Database('DB')
    const init=async()=>{await db.exec(readFileSync('.build/init.sql','utf8').replace(/\n/g,' ').replace(/;\s*(?=(?:CREATE|INSERT))/g,';\n'))}
    await init()
    const origin=(await mf.ready).origin
    return {mf,db,origin,init,key}
  }catch(e){await mf.dispose();throw e}
}
module.exports=local

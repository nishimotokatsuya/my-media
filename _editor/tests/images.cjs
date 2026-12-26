const assert=require('node:assert/strict')
const sharp=require('sharp')
const {randomBytes}=require('node:crypto')
const local=require('./local.cjs')

async function test(){
  const {origin,mf,key,db}=await local()
  try{
    const {picture}=await import('../validate.mjs')
    const canvas=w=>sharp({create:{width:w,height:10,channels:4,background:'#00669980'}})
    for(const [type,build] of [
      ['image/jpeg',w=>canvas(w).jpeg({progressive:true})],
      ['image/webp',w=>canvas(w).webp()],
      ['image/webp',w=>canvas(w).webp({lossless:true})]
    ]){
      const file=async w=>new Blob([await build(w).toBuffer()],{type})
      const valid=await file(1600)
      assert.equal((await picture(valid))[0],type)
      await assert.rejects(picture(await file(1601)),/1,600/)
      await assert.rejects(picture(valid.slice(0,-4,type)),/形式/)
      await assert.rejects(picture(valid.slice(0,valid.size,type==='image/webp'?'image/jpeg':'image/webp')),/形式/)
    }
    const image=await sharp(randomBytes(880*880*3),{raw:{width:880,height:880,channels:3}})
      .jpeg({quality:87}).toBuffer()
    const headers={Origin:origin,'X-Scope-Editor':'1'}
    const login=await fetch(origin+'/admin/login',{method:'POST',body:key,headers})
    headers.Cookie=login.headers.get('Set-Cookie').split(';')[0]
    const {doc}=await (await fetch(origin+'/admin/edit/button-support',{headers})).json()
    const form=new FormData()
    for(let i=1;i<=8;i++){
      const id=String(i).repeat(32)
      doc.blocks.push({type:'image',alt:'表示テスト',caption:'',id})
      form.set(id,new Blob([image],{type:'image/jpeg'}),'photo.jpg')
    }
    doc.cover='5'.repeat(32)
    form.set('entry',JSON.stringify({reviewed:true,doc,slug:'button-support',version:1,action:'publish'}))
    const save=await fetch(origin+'/admin/save',{method:'POST',headers,body:form})
    assert.equal(save.status,200,await save.text())
    const page=await (await fetch(origin+'/button-support.html')).text()
    assert.ok(page.includes('property="og:image" content="https://ryouikuscope.com/media/'+doc.cover+'"'))
    assert.ok(!page.includes('property="article:published_time"'),'No invented date for an imported article')
    for(let i=1;i<=8;i++){
      const read=await fetch(origin+'/media/'+String(i).repeat(32))
      assert.equal(read.status,200)
      assert.ok(image.equals(Buffer.from(await read.arrayBuffer())))
    }
    const unused='f'.repeat(32)
    await db.prepare("INSERT INTO media VALUES (?,'button-support','image/jpeg',?)")
      .bind(unused,image.toString('base64')).run()
    const removed=doc.blocks.pop().id
    const saveAgain=async (version,action,removeImages)=>{
      const body=new FormData()
      body.set('entry',JSON.stringify({reviewed:true,doc,slug:'button-support',version,action,removeImages}))
      return (await fetch(origin+'/admin/save',{method:'POST',headers,body})).status
    }
    const read=async id=>(await db.prepare('SELECT id FROM media WHERE id=?').bind(id).first())?.id
    assert.equal(await saveAgain(2,'draft',[removed]),409,'Still in the public copy')
    assert.equal(await saveAgain(2,'draft'),200)
    assert.equal(await read(removed),removed)
    for(const ids of [undefined,[],[unused],[removed,removed],[removed,unused]]){
      assert.equal(await saveAgain(3,'publish',ids),409)
      assert.equal(await read(removed),removed)
    }
    assert.equal(await saveAgain(3,'publish',[removed]),200)
    assert.equal(await read(removed),undefined)
    assert.equal(await read(unused),unused,'Preserve unrelated stored images')
    assert.equal(await read(doc.cover),doc.cover)
    console.log('JPEG/WebP dimensions, 8 uploads, retained published files and exact removal confirmation passed.')
  }finally{await mf.dispose()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

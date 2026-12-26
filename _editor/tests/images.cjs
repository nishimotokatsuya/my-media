const assert=require('node:assert/strict')
const sharp=require('sharp')
const {randomBytes}=require('node:crypto')
const local=require('./local.cjs')

async function test(){
  const {origin,mf,key}=await local()
  try{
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
    form.set('entry',JSON.stringify({doc,slug:'button-support',version:1,action:'publish'}))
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
    console.log('Eight JPEGs saved and retrieved with matching bytes.')
  }finally{await mf.dispose()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

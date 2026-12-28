// These tests operate exclusively on a new, in-memory local database.
const assert=require('node:assert/strict')
const local=require('./local.cjs')
async function test(){
  const {mf,origin,key}=await local()
  try{
    const common={Origin:origin,'X-Scope-Editor':'1'}
    const request=(path,options={})=>fetch(origin+'/admin/'+path,options)
    const post=(path,body,headers)=>request(path,{method:'POST',body,headers})
    assert.equal((await request('list')).status,401)
    assert.equal((await post('login','wrong',common)).status,401)
    const login=await post('login',key,common)
    assert.equal(login.status,200)
    const header=login.headers.get('Set-Cookie')
    assert.match(header,/Secure; HttpOnly; SameSite=Strict/)
    const headers={...common,Cookie:header.split(';')[0]}
    assert.equal((await post('logout','',{...headers,Origin:'https://example.invalid'})).status,403)
    const read=async()=>await (await request('edit/button-support',{headers})).json()
    const initial=await read()
    const send=(doc,version,attachment)=>{
      const form=new FormData()
      form.set('entry',JSON.stringify({reviewed:true,slug:initial.slug,version,doc,action:'publish'}))
      if(attachment)form.set(attachment.id,attachment.file,'sample')
      return post('save',form,headers)
    }
    const {doc,version}=initial
    assert.equal((await send({...doc,areas:[]},version)).status,400)
    const id='b'.repeat(32)
    const image={type:'image',id,alt:'掲載例',caption:''}
    const withImage={...doc,blocks:[...doc.blocks,image]}
    const notAnImage=new Blob(['not an image file'],{type:'image/webp'})
    assert.equal((await send(withImage,version,{id,file:notAnImage})).status,400)
    assert.equal((await send(withImage,version)).status,400)
    assert.equal((await read()).version,version)
    const update=await Promise.all(['一つ目','二つ目'].map(title=>send({...doc,title},version)))
    assert.deepEqual(update.map(r=>r.status).sort(),[200,409])
    assert.equal((await read()).version,version+1)
    const snap=await read()
    assert.equal((await send(doc,version)).status,409)
    assert.equal((await read()).doc.title,snap.doc.title)
    assert.equal((await post('logout','',headers)).status,200)
    assert.equal((await request('list',{headers})).status,401)
    console.log('Authentication, privacy, validation and simultaneous edit tests passed.')
  }finally{await mf.dispose()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

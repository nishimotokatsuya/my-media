// Run on the isolated database created by tests/local.cjs only.
const assert=require('node:assert/strict')
const local=require('./local.cjs')
async function test(){
  const {origin,mf,key,db}=await local()
  try{
    const get=path=>fetch(origin+path)
    const headers={Origin:origin,'X-Scope-Editor':'1'}
    const post=(path,body)=>fetch(origin+'/admin/'+path,{method:'POST',headers,body})
    const list=async()=>await (await fetch(origin+'/admin/list',{headers})).json()
    assert.equal((await get('/admin/list')).status,401)
    const login=await post('login',key)
    assert.equal(login.status,200)
    headers.Cookie=login.headers.get('Set-Cookie').split(';')[0]
    const initial=await list()
    assert.equal(initial.counts,true)
    assert.equal(initial.articles.length,1)
    const legacy=initial.articles[0]
    assert.equal(legacy.slug,'button-support')
    assert.equal(legacy.web+legacy.search,0)
    assert.ok(legacy.areas.length>0)
    assert.ok(!('draft' in legacy || 'published' in legacy || 'listing' in legacy))
    const slug='post-1234567890abcd123456',path='/'+slug+'.html'
    const topic=initial.topics[0]
    const doc={title:'仮題',headline:'',summary:'',areas:[],keywords:[],related:[],blocks:[{type:'paragraph',text:''}]}
    let version=0
    const save=async(action,status=200)=>{
      const form=new FormData()
      form.set('entry',JSON.stringify({reviewed:true,slug,doc,version,action}))
      const res=await post('save',form)
      const result=await res.json()
      assert.equal(res.status,status,JSON.stringify(result))
      if(status===200)version=result.version
    }
    const preview=await post('preview',JSON.stringify({slug,doc:{...doc,title:'下書きの確認'}}))
    assert.equal(preview.status,200)
    assert.match((await preview.json()).html,/下書きの確認/)
    const publicList=async()=>await (await get('/articles.json')).json()
    const current=async()=>(await list()).articles.find(r=>r.slug===slug)
    const map=async()=>await (await get('/sitemap.xml')).text()
    await save('draft')
    assert.equal((await current()).live,0)
    assert.equal((await get(path)).status,404)
    assert.equal((await publicList()).length,1)
    assert.ok(!(await map()).includes(path))
    await save('publish',400)
    doc.headline='見出し'
    doc.summary='短い説明'
    doc.blocks[0].text='テストの文章'
    doc.areas=[topic?.area||'健康・生活']
    doc.title=topic?.title||'正式タイトル'
    await save('publish')
    const index=async()=>(await publicList()).find(a=>a.url===path)
    assert.equal((await index()).aliases,undefined)
    assert.ok((await map()).includes(path))
    doc.topic='invalid'
    await save('draft',400)
    delete doc.topic
    if(topic){
      doc.topic=topic.id
      const area=doc.areas[0]
      doc.areas=[area==='健康・生活'?'認知・行動':'健康・生活']
      await save('publish',400)
      doc.areas=[area]
      doc.title='編集後に題名を変更'
      await save('draft')
      assert.equal((await index()).aliases,undefined)
      await save('publish')
      assert.ok((await index()).aliases)
      assert.equal((await index()).topic,undefined)
      delete doc.topic
      await save('draft')
      assert.ok((await index()).aliases)
      await save('publish')
      assert.equal((await index()).aliases,undefined)
    }
    const nav=(site,extra={})=>mf.dispatchFetch(origin+path,{headers:{
      'Sec-Fetch-Mode':'navigate','Sec-Fetch-Dest':'document','Sec-Fetch-Site':site,...extra}})
    await nav('none')
    await nav('cross-site')
    await nav('same-origin',{Referer:origin+'/'})
    await nav('same-origin')
    await nav('none',{'Sec-Purpose':'prefetch'})
    for(let i=0;i<30;i++){
      const a=await current()
      if(a.web===2&&a.search===1)break
      await new Promise(r=>setTimeout(r,20))
    }
    const stat=await current()
    assert.equal(stat.web,2)
    assert.equal(stat.search,1)
    for(const url of ['/articles.json','/articles.json?order=popular']){
      for(const item of await (await get(url)).json())
        for(const field of ['web','search','web_opens','search_opens','topic','draft'])assert.ok(!(field in item))
    }
    const visible=doc.title
    doc.title='下書きだけの題名'
    await save('draft')
    const changed=await current()
    assert.equal(changed.dirty,1)
    assert.equal(changed.liveTitle,visible)
    assert.equal(changed.title,doc.title)
    assert.equal((await index()).title,visible)
    const cards=await (await get('/articles.json?order=popular')).json()
    assert.equal(cards.find(a=>a.url===path).title,visible)
    assert.ok(!cards.some(a=>a.title===doc.title))
    await save('unpublish')
    assert.ok(!(await map()).includes(path))
    assert.equal((await get(path)).status,404)
    assert.equal(await index(),undefined)
    assert.equal((await current()).search,1)
    await db.prepare('ALTER TABLE article_opens RENAME TO offline_counts').run()
    const fallback=await list()
    assert.equal(fallback.counts,false)
    assert.equal(fallback.articles.length,2)
    assert.equal(fallback.articles[0].web,undefined)
    await save('draft')
    console.log('Dashboard, topic selection, draft isolation, navigation counts, unpublishing and fallback passed.')
  }finally{await mf.dispose()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

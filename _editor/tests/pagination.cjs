// Synthetic records only, on a new local D1. No production bindings.
const assert=require('node:assert/strict')
const local=require('./local.cjs')
async function test(){
  const {origin,db,mf,key}=await local()
  try{
    const headers={Origin:origin,'X-Scope-Editor':'1'}
    const post=(path,body)=>fetch(origin+'/admin/'+path,{method:'POST',headers,body})
    assert.equal((await post('list','{}')).status,401)
    headers.Cookie=(await post('login',key)).headers.get('Set-Cookie').split(';')[0]
    const list=async params=>{
      const r=await post('list',JSON.stringify({includeTopics:false,...params}))
      assert.equal(r.status,200)
      return r.json()
    }
    const first=await list({includeTopics:true})
    const theme=first.topics[0]
    assert.equal(first.overview.total,0)
    assert.equal(first.matched,1)
    const id=n=>'post-'+String(n).padStart(20,'0')
    const record=n=>{
      const title=n===1?'ぺぐ ＡＢＣ':'一覧試験'+n
      const draft={title,areas:['健康・生活'],topic:n===1?theme?.id:undefined}
      return db.prepare('INSERT INTO entries (slug,version,draft,published,dirty,updated) VALUES (?,1,?,?,?,?)')
        .bind(id(n),JSON.stringify(draft),n%2?JSON.stringify({...draft,title:'公開版'+n}):null,1,n)
    }
    for(let n=1;n<500;n+=50)await db.batch(Array.from({length:Math.min(50,500-n)},(_,i)=>record(n+i)))
    const seen=new Set()
    for(let page=1;page<=25;page++){
      const r=await list({page})
      assert.equal(r.matched,500)
      assert.equal(r.overview.total,499)
      assert.equal(r.overview.live,250)
      assert.equal(r.page,page)
      assert.equal(r.articles.length,20)
      assert.equal(r.topics,undefined)
      for(const a of r.articles)seen.add(a.slug)
    }
    assert.equal(seen.size,500)
    assert.equal((await list({page:26})).page,25)
    await record(500).run()
    const last=await list({page:26})
    assert.equal(last.overview.total,500)
    assert.equal(last.matched,501)
    assert.equal(last.articles.length,1)
    assert.equal(last.articles[0].slug,id(1))
    assert.equal((await list({mode:'changed'})).matched,250)
    assert.equal((await list({mode:'draft',area:'健康・生活'})).matched,250)
    const filtered=await list({mode:'original'})
    assert.equal(filtered.matched,1)
    assert.deepEqual(filtered.overview,{total:500,live:250})
    assert.equal((await list({mode:'live',q:'公開版1',area:'運動・感覚'})).matched,0)
    assert.equal((await list({q:'ペグabc'})).articles[0].slug,id(1))
    assert.equal((await list({q:id(488)})).matched,1)
    assert.equal((await list({q:'公開版１',duplicateOf:id(2)})).duplicate,true)
    assert.equal((await list({q:'公開版１',duplicateOf:id(1)})).duplicate,false)
    if(theme){
      assert.equal((await list({topic:theme.id})).matched,1)
      assert.equal((await list({topic:'none'})).matched,500)
    }
    await db.prepare('INSERT INTO article_opens VALUES (?,2,4)').bind(id(1)).run()
    assert.equal((await list({sort:'popular'})).articles[0].slug,id(1))
    for(const p of [{page:-1},{page:2.5},{area:'unknown'},{mode:'unknown'},{sort:'none'}])
      assert.equal((await post('list',JSON.stringify(p))).status,400)
    console.log('500 rows / 25 pages, 501 rows / 26 pages, title, topic, filters and counts passed.')
  }finally{await mf.dispose()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

// Keep compact keyword search equivalent to the public listing and never use
// a stale response after a change. Test only against the isolated D1 fixture.
const assert=require('node:assert/strict')
const local=require('./local.cjs')
async function test(){
  const {origin,mf,db}=await local()
  try{
    const url=origin+'/articles.json?view=search'
    const read=tag=>fetch(url,{headers:tag?{'If-None-Match':tag}:{}})
    const first=await read()
    const tag=first.headers.get('ETag')
    assert.ok(tag)
    assert.equal(first.status,200)
    assert.match(first.headers.get('cache-control'),/no-store/)
    const [a]=await (await fetch(origin+'/articles.json')).json()
    assert.deepEqual(await first.json(),[[a.url,a.title,a.headline,a.summary,a.body,[...a.keywords,...a.related]]])
    const domainCards=async()=>await (await fetch(origin+'/articles.json?order=popular')).json()
    const [card]=await domainCards()
    assert.equal(card.title,a.title)
    assert.equal(card.headline,a.headline)
    assert.deepEqual(card.areas,a.areas)
    assert.deepEqual(Object.keys(card).sort(),['areas','headline','summary','title','url'])
    const same=await read(tag)
    assert.equal(same.status,304)
    assert.equal((await same.arrayBuffer()).byteLength,0)
    const article=" WHERE slug='button-support'"
    await db.prepare("UPDATE entries SET draft=json_set(draft,'$.title','未公開の見出し')"+article).run()
    assert.equal((await read(tag)).status,304)
    // Same timestamp and row count. The published representation changed.
    await db.prepare("UPDATE entries SET listing=json_set(listing,'$.summary','変更済み')"+article).run()
    const changed=await read(tag)
    assert.equal(changed.status,200)
    const newTag=changed.headers.get('ETag')
    assert.notEqual(newTag,tag)
    const body=await changed.text()
    assert.match(body,/変更済み/)
    assert.doesNotMatch(body,/未公開の見出し/)
    await db.prepare("UPDATE entries SET listing=NULL,published=NULL"+article).run()
    assert.deepEqual(await domainCards(),[])
    const empty=await read(newTag)
    assert.equal(empty.status,200)
    assert.deepEqual(await empty.json(),[])
    // Same keyword score and update time: the stable URL is the tie breaker.
    for(const id of [3,1,2]){
      const slug='post-'+String(id).padStart(20,'0')
      const row={...a,url:'/'+slug+'.html',title:'試験 '+id}
      await db.prepare('INSERT INTO entries VALUES (?,1,?,?,?,0,?)')
        .bind(slug,'{}','{}',JSON.stringify(row),id===2?2:1).run()
    }
    const results=await read()
    assert.deepEqual((await results.json()).map(a=>a[1]),['試験 2','試験 1','試験 3'])
    await db.prepare("UPDATE entries SET updated=3 WHERE slug='post-00000000000000000003'").run()
    const reordered=await read(results.headers.get('ETag'))
    assert.equal(reordered.status,200)
    assert.deepEqual((await reordered.json()).map(a=>a[1]),['試験 3','試験 2','試験 1'])
    console.log('Compact index, repeat, draft-only, update and withdrawal tests passed.')
  }finally{await mf.dispose()}
}
test().catch(err=>{console.error(err);process.exitCode=1})

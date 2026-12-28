// Local Worker only. Never send a candidate, test login or example to a deployed service.
const assert=require('node:assert/strict')
const local=require('./local.cjs')
async function test(){
  const {mf,origin,key}=await local()
  try{
    const get=p=>fetch(origin+p)
    const headers={Origin:origin,'X-Scope-Editor':'1'}
    const post=(path,body)=>fetch(origin+'/admin/'+path,{method:'POST',headers,body})
    const admin=async p=>(await fetch(origin+'/admin/'+p,{headers})).json()
    assert.equal((await get('/admin/candidates')).status,401)
    const res=await post('login',key)
    headers.Cookie=res.headers.get('Set-Cookie').split(';')[0]
    const list=await admin('candidates'),summary=await admin('list')
    assert.equal(summary.candidateCount,list.length)
    assert.equal(summary.overview.total,0)
    const slug='post-'+'d'.repeat(20)
    const item=list[0]||{age:'2～5歳',areas:['健康・生活'],keywords:['確認用']}
    const {age,areas,reference}=item
    const doc={age,areas,reference,title:'非公開の試験タイトル',headline:'試験見出し',summary:'試験用の概要',
      related:item.keywords,keywords:[],blocks:[{type:'paragraph',text:'試験用文字列'}]}
    const save=(action,version,d=doc,reviewed=false,id=slug)=>{
      const form=new FormData()
      form.set('entry',JSON.stringify({action,version,doc:d,slug:id,reviewed}))
      return post('save',form)
    }
    assert.equal((await save('draft',0,{...doc,age:'対象外'})).status,400)
    assert.equal((await save('draft',0)).status,200)
    assert.equal((await get('/'+slug+'.html')).status,404)
    for(const path of ['/articles.json','/articles.json?view=search','/articles.json?order=popular','/sitemap.xml'])
      assert.ok(!(await (await get(path)).text()).includes(slug))
    if(list.length){
      assert.equal((await admin('candidates'))[0].slug,slug)
      assert.equal((await save('draft',0,doc,false,'post-'+'c'.repeat(20))).status,409)
      assert.equal((await save('draft',1,{...doc,reference:undefined})).status,409)
      assert.equal((await save('publish',1,{...doc,age:''},true)).status,400)
      const filtered=await (await post('list',JSON.stringify({q:reference}))).json()
      assert.equal(filtered.matched,1)
      assert.equal(filtered.articles[0].slug,slug)
      assert.equal((await admin('edit/'+slug)).doc.related.length,10)
    }
    assert.equal((await save('publish',1)).status,400)
    const saved=await save('publish',1,doc,true)
    assert.equal(saved.status,200)
    assert.ok((await saved.json()).reviewedAt>0)
    assert.ok((await (await get('/'+slug+'.html')).text()).includes(age))
    const results=await (await get('/articles.json?view=search')).json()
    assert.equal(results.find(r=>r[0]==='/'+slug+'.html')[8],age)
    const byArea=await (await get('/articles.json?order=popular')).json()
    const card=byArea.find(a=>a.url==='/'+slug+'.html')
    assert.equal(card.title,doc.title)
    assert.equal(card.age,age)
    assert.equal(card.headline,doc.headline)
    assert.deepEqual(card.areas,areas)
    assert.deepEqual(Object.keys(card).sort(),['age','areas','headline','summary','title','url'])
    assert.doesNotMatch(JSON.stringify(results),/RS-\d{3}|reviewedAt/)
    assert.equal((await save('draft',2,{...doc,title:'変更は未承認'})).status,200)
    assert.doesNotMatch(await (await get('/articles.json')).text(),/変更は未承認/)
    assert.equal((await save('unpublish',3)).status,200)
    assert.equal((await get('/'+slug+'.html')).status,404)
    assert.ok(!(await (await get('/articles.json?view=search')).text()).includes(slug))
    console.log('Candidate visibility, publication checks, age and withdrawal passed. Catalogue size:',list.length)
  }finally{await mf.dispose()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

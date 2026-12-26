// Public search, editor safeguards and crawlable metadata, with a fresh local D1.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const local=require('./local.cjs')
const {existsSync,readFileSync}=require('node:fs')

async function test(){
  const {compileDictionary,enrich}=await import('../dictionary.mjs')
  const {validate}=await import('../validate.mjs')
  const header='キーワードID,記事仮番号,記事タイトル,主領域,関連領域,検索キーワード,キーワードの種類,関連度,検索時の注意点'
  const input=[header,'k1,t1,題,健康・生活,,ことば,類義語,B,"改行\n読点,あり"',
    'k2,t1,題,健康・生活,,コト バ,類義語,A,','k3,t1,題,健康・生活,,間接,関連語,C,',
    'k4,t2,別の記事,運動・感覚,,ことば,関連語,B,'].join('\r\n')
  const sample=compileDictionary('\uFEFF'+input)
  assert.deepEqual(sample.stats,{rows:4,articles:2,A:1,B:1,C:1})
  assert.throws(()=>compileDictionary(input.replace('k4,t2,別の記事','k4,t1,別の記事')))
  const bank=new Map(sample.entries)
  const item={title:'題',headline:'見出し',keywords:[],related:[],areas:['健康・生活']}
  assert.equal(enrich(item,bank).aliases,undefined)
  assert.deepEqual(enrich(item,bank,'t1').aliases,{A:['コトバ'],B:[]})
  assert.equal(enrich({...item,areas:['運動・感覚']},bank,'t1').aliases,undefined)
  assert.deepEqual(enrich({...item,related:['ことば']},bank,'t1').aliases.A,[])
  assert.deepEqual(enrich({...item,title:'題外'},bank,'t1').aliases.A,['コトバ'])
  const doc=validate({...item,keywords:['連携','あい','アイ','ABC','ＡＢＣ'],related:['あ い','別'],summary:'説明',
    blocks:[{type:'paragraph',text:'試験'}]},false,true)
  assert.deepEqual(doc.keywords,['連携','あい','ABC'])
  assert.deepEqual(doc.related,['別'])
  assert.throws(()=>validate({...doc,blocks:[{type:'heading',text:'題のみ'}]},false,true))
  const {mf,origin,db,key}=await local()
  let browser
  try{
    const get=path=>fetch(origin+path)
    const root='https://ryouikuscope.com/'
    const sitemap=async()=>await (await get('/sitemap.xml')).text()
    const sites=await sitemap()
    assert.ok(sites.includes('<loc>'+root+'</loc>')&&sites.includes('<loc>'+root+'button-support.html</loc>'))
    assert.equal((sites.match(/<loc>/g)||[]).length,2)
    assert.doesNotMatch(sites,/admin|articles\.json|index\.html|#q=|localhost/)
    assert.match((await get('/sitemap.xml')).headers.get('Content-Type'),/application\/xml/)
    assert.match(await (await get('/robots.txt')).text(),/Disallow: \/admin[\s\S]+Sitemap: https:\/\/ryouikuscope.com\/sitemap.xml/)
    assert.equal((await get('/private/keywords.csv')).status,404)
    assert.equal((await get('/.build/terms.mjs')).status,404)
    browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--disable-gpu']})
    const p=await browser.newPage({locale:'ja-JP',viewport:{width:390,height:840}})
    p.setDefaultTimeout(5500)
    for(const path of ['','index.html','button-support.html']){
      await p.goto(origin+'/'+path)
      const url=root+(path.startsWith('button')?path:'')
      assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),url)
      for(const [field,expected] of [['url',url],['type',path.startsWith('button')?'article':'website'],
          ['description',await p.locator('meta[name=description]').getAttribute('content')]]){
        assert.equal(await p.locator('meta[property="og:'+field+'"]').getAttribute('content'),expected)
      }
    }
    const rows=await (await get('/articles.json')).json()
    assert.equal(rows.length,1)
    const row=rows[0]
    assert.equal(row.aliases,undefined,'no topic was selected for this page')
    await p.goto(origin+'/admin/')
    await p.fill('#password',key)
    await p.click('#login button')
    await p.locator('.list article').first().waitFor()
    await p.click('#new')
    await p.fill('#title',row.title)
    let chosen
    if(existsSync('private/keywords.csv')){
      const {entries}=compileDictionary(readFileSync('private/keywords.csv','utf8'))
      assert.equal(await p.locator('#topic option').count(),entries.length+1)
      assert.equal(await p.inputValue('#topic'),'')
      chosen=entries.map(([,value])=>value).find(t=>t.area==='健康・生活'&&t.A.length)
      if(chosen)await p.selectOption('#topic',chosen.id)
    }
    await p.fill('#headline','確認用の下書き')
    await p.fill('#summary','試験')
    await p.fill('#blocks textarea','表示試験')
    await p.locator('#areas input').first().check()
    await p.fill('#keywords','あい、アイ、例')
    await p.fill('#related','アイ、別')
    const save=async(which)=>{
      const result=p.waitForResponse(r=>r.url()===origin+'/admin/save')
      await p.click(which)
      const res=await result
      assert.equal(res.status(),200)
      await p.waitForFunction(()=>!document.querySelector('main').inert)
      return res.json()
    }
    const draft=await save('#save')
    assert.equal(await p.inputValue('#keywords'),'あい、例')
    assert.equal(await p.inputValue('#related'),'別')
    assert.equal(await sitemap(),sites)
    let message=''
    p.once('dialog',async dialog=>{message=dialog.message();await dialog.dismiss()})
    await p.click('#publish')
    await p.waitForFunction(()=>!document.querySelector('main').inert)
    assert.match(message,/同じタイトル/)
    assert.equal(await sitemap(),sites)
    await p.fill('#title','見出し <例> " & 試験')
    p.on('dialog',d=>d.accept())
    await save('#publish')
    if(chosen){
      const entry=(await (await get('/articles.json')).json()).find(a=>a.url==='/'+draft.slug+'.html')
      const term=entry.aliases.A.find(t=>chosen.A.includes(t))
      assert.ok(term)
      const reader=await browser.newPage({locale:'ja-JP',viewport:{width:390,height:840}})
      await reader.goto(origin+'/')
      await reader.fill('#search-input',term)
      await reader.press('#search-input','Enter')
      await reader.locator('a.result-title[href="/'+draft.slug+'.html"]').waitFor()
      await reader.close()
    }
    const publicMap=await sitemap()
    assert.ok(publicMap.includes(root+draft.slug+'.html'))
    assert.doesNotMatch(publicMap,/見出し|確認用/)
    const article=await (await get('/'+draft.slug+'.html')).text()
    assert.ok(article.includes('見出し &lt;例&gt; &quot; &amp; 試験'))
    await p.fill('#title','非公開の別タイトル')
    await save('#save')
    assert.equal(await sitemap(),publicMap)
    assert.doesNotMatch(await (await get('/articles.json')).text(),/非公開の別タイトル/)
    await save('#unpublish')
    assert.equal(await sitemap(),sites)
    assert.equal((await get('/'+draft.slug+'.html')).status,404)
    assert.equal((await db.prepare('SELECT COUNT(*) n FROM entries WHERE published IS NOT NULL').first()).n,2)
    console.log('Dictionary, editor warnings, normalized tags, canonical/OGP, robots and sitemap lifecycle passed.')
  }finally{if(browser)await browser.close();await mf.dispose()}
}
test().catch(err=>{console.error(err);process.exitCode=1})

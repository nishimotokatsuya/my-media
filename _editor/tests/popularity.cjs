// Only local, isolated D1 data. Check actual browser headers, not simulated clicks.
const assert=require('node:assert/strict')
const {setTimeout:delay}=require('node:timers/promises')
const {chromium}=require('playwright')
const local=require('./local.cjs')

async function test(){
  const {domains}=await import('../model.mjs')
  const {mf,origin,db,init}=await local()
  let browser
  try{
    const id=n=>'post-'+String(n).padStart(20,'0')
    const path=n=>'/'+id(n)+'.html'
    const article=await db.prepare("SELECT published,listing FROM entries WHERE slug='button-support'").first()
    await db.prepare("UPDATE entries SET published=NULL, listing=NULL WHERE slug='button-support'").run()
    for(const n of [1,2,3,4,5]){
      const title=(n===2?'検索テスト':'比較用')+n
      const areas=n===4?[domains[0]]:domains
      const doc={...JSON.parse(article.published),title,headline:title,areas}
      const listing={...JSON.parse(article.listing),url:path(n),title,headline:title,areas,body:'検索テスト'}
      const saved=JSON.stringify(doc)
      await db.prepare('INSERT INTO entries(slug,version,draft,published,listing,dirty,updated) VALUES(?,1,?,?,?,0,?)')
        .bind(id(n),saved,n===5?null:saved,n===5?null:JSON.stringify(listing),n).run()
    }
    const list=async(popular=true,order=popular?'popular':'recent')=>{
      const r=await fetch(origin+'/articles.json'+(popular?'?order=popular':''))
      assert.equal(r.status,200)
      assert.equal(r.headers.get('X-Scope-Order'),order)
      const data=await r.text()
      assert.doesNotMatch(data,/web_opens|search_opens|比較用5/)
      const rows=JSON.parse(data)
      if(order==='popular')for(const row of rows){
        assert.deepEqual(Object.keys(row).sort(),['areas','headline','summary','url'])
        assert.ok(Array.isArray(row.areas))
      }
      return rows.map(a=>a.url)
    }
    const stats=async n=>{
      const row=await db.prepare('SELECT web_opens,search_opens FROM article_opens WHERE slug=?').bind(id(n)).first()
      return row?[row.web_opens,row.search_opens]:[0,0]
    }
    const counts=async(n,web,search)=>{
      for(let i=0;i<60;i++){
        const [a,b]=await stats(n)
        if(a===web&&b===search)break
        await delay(25)
      }
      assert.deepEqual(await stats(n),[web,search],'counts for article '+n)
    }
    assert.deepEqual(await list(),[4,3,2,1].map(path))
    assert.equal((await fetch(origin+path(5))).status,404)
    assert.equal((await fetch(origin+path(2),{method:'HEAD'})).status,200)
    assert.equal((await fetch(origin+path(2))).status,200)
    browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--disable-gpu']})
    const p=await browser.newPage({locale:'ja-JP'})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(4500)
    const links=p.locator('.result-title')
    const area=async i=>{
      await p.locator('.domain-link').nth(i).click()
      await p.getByRole("heading",{name:domains[i]+"の記事",exact:true}).waitFor()
      await p.getByText('よく読まれている順',{exact:true}).waitFor()
      return links.evaluateAll(as=>as.map(a=>a.getAttribute('href')))
    }
    // A direct navigation and an external link each count once.
    await p.goto(origin+path(1))
    await counts(1,1,0)
    await p.route('http://localhost:47831/example',route=>route.fulfill({contentType:'text/html',
      body:'<a href="'+origin+path(1)+'">external</a>'}))
    await p.goto('http://localhost:47831/example')
    await p.locator('a').click()
    await counts(1,2,0)
    await p.goto(origin+'/')
    assert.deepEqual(await area(0),[1,4,3,2].map(path))
    await links.first().click()
    await p.waitForURL(origin+path(1))
    await p.goto(origin+'/')
    await counts(1,2,0)
    await counts(2,0,0)
    const searchOpen=async n=>{
      await p.goto(origin+'/')
      await p.fill('#search-input','検索テスト')
      await p.press('#search-input','Enter')
      await links.first().waitFor()
      assert.equal(await links.first().getAttribute('href'),path(2))
      const request=p.waitForRequest(origin+path(n))
      await p.locator('.result-title[href="'+path(n)+'"]').click()
      const headers=await (await request).allHeaders()
      assert.equal(headers.referer,origin+'/')
      await p.waitForURL(origin+path(n))
    }
    await searchOpen(2)
    await counts(2,0,1)
    await searchOpen(2)
    await counts(2,0,2)
    // Two sources tie on total. Last update breaks the tie.
    assert.deepEqual(await list(),[2,1,4,3].map(path))
    await searchOpen(1)
    await counts(1,2,1)
    await init()
    await counts(1,2,1)
    await db.prepare("UPDATE entries SET published=NULL, listing=NULL WHERE slug='button-support'").run()
    assert.deepEqual(await list(),[1,2,4,3].map(path))
    assert.deepEqual(await list(false),[4,3,2,1].map(path))
    for(const width of [320,390,1366]){
      await p.setViewportSize({width,height:850})
      await p.goto(origin+'/')
      for(let i=0;i<5;i++){
        assert.deepEqual(await area(i),(i?[1,2,3]:[1,2,4,3]).map(path))
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      }
    }
    // Ranking must not change keyword relevance or expose unpublished titles.
    await searchOpen(2)
    await counts(2,0,3)
    await db.prepare('UPDATE entries SET published=NULL, listing=NULL WHERE slug=?').bind(id(2)).run()
    assert.deepEqual(await list(),[1,4,3].map(path))
    assert.equal((await p.goto(origin+path(2))).status(),404)
    await counts(2,0,3)
    await counts(5,0,0)
    const headers={'Sec-Fetch-Mode':'navigate','Sec-Fetch-Dest':'document','Sec-Fetch-Site':'none'}
    const request=(extra={})=>mf.dispatchFetch(origin+path(3),{headers:{...headers,...extra}})
    await request({'Sec-Purpose':'prefetch'})
    await request({'Sec-Fetch-Dest':'iframe'})
    await request({'Sec-Fetch-Site':'same-origin'})
    await Promise.all(Array.from({length:8},()=>request()))
    await counts(3,8,0)
    // Simulate an older local schema. The public article and list must still load.
    await db.prepare('DROP TABLE article_opens').run()
    assert.equal((await p.goto(origin+path(1))).status(),200)
    assert.deepEqual(await list(true,'recent'),[4,3,1].map(path))
    await p.goto(origin+'/#health-life')
    await links.first().waitFor()
    assert.equal(await p.getByText('よく読まれている順',{exact:true}).count(),0)
    assert.deepEqual(errors,[])
    console.log('Direct, external, search, domain exclusion, ordering, privacy, visibility, widths and migration fallback passed.')
  }finally{
    if(browser)await browser.close()
    await mf.dispose()
  }
}
test().catch(e=>{console.error(e);process.exitCode=1})

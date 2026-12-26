// Public searches stay in the tab. Rendering the next group reuses only the
// just-loaded result set; new searches must still check the public copy.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const local=require('./local.cjs')
async function test(){
  const {origin,mf,db}=await local()
  let browser
  try{
    const {listing}=await import('../model.mjs')
    const slug=n=>'post-'+String(n).padStart(20,'0')
    const url=n=>'/'+slug(n)+'.html'
    const records=[]
    for(let n=1;n<=41;n++){
      const doc={title:'試験リスト'+n,headline:(n===40?'試験リスト':'見出し')+n,summary:'テスト用',keywords:[],related:[],
        blocks:[{type:'paragraph',text:'共通の試験語'}],areas:['健康・生活']}
      const raw=JSON.stringify(doc)
      records.push(db.prepare('INSERT INTO entries VALUES (?,1,?,?,?,0,?)')
        .bind(slug(n),raw,raw,JSON.stringify(listing(slug(n),doc)),n))
    }
    await db.batch(records)
    browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-gpu']})
    const p=await browser.newPage({locale:'ja-JP',viewport:{width:320,height:760}})
    p.setDefaultTimeout(8000)
    const requests=[]
    p.on('request',req=>{if(req.url().includes('articles.json'))requests.push(req.url())})
    await p.goto(origin+'/')
    const more=p.locator('#search-results button')
    const links=p.locator('.result-title')
    const submit=async word=>{
      await p.fill('#search-input',word)
      await p.press('#search-input','Enter')
    }
    await submit('共通の試験語')
    await more.waitFor()
    assert.equal(await links.count(),20)
    assert.equal(await links.first().innerText(),'試験リスト41')
    assert.equal(await links.nth(1).innerText(),'試験リスト40')
    assert.equal(await p.locator('.result-item').nth(1).locator('.result-headline').count(),0)
    assert.equal(await p.locator('.result-headline').first().innerText(),'見出し41')
    assert.equal(await more.innerText(),'次の20件を表示（全41件）')
    await more.press('Enter')
    assert.equal(await links.count(),40)
    assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),url(21))
    assert.equal(await more.innerText(),'次の1件を表示（全41件）')
    await more.click()
    assert.equal(await more.count(),0)
    assert.deepEqual(await links.evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href'))),
      Array.from({length:41},(_,i)=>url(41-i)))
    assert.deepEqual(requests,[origin+'/articles.json?view=search'])
    await p.locator('.domain-link').first().click()
    await more.waitFor()
    assert.equal(await links.count(),20)
    const same=p.locator('.result-item').filter({hasText:'試験リスト40'})
    assert.equal(await same.locator('.result-title').innerText(),'試験リスト40')
    assert.equal(await same.locator('.result-headline').count(),0)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320)
    await db.prepare("UPDATE entries SET listing=NULL,published=NULL WHERE slug LIKE 'post-%'").run()
    await submit('共通の試験語')
    await p.getByText(/該当する記事はまだありません/).waitFor()
    assert.equal(await links.count(),0)
    assert.equal(await more.count(),0)
    assert.equal(requests.length,3)
    console.log('41 results, keyboard focus, order, area reset, no extra scans and withdrawal passed.')
  }finally{await browser?.close();await mf.dispose()}
}
test().catch(err=>{console.error(err);process.exitCode=1})

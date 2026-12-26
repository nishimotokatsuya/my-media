const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {readFileSync,writeFileSync}=require('node:fs')
const {resolve}=require('node:path')
const local=require('./local.cjs')
async function test(){
  const {mf,origin,key,init}=await local()
  let browser
  const errors=[]
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--disable-gpu']})
    const ctx=await browser.newContext({locale:'ja-JP',viewport:{width:1280,height:960}})
    const p=await ctx.newPage(),reader=await browser.newPage({locale:'ja-JP'})
    for(const tab of [p,reader]){
      tab.setDefaultTimeout(4500)
      tab.on('pageerror',e=>errors.push(e.message))
      tab.on('console',m=>{if(m.type()==='error'&& !m.text().includes('Failed to load resource'))errors.push(m.text().slice(0,190))})
    }
    const click=sel=>p.locator(sel).click()
    const fill=(sel,text)=>p.locator(sel).fill(text)
    const wait=sel=>p.locator(sel).first().waitFor()
    const save=async(which='#save')=>{
      const next=p.waitForResponse(r=>r.url().endsWith('/admin/save'))
      await click(which)
      const r=await next
      assert.equal(r.status(),200,await r.text())
      await p.waitForFunction(()=>!document.querySelector('main').inert)
      return r.json()
    }
    p.on('dialog',d=>d.accept())
    const shot=async (name,tab=p)=>{
      if(process.env.SHOTS)await tab.screenshot({path:resolve(process.env.SHOTS,name+'.png')})
    }
    const width=async(tab,w,h=850)=>{
      await tab.setViewportSize({width:w,height:h})
      const sw=await tab.evaluate(()=>document.documentElement.scrollWidth)
      assert.ok(sw<=w,tab.url()+' '+w+' -> '+sw)
    }
    const search=async q=>{
      await reader.goto(origin+'/')
      await reader.locator('#search-input').fill(q)
      await reader.locator('#search-input').press('Enter')
      await reader.locator('.result-item').first().waitFor()
      return reader.locator('.result-title').allTextContents()
    }
    const orig=await browser.newPage()
    for(const file of ['index.html','button-support.html']){
      await orig.setContent(readFileSync('../'+file,'utf8'))
      await reader.goto(origin+'/'+file)
      assert.equal(await reader.title(),await orig.title())
      assert.equal(await reader.locator('meta[name="description"]').getAttribute('content'),
        await orig.locator('meta[name="description"]').getAttribute('content'))
      const urls=await reader.locator('a[href],script[src],link[rel="stylesheet"]').evaluateAll(nodes=>
        nodes.map(n=>new URL(n.href||n.src).pathname))
      for(const url of new Set(urls))assert.equal((await fetch(origin+url)).status,200,url)
      for(const w of [390,1366]){
        await width(orig,w);await width(reader,w)
        const oldImage=await orig.screenshot({fullPage:true})
        const newImage=await reader.screenshot({fullPage:true})
        console.log(file,w,'pixel match:',oldImage.equals(newImage))
        if(!oldImage.equals(newImage)&&process.env.SHOTS){
          writeFileSync(resolve(process.env.SHOTS,file+w+'-old.png'),oldImage)
          writeFileSync(resolve(process.env.SHOTS,file+w+'-new.png'),newImage)
        }
        assert.ok(oldImage.equals(newImage),'Existing page changed: '+file+' '+w)
      }
    }
    await orig.close()
    assert.equal((await fetch(origin+'/missing-page.html')).status,404)
    assert.equal((await fetch(origin+'/media/'+'a'.repeat(32))).status,404)
    await reader.goto(origin+'/#q='+encodeURIComponent('該当記事がない検索'))
    await reader.getByText('該当する記事はまだありません。別の言葉でも検索してみてください。').waitFor()
    for(const q of ['ボタン','ぼたん','ペグボード','着替え']){
      assert.deepEqual(await search(q),['ボタンの留め外しが難しい'])
      assert.equal(await reader.locator('.result-item .result-summary').count(),1)
      assert.equal(await reader.locator('.result-headline').innerText(),'ボタンの留め外しに必要な動き')
      assert.equal(await reader.locator('.result-item').first().evaluate(e=>e.children.length),2)
      assert.ok(await reader.locator('.result-item').first().evaluate(e=>{
        const link=getComputedStyle(e.querySelector('.result-title'))
        const line=getComputedStyle(e.querySelector('summary'))
        return link.textDecorationLine.includes('underline') && line.whiteSpace==='nowrap' &&
          line.textOverflow==='ellipsis' && parseFloat(line.fontSize)<=parseFloat(link.fontSize)*.56 &&
          [...e.querySelectorAll('summary span')].every(s=>getComputedStyle(s).fontSize===line.fontSize)
      }))
    }
    const details=reader.locator('.result-info summary')
    await details.press('Enter')
    assert.equal(await details.evaluate(e=>getComputedStyle(e).whiteSpace),'normal')
    await details.press('Enter')
    await reader.locator('.result-title').click()
    assert.ok(reader.url().endsWith('/button-support.html'))
    for(const w of [320,390,768,1366]){
      await width(reader,w)
      assert.ok(await reader.evaluate(()=>{
        const css=s=>getComputedStyle(document.querySelector(s))
        const size=s=>parseFloat(css(s).fontSize)
        return css('.article-heading h1').textDecorationLine.includes('underline') &&
          size('h1')>size('h2') && size('h2')>size('h3') && size('h3')>=size('article p')
      }))
    }
    await reader.locator('footer a').click()
    for(let i=0;i<5;i++){
      await reader.locator('.domain-link').nth(i).click()
      const label=await reader.locator('.domain-name').nth(i).innerText()
      await reader.getByRole('heading',{name:label+'の記事'}).waitFor()
      if(i<3)await reader.locator('.result-item').waitFor()
      else await reader.getByText('この領域の記事はまだありません。').waitFor()
    }
    await p.goto(origin+'/admin/')
    await fill('#password',key)
    await click('#login button')
    await wait('.list article')
    assert.match(await p.innerText('#overview'),/記事 0件/)
    await p.getByText('最初の記事を書いてみましょう').waitFor()
    for(const w of [320,390,768,1280])await width(p,w)
    await shot('list')
    await click('.list article button')
    await wait('#title')
    assert.equal(await p.locator('.block').count(),16)
    await shot('article')
    for(const w of [320,360,390,430,768,1280])await width(p,w)
    await fill('#title','下書きにだけある文言')
    await save()
    assert.ok(!(await (await fetch(origin+'/articles.json')).text()).includes('下書きにだけある文言'))
    await click('#reset')
    await save()
    await click('#back')
    await click('#new')
    await wait('#title')
    await fill('#title','ペグボードの使い方')
    await fill('#headline','ペグボードを使う手順')
    await fill('#blocks textarea','本文の書き出し')
    await click('#suggest')
    assert.equal(await p.inputValue('#summary'),'本文の書き出し')
    assert.equal(await p.inputValue('#headline'),'ペグボードを使う手順')
    await fill('#summary','色の違うペグの並べ方を、図と文章で紹介します。')
    await fill('#blocks textarea','青と緑のペグを、左から交互に並べた例です。')
    await p.locator('#areas input').nth(1).check()
    await fill('#keywords','体験、テスト')
    await fill('#related','関連語テスト、ボタン')
    // Create an illustration from basic shapes in an isolated test tab.
    const testTab=await browser.newPage()
    const file=async (color,replace=false)=>{
      const src=await testTab.evaluate(value=>{
        const canvas=document.createElement('canvas');canvas.width=2100;canvas.height=820
        const c=canvas.getContext('2d')
        c.fillStyle='#f1f7ee';c.fillRect(0,0,2100,820)
        for(let i=0;i<6;i++){
          c.fillStyle=i%2?'#7caa94':value
          c.beginPath();c.arc(298+i*300,405,105,0,2*Math.PI);c.fill()
        }
        return canvas.toDataURL('image/png')
      },color)
      const [chooser]=await Promise.all([
        p.waitForEvent('filechooser'),
        replace?p.getByText('画像を差し替え').click():p.locator('#add').getByText('＋ 画像').click()
      ])
      await chooser.setFiles({name:'example.png',mimeType:'image/png',buffer:Buffer.from(src.split(',')[1],'base64')})
      await wait('.block img')
      await p.waitForFunction(()=>!document.querySelector('main').inert)
    }
    await file('#558da3')
    const image='.block[data-type=image]'
    await fill(image+' input:first-of-type >> nth=0','色の異なるペグを並べた例')
    await p.locator(image+' input').nth(1).fill('並べ方の例')
    await p.locator(image+' [aria-label="上へ移動"]').click()
    await p.evaluate(()=>window.scrollTo(0,0))
    await width(p,1260,1000)
    await shot('images')
    for(const w of [320,390,430,768,1280])await width(p,w)
    await width(p,390)
    await p.locator(image).scrollIntoViewIfNeeded()
    await shot('mobile')
    await fill('#blocks textarea','本文の表示確認 <script>window.injected=1</script>')
    await click('#preview')
    await wait('#view[open]')
    const iframe=p.frameLocator('iframe')
    await iframe.locator('figure img').waitFor()
    assert.equal(await iframe.locator('figure img').evaluate(e=>e.naturalWidth),1600)
    await click('#close')
    const draft=await save()
    const path='/'+draft.slug+'.html'
    const getDoc=()=>p.evaluate(async slug=>(await fetch('/admin/edit/'+slug)).json(),draft.slug)
    const getStatus=path=>p.evaluate(async path=>(await fetch(path)).status,path)
    const doc=await getDoc()
    const imgPath='/media/'+doc.doc.blocks[0].id
    assert.equal((await fetch(origin+path)).status,404)
    assert.equal((await fetch(origin+imgPath)).status,404)
    assert.equal((await fetch(origin+'/admin'+imgPath)).status,401)
    assert.equal(await getStatus('/admin'+imgPath),200)
    await click('#back')
    await p.getByText('ペグボードの使い方',{exact:true}).waitFor()
    assert.match(await p.innerText('#overview'),/記事 1件/)
    await p.selectOption('#filter-state','draft')
    await p.selectOption('#filter-area','運動・感覚')
    await fill('#filter','ぺぐぼーど')
    // A filtered page now comes from D1. Wait for the latest request, including
    // the input debounce, before counting rows.
    await p.locator('#list:not([aria-busy])').waitFor()
    assert.equal(await p.locator('#list article').count(),1)
    await click('#clear')
    await p.locator('#list:not([aria-busy])').waitFor()
    assert.equal(await p.locator('#list article').count(),2)
    await p.locator('.list article').filter({hasText:'ペグボード'}).getByRole('button').click()
    await wait('.block img')
    await save('#publish')
    assert.equal((await fetch(origin+imgPath)).status,200)
    assert.deepEqual(await search('ボタン'),['ボタンの留め外しが難しい','ペグボードの使い方'])
    assert.deepEqual(await search('ペグボード'),['ペグボードの使い方','ボタンの留め外しが難しい'])
    await reader.locator('.result-title').first().click()
    await reader.locator('figure img').waitFor()
    assert.equal(await reader.locator('figure img').evaluate(e=>e.naturalWidth),1600)
    assert.equal(await reader.evaluate(()=>window.injected),undefined)
    await width(reader,320)
    await file('#a75157',true)
    await save()
    const swapped=(await getDoc()).doc.blocks[0].id
    assert.notEqual(swapped,doc.doc.blocks[0].id)
    assert.equal((await fetch(origin+imgPath)).status,200)
    assert.equal((await fetch(origin+'/media/'+swapped)).status,404)
    const sent=p.waitForRequest(r=>r.url()===origin+'/admin/save')
    await save('#publish')
    const body=(await sent).postDataBuffer().toString()
    assert.ok(!body.includes('filename='),'Do not upload the saved image a second time')
    assert.ok(body.includes('"removeImages":["'+doc.doc.blocks[0].id+'"]'))
    assert.equal((await fetch(origin+'/media/'+swapped)).status,200)
    assert.equal((await fetch(origin+imgPath)).status,404)
    await click('#unpublish')
    assert.equal((await fetch(origin+'/media/'+swapped)).status,404)
    assert.equal((await fetch(origin+imgPath)).status,404)
    assert.equal((await fetch(origin+path)).status,404)
    assert.deepEqual(await search('ペグボード'),['ボタンの留め外しが難しい'])
    await click('#back')
    await click('#settings')
    await wait('#home-fields input')
    await p.locator('#home-fields input').first().fill('確認用サイト名')
    await save('#publish')
    await init()
    await reader.goto(origin+'/')
    assert.equal(await reader.title(),'確認用サイト名')
    await click('#logout')
    await wait('#login')
    assert.equal(await getStatus('/admin/list'),401)
    assert.deepEqual(errors,[])
    console.log('Admin, draft, image, preview, publishing, search, layout and logout tests passed.')
  }catch(e){console.error(errors);throw e}
  finally{await browser?.close();await mf.dispose()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

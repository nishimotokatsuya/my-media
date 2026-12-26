'use strict'
// Keep a visitor's search terms inside the browser.
const results=document.getElementById('search-results')
const input=document.getElementById('search-input')
const areas=new Map(Array.from(document.querySelectorAll('.domain-link'),a=>[a.hash.slice(1),a.querySelector('.domain-name').textContent]))
const normalize=s=>s.normalize('NFKC').toLocaleLowerCase('ja').replace(/\s+/g,'').replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96))
// Only keep the last successful index in this tab. Check the server on every
// search. An offline or failed request must not display a withdrawn article.
let index
async function searchRows(run){
  const last=index
  const headers=last?.tag?{'If-None-Match':last.tag}:{}
  const res=await fetch('/articles.json?view=search',{cache:'no-store',headers})
  if(res.status===304&&last)return last.rows
  if(!res.ok)throw Error()
  const data=await res.json()
  if(run!==sequence)return []
  const rows=data.map(item=>{
    // A previous Worker can return the original object format during rollback.
    const [url,title,headline,summary,body,words,A=[],B=[]]=Array.isArray(item)?item:
      [item.url,item.title,item.headline,item.summary,item.body,[...item.keywords,...item.related],item.aliases?.A,item.aliases?.B]
    return {url,headline,summary,title:normalize(title),body:normalize(body),
      words:[headline,summary,...words].map(normalize),A,B}
  })
  index={rows,tag:res.headers.get('ETag')}
  return rows
}
function rank(a,q){
  if(a.title.includes(q))return 3
  if(a.body.includes(q))return 2
  if(a.words.some(s=>s.includes(q)))return 1
  if(a.A.includes(q))return 0.8
  return a.B.includes(q)?0.6:0
}
function text(tag,cls,value){
  const el=document.createElement(tag);el.className=cls;el.textContent=value;return el
}
// Keep one ordered result set per search. Revealing more cards should not
// start a second database scan or move focus back to the form.
function showCards(matches,area){
  let shown=0
  const more=text('button','search-button','')
  more.type='button'
  function append(){
    const fragment=document.createDocumentFragment()
    const start=shown
    for(const a of matches.slice(start,start+20)){
      const card=text('article','result-item','')
      const link=text('a','result-title',a.headline)
      link.href=a.url
      // Only search results send the bare same-site origin.
      link.referrerPolicy=area?'no-referrer':'origin'
      card.append(link,text('p','result-summary',a.summary))
      fragment.append(card)
      shown++
    }
    const next=fragment.querySelector('a')
    if(shown<matches.length){
      more.textContent='次の'+Math.min(20,matches.length-shown)+'件を表示（全'+matches.length+'件）'
      fragment.append(more)
    }else more.remove()
    results.append(fragment)
    if(start)next.focus()
  }
  more.onclick=append
  append()
}
let sequence=0
async function show(){
  const run=++sequence,hash=location.hash.slice(1),area=areas.get(hash)
  let query=''
  if(hash.startsWith('q='))try{query=decodeURIComponent(hash.slice(2)).slice(0,120).trim()}catch{}
  input.value=query
  results.replaceChildren()
  results.hidden=!area&&!query
  if(results.hidden)return
  results.append(text('h2','results-heading',area?area+'の記事':'「'+query+'」の検索結果'))
  const status=text('p','empty-message','記事を読み込んでいます…')
  results.append(status)
  try{
    const response=area?await fetch('/articles.json?order=popular',{cache:'no-store'}):null
    if(area&&!response.ok)throw Error()
    const rows=area?await response.json():await searchRows(run)
    if(run!==sequence)return
    const q=normalize(query)
    const matches=area?rows.filter(a=>a.areas.includes(area)):
      rows.map(a=>({a,score:rank(a,q)})).filter(r=>r.score).sort((a,b)=>b.score-a.score).map(r=>r.a)
    if(!matches.length)status.textContent=area?'この領域の記事はまだありません。':'該当する記事はまだありません。別の言葉でも検索してみてください。'
    else if(area&&response.headers.get('X-Scope-Order')==='popular'){
      status.className='result-summary'
      status.textContent='よく読まれている順'
    }
    else status.remove()
    if(matches.length)showCards(matches,area)
  }catch{if(run===sequence)status.textContent='記事を読み込めませんでした。時間をおいて再度お試しください。'}
  results.scrollIntoView({block:'start'})
}
document.getElementById('search-form').addEventListener('submit',event=>{
  event.preventDefault()
  const q=input.value.trim()
  if(!q){input.focus();return}
  const hash='#q='+encodeURIComponent(q)
  if(location.hash===hash)show()
  else location.hash=hash
})
input.maxLength=120
for(const a of document.querySelectorAll('.domain-link')) a.addEventListener('click',e=>{
  if(location.hash===a.hash){e.preventDefault();show()}
})
window.addEventListener('hashchange',show)
show()

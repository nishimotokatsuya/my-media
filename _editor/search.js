'use strict'
// Keep a visitor's search terms inside the browser.
const results=document.getElementById('search-results')
const input=document.getElementById('search-input')
const areas=new Map(Array.from(document.querySelectorAll('.domain-link'),a=>[a.hash.slice(1),a.querySelector('.domain-name').textContent]))
const normalize=s=>s.normalize('NFKC').toLocaleLowerCase('ja').replace(/\s+/g,'').replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96))
function rank(a,q){
  if(normalize(a.title).includes(q)) return 3
  if(normalize(a.body).includes(q)) return 2
  if([a.headline,a.summary,...a.keywords,...a.related].some(s=>normalize(s).includes(q)))return 1
  // Exact aliases only: a short substring of an ambiguous term is too broad.
  if(a.aliases?.A.includes(q))return 0.8
  return a.aliases?.B.includes(q)?0.6:0
}
function text(tag,cls,value){
  const el=document.createElement(tag);el.className=cls;el.textContent=value;return el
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
    const response=await fetch(area?'/articles.json?order=popular':'/articles.json',{cache:'no-store'})
    if(!response.ok)throw Error()
    const rows=await response.json()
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
    for(const a of matches){
      const card=text('article','result-item','')
      const link=text('a','result-title',a.headline); link.href=a.url
      // Only search results send the bare site origin. Never send a query or path.
      link.referrerPolicy=area?'no-referrer':'origin'
      card.append(link,text('p','result-summary',a.summary));results.append(card)
    }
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

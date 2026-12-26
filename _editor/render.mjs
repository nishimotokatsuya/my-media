import {notices} from './.build/editorial.mjs'
import {navigation} from './notices.mjs'
import assets from './.build/assets.mjs'
import {keys,domains,defaults} from './model.mjs'

export const siteRoot='https://ryouikuscope.com/'
function metadata(name,title,description,slug,image,doc){
  const url=siteRoot+(slug?slug+'.html':'')
  const tags={type:slug?'article':'website',url,site_name:name,title,description,locale:'ja_JP'}
  if(doc?.category)tags['article:section']=doc.category
  if(doc?.publishedAt)tags['article:published_time']=new Date(doc.publishedAt).toISOString()
  if(doc?.modifiedAt)tags['article:modified_time']=new Date(doc.modifiedAt).toISOString()
  if(image){
    tags.image=siteRoot+'media/'+image.id
    tags['image:alt']=image.alt
  }
  return '<link rel="canonical" href="'+esc(url)+'">'+Object.entries(tags)
    .map(([key,value])=>'<meta property="'+(key.startsWith('article:')?key:'og:'+key)+'" content="'+esc(value)+'">').join('')
}
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const lines=v=>esc(v).replaceAll('\n','<br>')
const items=(v,tag='ul')=>'<'+tag+'>'+v.split('\n').filter(Boolean).map(s=>'<li>'+esc(s)+'</li>').join('')+'</'+tag+'>'
const p=t=>t?'<p>'+lines(t)+'</p>':''
export function homeHTML(site,preview=false) {
  const html=preview?assets.home.replace('<script src="/search.js" defer></script>',''):assets.home
  // One pass: the editor's text can contain any other label verbatim.
  const fields=Object.keys(defaults).sort((a,b)=>defaults[b].length-defaults[a].length)
  const re=new RegExp(fields.map(k=>defaults[k]).join('|'),'g')
  const page=html.replace(re,s=>esc(site[fields.find(k=>defaults[k]===s)]))
    .replace('</footer>',()=>navigation(notices)+'</footer>')
    .replace('</style>','.age-filter{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:8px 0 20px}.age-filter select{font:inherit;font-size:16px;color:var(--ink);background:white;padding:9px 12px;border:1px solid #7b939e;border-radius:10px}.age-filter select:focus-visible{outline:3px solid var(--accent);outline-offset:3px}</style>')
  return preview?page:page.replace('</head>',()=>metadata(site.name,site.name,site.description)+'</head>')
}
export function articleHTML(site,doc,preview=false,slug='') {
  const name=esc(site.name),title=esc(doc.title)
  let out='',lead='',section=false,group=false,headings=0
  function closeAbilities(){if(group) out+='</div>'; group=false}
  function closeSection(){closeAbilities(); if(section) out+='</section>'; section=false}
  for(const b of doc.blocks){
    if(b.type!=='ability') closeAbilities()
    switch(b.type){
      case 'heading': {
        closeSection()
        const id=['movements','practice','tips'][headings++]||'section-'+headings
        out+='<section aria-labelledby="'+id+'"><h2 id="'+id+'">'+esc(b.text)+'</h2>'
        section=true; break
      }
      case 'paragraph':out+=p(b.text);break
      case 'strong':out+='<p><strong>'+lines(b.text)+'</strong></p>';break
      case 'ordered':out+=items(b.items,'ol');break
      case 'link':out+='<p><a rel="noreferrer" href="'+esc(b.href)+'">'+esc(b.label)+'</a></p>';break
      case 'subheading':out+='<h3>'+esc(b.text)+'</h3>';break
      case 'ability':
        if(!group) out+='<div class="ability-list">'
        group=true
        out+='<div class="ability"><h3>'+esc(b.label)+'</h3>'+p(b.text)+'</div>'
        break
      case 'note':out+='<p class="lead-note">'+lines(b.text)+'</p>';break
      case 'example':
        out+='<div class="case"><h3>'+esc(b.label)+'</h3>'+p(b.text)+
          (b.badge?'<span class="tool-label">'+esc(b.badge)+'</span>':'')+
          (b.items?items(b.items):'')+p(b.after)+'</div>'
        break
      case 'tips':out+='<div class="tips">'+items(b.items)+'</div>';break
      case 'caution':closeSection(); out+='<aside class="caution">'+lines(b.text)+'</aside>';break
      case 'image': {
        const figure=(b.lead?'<figure class="lead-image">':'<figure>')+
          '<img decoding="async" loading="'+(b.lead?'eager':'lazy')+'" src="'+(preview?'/admin':'')+'/media/'+b.id+
          '" alt="'+esc(b.alt)+'">'+(b.caption?'<figcaption>'+esc(b.caption)+'</figcaption>':'')+'</figure>'
        if(b.lead)lead=figure
        else out+=figure
        break
      }
    }
  }
  closeSection()
  function tags(key,label,values){
    if(!values.length) return ''
    return '<section class="meta-section" aria-labelledby="'+key+'"><h2 id="'+key+'">'+label+
      '</h2><ul class="tag-list">'+values.map(s=>{
        const hash=key==='domains'?keys[domains.indexOf(s)]:'q='+encodeURIComponent(s)
        return '<li><a href="/#'+hash+'">'+esc(s)+'</a></li>'
      }).join('')+'</ul></section>'
  }
  return '<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8">'+
    '<meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<meta name="description" content="'+esc(doc.summary)+'"><title>'+title+'｜'+name+'</title>'+
    (preview?'':metadata(site.name,doc.title,doc.summary,slug,doc.blocks.find(b=>b.type==='image'&&b.id===doc.cover)||doc.blocks.find(b=>b.type==='image'),doc))+
    '<style>'+assets.articleStyle+
    'main,.tag-list li{overflow-wrap:anywhere}.tag-list a{color:inherit;text-decoration:none}.tag-list a:hover{text-decoration:underline}'+
    '.lead-image img{max-height:min(55vh,510px);object-fit:contain}figure{margin:22px 0}figure img{display:block;max-width:100%;height:auto;margin:auto;border-radius:12px}figcaption{text-align:center;color:var(--muted);font-size:.88rem;margin-top:6px}</style></head>'+
    '<body><header class="site-header"><div class="header-inner"><a class="site-name" href="/index.html">'+name+'</a></div></header>'+
    '<main><nav class="breadcrumb" aria-label="パンくずリスト"><a href="/index.html">トップページ</a> ＞ '+title+'</nav>'+
    '<article>'+lead+'<header class="article-heading"><h1>'+title+'</h1>'+
    (doc.age?'<p>対象年齢の目安　'+esc(doc.age)+'</p>':'')+
    (doc.modifiedAt?'<p>更新日　'+new Date(doc.modifiedAt+9*3600000).toISOString().slice(0,10)+'</p>':'')+
    '</header>'+out+
    tags('domains','関連する発達支援の5領域',doc.areas)+tags('keywords','関連キーワード',doc.keywords)+
    '</article></main><footer class="site-footer"><div class="footer-inner"><a href="/index.html">'+name+
    ' トップページへ戻る</a></div>'+navigation(notices)+'</footer></body></html>'
}

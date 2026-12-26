// Only approved, public text can be supplied to this module.
// The private checklist, the operator's notes and attribution logs stay offline.
export const pages=[
  ['privacy','プライバシーポリシー'],['terms','利用規約'],['disclaimer','免責事項'],
  ['copyright','著作権・引用ガイドライン'],['editorial','記事掲載・編集方針']
]
export function parseNotices(data){
  if(data.approved!==true||!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||
    !data.operator?.trim()||!data.contact?.trim()||/^(非公開|未定|匿名)$/.test(data.operator.trim())||
    !(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.contact)||/^https:\/\/[^\s]+$/.test(data.contact)))
    throw Error('承認、公開日、運営者名、問い合わせ先を確認してください。')
  if(new Date(data.date).toISOString().slice(0,10)!==data.date)throw Error('日付を確認してください。')
  const result=pages.map(([id,title])=>{
    const body=data.text?.[id]
    if(typeof body!=='string'||body.trim().length<20||body.length>20000||
      /未承認|要入力|要確認|原案|未確定|仮置き|要記入|TODO|【.*?】/.test(body+' '+data.contact+' '+data.operator))
      throw Error(title+'の確定した本文を確認してください。')
    return {id,title,body:body.trim(),date:data.date,operator:data.operator,contact:data.contact}
  })
  return result
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export function navigation(items){
  if(!items.length)return ''
  return '<nav aria-label="サイトのご利用について" style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px 18px;padding:16px;line-height:1.8;font-size:14px">'+
    items.map(p=>'<a style="color:#365f70;text-decoration:underline;text-underline-offset:3px" href="/'+p.id+'.html">'+esc(p.title)+'</a>').join('')+'</nav>'
}
export function noticePage(site,p,items,root,css){
  const address=p.contact.startsWith('https://')?p.contact:'mailto:'+p.contact
  const paragraphs=p.body.split(/\n\s*\n/g).map(s=>s.startsWith('## ')?'<h2>'+esc(s.slice(3))+'</h2>':'<p>'+esc(s).replace(/\n/g,'<br>')+'</p>').join('')
  return '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>'+esc(p.title)+'｜'+esc(site.name)+'</title><meta name="description" content="'+esc(site.name+'の'+p.title+'とお問い合わせ先をご案内します。')+'">'+
    '<link rel="canonical" href="'+root+p.id+'.html"><style>'+css+
    'main{overflow-wrap:anywhere}article p{margin:1em 0}article h2{margin-top:1.6em}article a{color:#365f70;text-decoration:underline}</style></head>'+
    '<body><header class="site-header"><div class="header-inner"><a class="site-name" href="/">'+esc(site.name)+'</a></div></header>'+
    '<main><nav class="breadcrumb" aria-label="パンくずリスト"><a href="/">トップページ</a> ＞ '+esc(p.title)+'</nav>'+
    '<article><h1>'+esc(p.title)+'</h1><p>更新日　'+esc(p.date)+'</p>'+paragraphs+
    '<h2>運営者とお問い合わせ先</h2><p>'+esc(p.operator)+'<br><a rel="noreferrer" href="'+esc(address)+'">'+esc(p.contact)+'</a></p>'+
    '<p><a href="/">トップページへ戻る</a></p></article></main><footer class="site-footer">'+navigation(items)+'</footer></body></html>'
}

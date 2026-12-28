import {catalogue,notices} from './.build/editorial.mjs'
import {ages} from './catalogue.mjs'
import {noticePage} from './notices.mjs'
import assets from './.build/assets.mjs'
import terms from './.build/terms.mjs'
import {enrich} from './dictionary.mjs'
import {listing, slugOK, imageId, normalize, domains} from './model.mjs'
import {homeHTML, articleHTML, siteRoot} from './render.mjs'
import {Problem, validate, check, picture} from './validate.mjs'

const cookieName='__Host-scope'
const jsonType='application/json; charset=utf-8'
const htmlType='text/html; charset=utf-8'
const ttl=12*60*60
const idleMs=30*60*1000
const loginWindow=10*60*1000
const attemptLimit=8
const uuid=()=>crypto.randomUUID().replaceAll('-','')
const digest=value=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
const conflict='別の画面で更新されました。入力内容を控え、一覧から記事を開き直してください。'
function response(body,type=htmlType,status=200,extra={}){
  return new Response(body,{status,headers:{
    'Content-Type':type, 'Cache-Control':'private, no-store',
    'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'Cross-Origin-Resource-Policy':'same-origin',
    'Content-Security-Policy':"default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; frame-src 'self' about:; object-src 'none'",
    'X-Frame-Options':'DENY','X-Robots-Tag':type===htmlType?'all':'noindex',...extra
  }})
}
const json=(v,status=200,headers)=>response(JSON.stringify(v),jsonType,status,headers)
const cookie=(value,seconds)=>({'Set-Cookie':cookieName+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+seconds})
async function sessionID(key,token){
  const bytes=await digest(key+':'+token)
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
}
async function session(req,env){
  const m=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-scope=((\d{13})\.[a-f0-9]{64})(?:;|$)/)
  const now=Date.now()
  if(!m||!env.ADMIN_KEY||env.ADMIN_KEY.length<32||Number(m[2])<=now)return null
  // The absolute deadline is part of the token and therefore bound to its stored ID.
  const id=await sessionID(env.ADMIN_KEY,m[1])
  const record=await env.DB.prepare('SELECT expires FROM sessions WHERE id=? AND expires>?').bind(id,now).first()
  if(!record)return null
  const next=Math.min(now+idleMs,Number(m[2]))
  if(next-record.expires>=60000){
    const result=await env.DB.prepare('UPDATE sessions SET expires=max(expires,?) WHERE id=? AND expires>?')
      .bind(next,id,now).run()
    if(!result.meta.changes)return null
    record.expires=next
  }
  return {id,remaining:record.expires-now}
}
async function login(req,env){
  const {DB,ADMIN_KEY}=env
  check(ADMIN_KEY && ADMIN_KEY.length>=32,'管理用の初期設定が必要です。',503)
  check(Number(req.headers.get('content-length'))<=2000,'入力が長すぎます。')
  const now=Date.now()
  const input=await req.text()
  const ip=req.headers.get('CF-Connecting-IP')||'local'
  const id=await sessionID(ADMIN_KEY,'login:'+ip)
  // Reserve a slot atomically. An exhausted window cannot be extended by retries.
  const slot=await DB.prepare(
    'INSERT INTO attempts (id,total,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET '+
    'total=CASE WHEN attempts.expires<=? THEN 1 ELSE attempts.total+1 END, '+
    'expires=CASE WHEN attempts.expires<=? THEN excluded.expires ELSE attempts.expires END '+
    'WHERE attempts.expires<=? OR attempts.total<? RETURNING total'
  ).bind(id,now+loginWindow,now,now,now,attemptLimit).first()
  if(!slot)return json({error:'ログインを一時制限しています。10分ほど待ってからお試しください。'},429,{'Retry-After':'600'})
  const [actual,expected]=await Promise.all([digest(input),digest(ADMIN_KEY)])
  if(!crypto.subtle.timingSafeEqual(actual,expected)){
    if(slot.total===1)await DB.prepare('DELETE FROM attempts WHERE expires<=?').bind(now).run()
    throw new Problem('管理用パスワードを確認してください。',401)
  }
  const previous=await session(req,env)
  const token=(now+ttl*1000)+'.'+uuid()+uuid()
  await DB.batch([
    DB.prepare('DELETE FROM sessions WHERE expires<=? OR id=?').bind(now,previous?.id||''),
    DB.prepare('DELETE FROM attempts WHERE id=? OR expires<=?').bind(id,now),
    DB.prepare('INSERT INTO sessions VALUES (?,?)').bind(await sessionID(ADMIN_KEY,token),now+idleMs)
  ])
  return json({ok:true},200,cookie(token,ttl))
}

async function media(db,id,admin){
  check(imageId.test(id),'画像がありません。',404)
  // D1 serializes BLOB values as arrays of numbers. A base64 string keeps reads compact.
  const filter=admin?'':" AND EXISTS(SELECT 1 FROM json_each(e.published,'$.blocks') b WHERE json_extract(b.value,'$.type')='image' AND json_extract(b.value,'$.id')=m.id)"
  const row=await db.prepare('SELECT m.mime,m.content FROM media m JOIN entries e ON m.slug=e.slug WHERE m.id=?'+filter)
    .bind(id).first()
  check(row,'画像がありません。',404)
  return response(Uint8Array.fromBase64(row.content),row.mime)
}
async function save(req,db){
  check(Number(req.headers.get('content-length'))<=6200000,'画像の合計サイズが大きすぎます。',413)
  const form=await req.formData()
  let data
  try{data=JSON.parse(form.get('entry'))}catch{}
  check(data&&typeof data.slug==='string'&&(data.slug==='home'||slugOK.test(data.slug)),'記事を確認してください。')
  const {version,slug,action}=data
  const home=slug==='home'
  check(['draft','publish','unpublish'].includes(action)&&!(home&&action==='unpublish'),'操作を確認してください。')
  const old=await db.prepare('SELECT version,draft,published,listing FROM entries WHERE slug=?').bind(slug).first()
  check((old?.version??0)===version,conflict,409)
  check(action!=='unpublish'||old?.published,'公開状態を確認してください。')
  const doc=validate(data.doc,home,action==='publish')
  const assigned=old&&JSON.parse(old.draft).reference
  if(assigned)check(doc.reference===assigned,'登録済みの管理番号を変えずに保存してください。',409)
  if(doc.reference&&!assigned){
    check(!old&&catalogue.has(doc.reference),'候補一覧から新しい記事を選んでください。')
  }
  if(!home&&action==='publish'){
    if(doc.reference)check(doc.age,'記事候補の対象年齢を確認してください。')
    check(data.reviewed===true,'公開前に記事の内容、根拠、安全性、権利と承認を確認してください。')
  }
  if(doc.topic && action==='publish'){
    const choice=terms.get(doc.topic)
    check(choice,'選択した検索辞書のテーマを確認できません。下書き保存し、辞書を確認してください。')
    check(doc.areas.includes(choice.area),'選んだテーマの主領域「'+choice.area+'」を選ぶか、辞書の連携を解除してください。')
  }
  // A draft save must never change the public dates. Older live articles have
  // no known publication date, so don't invent one from an import timestamp.
  const now=Date.now()
  if(!home){
    const previous=old?.published?JSON.parse(old.published):null
    if(previous?.publishedAt)doc.publishedAt=previous.publishedAt
    else if(!previous&&action==='publish')doc.publishedAt=now
    if(action==='publish')doc.modifiedAt=now
    else if(previous?.modifiedAt)doc.modifiedAt=previous.modifiedAt
  }
  // Review is recorded only for the published revision, never copied from the form.
  if(!home){
    if(action==='publish')doc.reviewedAt=now
    else if(old?.published){
      const published=JSON.parse(old.published)
      if(published.reviewedAt&&JSON.stringify(doc)===JSON.stringify({...published,reviewedAt:undefined}))
        doc.reviewedAt=published.reviewedAt
    }
  }
  const raw=JSON.stringify(doc)
  const live=action==='publish'?raw:action==='draft'?old?.published??null:null
  const idx=home||!live?null:action==='publish'?JSON.stringify(listing(slug,doc)):old.listing
  const dirty=raw===live?0:1
  // A concurrent update must abort the entire D1 batch, including image changes.
  const statements=[old?
    db.prepare('UPDATE entries SET version=CASE WHEN version=? THEN version+1 ELSE NULL END,draft=?,published=?,listing=?,dirty=?,updated=? WHERE slug=?')
      .bind(version,raw,live,idx,dirty,now,slug):
    doc.reference?
    db.prepare("INSERT INTO entries (slug,version,draft,published,listing,dirty,updated) VALUES (?,CASE WHEN EXISTS(SELECT 1 FROM entries WHERE json_extract(draft,'$.reference')=?) THEN NULL ELSE 1 END,?,?,?,?,?)")
      .bind(slug,doc.reference,raw,live,idx,dirty,now):
    db.prepare('INSERT INTO entries (slug,version,draft,published,listing,dirty,updated) VALUES (?,1,?,?,?,?,?)')
      .bind(slug,raw,live,idx,dirty,now)]
  if(!home){
    const known=new Set((await db.prepare('SELECT id FROM media WHERE slug=?').bind(slug).all()).results.map(x=>x.id))
    for(const b of doc.blocks.filter(b=>b.type==='image')){
      if(known.has(b.id))continue
      const file=form.get(b.id)
      check(file,'画像を選び直してください。')
      const [mime,bytes]=await picture(file)
      statements.push(db.prepare('INSERT INTO media VALUES (?,?,?,?)').bind(b.id,slug,mime,new Uint8Array(bytes).toBase64()))
    }
    // Match the user's confirmation to exactly the references removed by this
    // edit. Never sweep unrelated storage, even if an older client left it behind.
    const images=(draft,published)=>new Set([...draft.blocks,...(published?JSON.parse(published).blocks:[])]
      .filter(b=>b.type==='image').map(b=>b.id))
    const before=old?images(JSON.parse(old.draft),old.published):new Set()
    const keep=images(doc,live)
    const removed=[...before].filter(id=>!keep.has(id))
    const confirmed=data.removeImages??[]
    check(Array.isArray(confirmed)&&confirmed.length===removed.length&&removed.every(id=>confirmed.includes(id)),
      '画像の削除対象を確認できません。入力内容を控え、記事を開き直してください。',409)
    for(const id of removed)statements.push(db.prepare('DELETE FROM media WHERE slug=? AND id=?').bind(slug,id))
  }
  try{await db.batch(statements)}catch(e){
    if(!old&&doc.reference&&/constraint failed: entries\.version/i.test(e.message))
      throw new Problem('この管理番号は登録済みです。一覧で管理番号を検索してください。',409)
    if(/constraint failed: entries\.(version|slug)/i.test(e.message))throw new Problem(conflict,409)
    throw e
  }
  return json({slug,version:version+1,live:!!live,dirty,updated:now,publishedAt:doc.publishedAt,modifiedAt:doc.modifiedAt,reviewedAt:doc.reviewedAt})
}

async function siteData(db){
  const row=await db.prepare("SELECT published FROM entries WHERE slug='home'").first()
  return JSON.parse(row.published)
}
// Titles remain in the body of authenticated requests, never in URLs or logs.
// SQLite lower() cannot reproduce NFKC and kana matching. Read just the titles
// for text searches, then fetch the requested page with bound article IDs.
const titles="e.slug,json_extract(e.draft,'$.reference') AS reference,json_extract(e.draft,'$.title') title,json_extract(e.published,'$.title') liveTitle"
async function matching(db,q,exclude){
  const {results}=await db.prepare("SELECT "+titles+" FROM entries e WHERE e.slug!='home'").all()
  return results.filter(a=>a.slug!==exclude && [a.title,a.liveTitle,...(exclude?[]:[a.slug,a.reference])].some(t=>{
    if(!t)return false
    const key=normalize(t)
    return exclude?key===q:key.includes(q)
  })).map(a=>a.slug)
}
async function dashboard(db,params={}){
  check(params&&typeof params==='object','絞り込み条件を確認してください。')
  const {page=1,mode='',area='',topic='',sort='updated',q='',includeTopics=true,duplicateOf}=params
  check(typeof q==='string'&&q.length<=300,'検索する言葉は300文字までです。')
  const query=normalize(q)
  if(duplicateOf!==undefined){
    check(typeof duplicateOf==='string'&&slugOK.test(duplicateOf)&&query,'記事を確認してください。')
    return json({duplicate:(await matching(db,query,duplicateOf)).length>0})
  }
  const states={original:"e.slug='button-support'",draft:'e.published IS NULL',live:'e.published IS NOT NULL',
    changed:'e.published IS NOT NULL AND e.dirty=1'}
  check(Number.isSafeInteger(page)&&page>=1&&page<=1000000 &&
    (mode===''||typeof mode==='string'&&Object.hasOwn(states,mode)) &&
    (area===''||domains.includes(area)) && (topic===''||topic==='none'||terms.has(topic)) &&
    ['updated','popular'].includes(sort),'絞り込み条件を確認してください。')
  const filters=[],args=[]
  if(mode)filters.push(states[mode])
  if(area){filters.push("EXISTS (SELECT 1 FROM json_each(e.draft,'$.areas') WHERE value=?)");args.push(area)}
  if(topic==='none')filters.push("json_extract(e.draft,'$.topic') IS NULL")
  else if(topic){filters.push("json_extract(e.draft,'$.topic')=?");args.push(topic)}
  if(query){
    filters.push("e.slug IN (SELECT value FROM json_each(?))")
    args.push(JSON.stringify(await matching(db,query)))
  }
  const condition=filters.join(' AND ')||'1'
  const where=" WHERE e.slug!='home' AND "+condition
  const size=20
  const stmt=sql=>args.length?db.prepare(sql).bind(...args):db.prepare(sql)
  // Count everything in one pass. The original page belongs in the editable
  // list, but must not count as an article in the dashboard totals.
  const summary=stmt(`SELECT count(*) FILTER (WHERE e.slug!='button-support') AS total,
    count(e.published) FILTER (WHERE e.slug!='button-support') AS live,
    count(*) FILTER (WHERE ${condition}) AS matched FROM entries e WHERE e.slug!='home'`)
  const fields=`SELECT ${titles},json_extract(e.draft,'$.areas') areas,
    e.published IS NOT NULL AS live,e.dirty,e.updated`
  const read=(counts,offset)=>{
    const from=counts?`,COALESCE(a.web_opens,0) web,COALESCE(a.search_opens,0) search
      FROM entries e LEFT JOIN article_opens a ON e.slug=a.slug`:' FROM entries e'
    const order=counts&&sort==='popular'?'COALESCE(a.web_opens+a.search_opens,0) DESC,':''
    return db.prepare(fields+from+where+' ORDER BY '+order+'e.updated DESC,e.slug LIMIT ? OFFSET ?')
      .bind(...args,size,offset)
  }
  const batch=counts=>db.batch([summary,read(counts,(page-1)*size)])
  let data,counts=true
  try{data=await batch(true)}catch{
    // Missing counter table during a staged release: never invent zeroes.
    counts=false
    data=await batch(false)
  }
  const {matched,...overview}=data[0].results[0]
  const current=Math.min(page,Math.max(1,Math.ceil(matched/size)))
  const rows=current===page?data[1].results:(await read(counts,(current-1)*size).all()).results
  const articles=rows.map(r=>({...r,areas:JSON.parse(r.areas||'[]')}))
  const topics=includeTopics?Array.from(terms.values(),({id,title,area})=>({id,title,area})):undefined
  return json({articles,counts,topics,ages:includeTopics?ages:undefined,
    candidateCount:catalogue.size,overview,matched,page:current,size,name:(await siteData(db)).name})
}
async function admin(req,env,path){
  const db=env.DB,post=req.method==='POST'
  const root=path==='/admin'||path==='/admin/'
  if(post){
    check(req.headers.get('Origin')===new URL(req.url).origin&&req.headers.get('X-Scope-Editor')==='1','画面を開き直してください。',403)
    if(path==='/admin/login')return login(req,env)
  }else{
    if(path==='/admin/editor.css')return response(assets.css,'text/css; charset=utf-8')
    if(path==='/admin/access.js')return response(assets.access,'text/javascript; charset=utf-8')
  }
  const auth=await session(req,env)
  if(root&&!post)return response(auth?assets.panel:assets.login,htmlType,200,{'X-Robots-Tag':'noindex, nofollow'})
  if(!auth)return json({error:'もう一度ログインしてください。'},401)
  if(post){
    if(path==='/admin/session')return json({remaining:auth.remaining})
    if(path==='/admin/logout'){
      await db.prepare('DELETE FROM sessions WHERE id=?').bind(auth.id).run()
      return json({ok:true},200,cookie('',0))
    }
    if(path==='/admin/list')return dashboard(db,await req.json())
    if(path==='/admin/save')return save(req,db)
    if(path==='/admin/preview'){
      const data=await req.json()
      const doc=validate(data.doc,data.slug==='home',false)
      return json({html:data.slug==='home'?homeHTML(doc,true):articleHTML(await siteData(db),doc,true)})
    }
  }else{
    if(path==='/admin/candidates'){
      const {results}=await db.prepare("SELECT slug,json_extract(draft,'$.reference') AS reference FROM entries WHERE json_extract(draft,'$.reference') IS NOT NULL").all()
      const assigned=new Map(results.map(a=>[a.reference,a.slug]))
      return json(Array.from(catalogue.values(),r=>({...r,slug:assigned.get(r.reference)})))
    }
    if(path==='/admin/editor.js')return response(assets.editor,'text/javascript; charset=utf-8')
    if(path.startsWith('/admin/media/'))return media(db,path.slice(13),true)
    if(path==='/admin/list'){
      return dashboard(db)
    }
    if(path.startsWith('/admin/edit/')){
      const slug=path.slice(12)
      const row=await db.prepare('SELECT version,draft,published,dirty,updated FROM entries WHERE slug=?').bind(slug).first()
      check(row,'記事が見つかりません。',404)
      const sizes={}
      if(slug!=='home'){
        const {results}=await db.prepare("SELECT id, length(content) AS n FROM media WHERE slug=?").bind(slug).all()
        for(const m of results)sizes[m.id]=Math.ceil(m.n*3/4)
      }
      return json({slug,sizes,version:row.version,doc:JSON.parse(row.draft),published:JSON.parse(row.published),dirty:row.dirty,updated:row.updated})
    }
  }
  throw new Problem('ページが見つかりません。',404)
}
// One browser navigation, one source. The default site policy is no-referrer.
// Only a keyword-result link opts into sending the bare, same-site origin.
function openSource(req){
  const h=req.headers
  if(req.method!=='GET'||h.get('Sec-Fetch-Mode')!=='navigate'||h.get('Sec-Fetch-Dest')!=='document'||
    h.has('Sec-Purpose')||h.has('Purpose')||h.has('X-Moz'))return null
  const site=h.get('Sec-Fetch-Site')
  if(site==='same-origin')return h.get('Referer')===new URL(req.url).origin+'/'?'search':null
  return ['none','cross-site','same-site'].includes(site)?'web':null
}
async function recordOpen(db,slug,source){
  await db.prepare(`INSERT INTO article_opens (slug,web_opens,search_opens)
    SELECT slug,?,? FROM entries WHERE slug=? AND published IS NOT NULL AND listing IS NOT NULL
    ON CONFLICT(slug) DO UPDATE SET
      web_opens=web_opens+excluded.web_opens, search_opens=search_opens+excluded.search_opens`)
    .bind(Number(source==='web'),Number(source==='search'),slug).run()
}
// Keep the established /articles.json format for existing clients. The search
// page needs neither areas nor separate labels for the two manual word lists.
// Validate the exact public representation, including order and dictionary
// changes. Never reuse it based on a timestamp or row count alone.
async function searchIndex(db,req){
  // A temporary SQL sort re-reads the entire public index. Fetch only public
  // values in one snapshot and sort their references. Slugs are ASCII.
  const topic=terms.size?",json_extract(published,'$.topic')":""
  const records=await db.prepare('SELECT slug,updated,listing'+topic+
    ' FROM entries WHERE listing IS NOT NULL AND published IS NOT NULL').raw()
  records.sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:a[0]>b[0]?1:0))
  const rows=records.map(([,,listing,topic])=>{
    const a=enrich(JSON.parse(listing),terms,topic)
    const item=[a.url,a.title,a.headline,a.summary,a.body,[...a.keywords,...a.related]]
    if(a.aliases||a.age)item.push(a.aliases?.A||[],a.aliases?.B||[])
    if(a.age)item.push(a.age)
    return item
  })
  const body=new TextEncoder().encode(JSON.stringify(rows))
  const tag='W/"'+new Uint8Array(await crypto.subtle.digest('SHA-256',body)).toBase64()+'"'
  if(req.headers.get('If-None-Match')===tag)return response(null,jsonType,304,{ETag:tag})
  return response(body,jsonType,200,{ETag:tag})
}
async function articles(db,req){
  const params=new URL(req.url).searchParams
  const popular=params.get('order')==='popular'
  const output=(rows,order)=>response('['+rows.map(r=>r.listing).join(',')+']',jsonType,200,{'X-Scope-Order':order})
  if(popular){
    // Domain cards never need body text, even without the ranking table.
    // Keep the existing headline for older clients. Omit the title only when identical.
    const cards=ranked=>db.prepare(`SELECT json_patch(json_object(
        'url',json_extract(e.listing,'$.url'),
        'headline',json_extract(e.listing,'$.headline'),
        'summary',json_extract(e.listing,'$.summary'), 'areas',json_extract(e.listing,'$.areas')
      ),json_object(
        'title',nullif(json_extract(e.listing,'$.title'),json_extract(e.listing,'$.headline')),
        'age',json_extract(e.listing,'$.age')
      )) AS listing FROM entries e ${ranked?'LEFT JOIN article_opens a ON e.slug=a.slug':''}
      WHERE e.listing IS NOT NULL AND e.published IS NOT NULL
      ORDER BY ${ranked?'COALESCE(a.web_opens+a.search_opens,0) DESC,':''}e.updated DESC,e.slug ASC`).all()
    try{
      const {results}=await cards(true)
      return output(results,'popular')
    }catch{
      // Keep lists available across a staged migration or rollback.
      console.warn('Article ranking unavailable. Showing recent articles.')
      return output((await cards(false)).results,'recent')
    }
  }
  if(params.get('view')==='search')return searchIndex(db,req)
  const expand=terms.size>0
  const columns=expand?"listing,json_extract(published,'$.topic') AS topic":"listing"
  const {results}=await db.prepare('SELECT '+columns+' FROM entries WHERE listing IS NOT NULL AND published IS NOT NULL ORDER BY updated DESC,slug ASC').all()
  if(expand){
    for(const row of results){
      if(!terms.has(row.topic))continue
      const listing=JSON.parse(row.listing)
      const expanded=enrich(listing,terms,row.topic)
      if(expanded!==listing)row.listing=JSON.stringify(expanded)
    }
  }
  return output(results,'recent')
}
async function sitemap(db){
  const {results}=await db.prepare("SELECT slug FROM entries WHERE published IS NOT NULL AND slug!='home' ORDER BY slug").all()
  const urls=[siteRoot,...notices.map(p=>siteRoot+p.id+'.html'),...results.filter(r=>slugOK.test(r.slug)).map(r=>siteRoot+r.slug+'.html')]
  return response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    urls.map(u=>'<url><loc>'+u+'</loc></url>').join('\n')+'\n</urlset>','application/xml; charset=utf-8')
}
async function dispatch(req,env,ctx){
  const path=new URL(req.url).pathname,db=env.DB
  check(['GET','HEAD','POST'].includes(req.method),'許可されていない操作です。',405)
  if(path==='/admin'||path.startsWith('/admin/'))return admin(req,env,path)
  check(req.method!=='POST','許可されていない操作です。',405)
  if(path==='/'||path==='/index.html')return response(homeHTML(await siteData(db)))
  if(path==='/robots.txt')return response('User-agent: *\nDisallow: /admin\nDisallow: /articles.json\nSitemap: '+siteRoot+'sitemap.xml\n','text/plain; charset=utf-8')
  if(path==='/sitemap.xml')return sitemap(db)
  const notice=notices.find(p=>path==='/'+p.id+'.html')
  if(notice)return response(noticePage(await siteData(db),notice,notices,siteRoot,assets.articleStyle))
  if(path==='/style.css')return response(assets.legacyCss,'text/css; charset=utf-8')
  if(path==='/search.js')return response(assets.search,'text/javascript; charset=utf-8')
  if(path==='/articles.json')return articles(db,req)
  if(path.startsWith('/media/'))return media(db,path.slice(7),false)
  const slug=path.slice(1,-5)
  if(path.endsWith('.html')&&slugOK.test(slug)){
    const row=await db.prepare('SELECT published FROM entries WHERE slug=?').bind(slug).first()
    if(row?.published){
      const page=response(articleHTML(await siteData(db),JSON.parse(row.published),false,slug))
      const source=openSource(req)
      if(source)ctx.waitUntil(recordOpen(db,slug,source).catch(()=>console.warn('Article count unavailable.')))
      return page
    }
  }
  return response('<!doctype html><html lang="ja"><meta charset="UTF-8"><title>ページが見つかりません</title><p>ページが見つかりません。</p><a href="/">トップページへ戻る</a></html>',htmlType,404)
}
export default {
  async fetch(req,env,ctx){
    try{
      const r=await dispatch(req,env,ctx)
      return req.method==='HEAD'?new Response(null,r):r
    }catch(e){
      const known=e instanceof Problem
    const message=known?e.message:'処理できませんでした。時間をおいてもう一度お試しください。'
      return json({error:message},known?e.status:503)
    }
  }
}

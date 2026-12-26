import {defaults,domains,fields,imageId,normalize} from './model.mjs'
export class Problem extends Error {
  constructor(message,status=400){super(message); this.status=status}
}
export function check(condition,message,status){
  if(!condition)throw new Problem(message,status)
}
function str(s,n,required=false){
  check(typeof s==='string' && s.length<=n && !s.includes('\0'),'未入力の項目、または長すぎる文章があります。')
  check(!required || s.trim(),'公開に必要な項目を入力してください。')
  return s.trim()
}
function tags(values,seen=new Set()){
  check(Array.isArray(values)&&values.length<=500,'キーワードを確認してください。')
  const result=[]
  for(const value of values){
    const term=str(value,80),key=normalize(term)
    if(!key || seen.has(key))continue
    seen.add(key)
    result.push(term)
  }
  check(result.length<=50,'キーワードは50個までです。')
  return result
}
export function validate(doc,home,live){
  check(doc && typeof doc==='object','内容を確認してください。')
  if(home) return Object.fromEntries(Object.keys(defaults).map(k=>[k,str(doc[k],k==='description'||k==='note'?250:50,true)]))
  check(Array.isArray(doc.blocks)&&doc.blocks.length<=160,'記事のブロックは160個までです。')
  const blocks=doc.blocks.map(b=>{
    check(b&&typeof b.type==='string'&&Object.hasOwn(fields,b.type),'未対応の項目があります。')
    const block={type:b.type}
    for(const k of fields[b.type]){
      const limit=k==='href'?2048:['text','items','after'].includes(k)?16000:300
      block[k]=str(b[k],limit,live && (['label','alt'].includes(k) ||
        (k==='text' && b.type!=='example') || (['tips','ordered'].includes(b.type) && k==='items')))
    }
    if(block.type==='link'&&(live||block.href)){
      let url
      try{url=new URL(block.href)}catch{}
      check(url?.protocol==='https:'&&/^https:\/\//i.test(block.href)&&!url.username&&!url.password,
        'リンク先は https:// から始まるURLを入力してください。')
    }
    if(block.type==='image')check(imageId.test(block.id),'画像を選び直してください。')
    return block
  })
  const ids=blocks.filter(b=>b.type==='image').map(b=>b.id)
  check(ids.length<=8 && new Set(ids).size===ids.length,'画像は1記事に8枚までです。')
  const areas=tags(doc.areas)
  check(areas.every(s=>domains.includes(s)),'領域を確認してください。')
  check(!live || areas.length,'関連する領域を1つ以上選んでください。')
  check(!live || blocks.some(b=>!['heading','subheading','image'].includes(b.type)),'記事本文を入力してください。')
  const seen=new Set()
  const data={title:str(doc.title,150,true),headline:str(doc.headline,200,live),
    summary:str(doc.summary,400,live),blocks,areas,keywords:tags(doc.keywords,seen),related:tags(doc.related,seen)}
  if(doc.category)data.category=str(doc.category,60)
  if(doc.cover){
    check(ids.includes(doc.cover),'共有用の画像を選び直してください。')
    data.cover=doc.cover
  }
  if(doc.topic){
    check(typeof doc.topic==='string' && /^T[0-9]{3,8}$/.test(doc.topic),'検索辞書のテーマを選び直してください。')
    data.topic=doc.topic
  }
  check(JSON.stringify(data).length<=65000,'記事が長すぎます。記事を分けてください。')
  return data
}
export async function picture(file){
  check(file && file.size>12 && file.size<=640000,'圧縮後の画像は640KB以内にしてください。',413)
  const data=await file.arrayBuffer(), b=new Uint8Array(data)
  const ascii=(i,n)=>String.fromCharCode(...b.slice(i,i+n))
  const webp=ascii(0,4)==='RIFF' && ascii(8,4)==='WEBP' && ['VP8 ','VP8L','VP8X'].includes(ascii(12,4))
  const jpeg=b[0]===255 && b[1]===216 && b[2]===255 && b.at(-2)===255 && b.at(-1)===217
  check((file.type==='image/webp'&&webp)||(file.type==='image/jpeg'&&jpeg),'画像形式を確認してください。')
  return [file.type,data]
}

import {ages} from './catalogue.mjs'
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
  const blocks=doc.blocks.map((b,index)=>{
    check(b&&typeof b.type==='string'&&Object.hasOwn(fields,b.type),'未対応の項目があります。')
    const block={type:b.type}
    if(b.lead!==undefined){
      check(b.lead===true && index===0 && b.type==='image','先頭画像は記事の一番上に1枚だけ指定してください。')
      block.lead=true
    }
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
  if(doc.age){
    check(ages.includes(doc.age),'対象年齢を確認してください。')
    data.age=doc.age
  }
  if(doc.reference){
    check(typeof doc.reference==='string'&&/^RS-[0-9]{3}$/.test(doc.reference),'管理番号を確認してください。')
    data.reference=doc.reference
  }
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
// Validate the containers produced by canvas, before sending bytes to D1.
// These are bounded structural checks, not a substitute for a full decoder.
function jpegDimensions(b){
  if(b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217)return
  const u16=i=>b[i]*256+b[i+1]
  let size
  for(let p=2;p+4<b.length;){
    if(b[p++]!==255)return
    while(b[p]===255)p++
    const marker=b[p++],n=u16(p)
    if(!n||n<2||p+n>b.length-2)return
    if([0xc0,0xc1,0xc2].includes(marker)){
      if(size||n<11||b[p+2]!==8||n!==8+3*b[p+7])return
      size=[u16(p+5),u16(p+3)]
    }
    if(marker===0xda){
      if(n<8||n!==6+2*b[p+2]||p+n>=b.length-2)return
      return size
    }
    p+=n
  }
}
function webpDimensions(b){
  const text=i=>String.fromCharCode(...b.subarray(i,i+4))
  const u24=i=>b[i]+256*b[i+1]+65536*b[i+2]
  const u32=i=>u24(i)+16777216*b[i+3]
  if(text(0)!=='RIFF'||text(8)!=='WEBP'||u32(4)!==b.length-8)return
  let canvas,size
  for(let p=12;p<b.length;){
    if(p+8>b.length)return
    const tag=text(p),n=u32(p+4),i=p+8
    p=i+n+(n%2)
    if(p>b.length||tag==='ANIM'||tag==='ANMF')return
    if(tag==='VP8X'){
      if(i!==20||n!==10||(b[i]&2))return
      canvas=[u24(i+4)+1,u24(i+7)+1]
    }else if(tag==='VP8 '){
      if(size||n<=10||(b[i]&1)||u24(i+3)!==0x2a019d)return
      size=[(b[i+6]+256*b[i+7])&16383,(b[i+8]+256*b[i+9])&16383]
    }else if(tag==='VP8L'){
      if(size||n<=5||b[i]!==0x2f||b[i+4]>>5)return
      const bits=u32(i+1)
      size=[(bits&16383)+1,((bits>>>14)&16383)+1]
    }
  }
  if(canvas&&canvas.some((n,i)=>size?.[i]!==n))return
  return size
}
export async function picture(file){
  check(file instanceof Blob&&file.size>12&&file.size<=640000,'圧縮後の画像は640KB以内にしてください。',413)
  const data=await file.arrayBuffer(),b=new Uint8Array(data)
  const size=file.type==='image/webp'?webpDimensions(b):file.type==='image/jpeg'?jpegDimensions(b):null
  check(size,'画像形式を確認してください。画像を選び直してから保存してください。')
  check(size.every(n=>n>0&&n<=1600),'画像の長辺は1,600ピクセル以内にしてください。')
  return [file.type,data]
}

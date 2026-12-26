import {domains,normalize} from './model.mjs'

// Extracts exactly the seven editorial columns. Kept outside the public client.
export function candidates(rows){
  const result=new Map(),titles=new Set()
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==7||row.some(s=>typeof s!=='string'||!s.trim()))
      throw Error('記事候補の7項目を確認してください。')
    const [reference,title,area,other,words,age,priority]=row
    const areas=[area,...other.split(/\r?\n/)],keywords=words.split('、').map(s=>s.trim())
    if(!/^RS-[0-9]{3}$/.test(reference)||result.has(reference)||titles.has(normalize(title))||
      title.length>150||!areas.every(a=>domains.includes(a))||new Set(areas).size!==areas.length||
      keywords.length!==10||new Set(keywords.map(normalize)).size!==10||
      keywords.some(s=>!s||s.length>80)||!ages.includes(age)||!['高','中','低'].includes(priority))
      throw Error('記事候補に重複または不正な値があります。')
    result.set(reference,{reference,title,areas,keywords,age,priority})
    titles.add(normalize(title))
  }
  return result
}

export const ages=['1歳','2歳','3歳','4歳','5歳','6歳（就学前）','小学1年生']
for(let i=1;i<=5;i++){
  for(let j=i+1;j<=5;j++)ages.push(i+'～'+j+'歳')
  ages.push(i+'歳～就学前',i+'歳～小学1年生')
}

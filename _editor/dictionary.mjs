import {domains,normalize} from './model.mjs'

// The original CSV can contain quoted commas, doubled quotes and CRLF.
function rows(csv){
  const rows=[]
  let fields=[],value='',quoted=false
  for(let i=0;i<csv.length;i++){
    const c=csv[i]
    if(c==='"'){
      if(quoted && csv[i+1]==='"'){value+='"';i++}
      else quoted=!quoted
    }else if(!quoted && [',','\n','\r'].includes(c)){
      fields.push(value);value=''
      if(c!==','){
        if(fields.length>1 || fields[0])rows.push(fields)
        fields=[]
        if(c==='\r' && csv[i+1]==='\n')i++
      }
    }else value+=c
  }
  if(quoted)throw Error('検索辞書の引用符が閉じていません。')
  if(fields.length || value)rows.push([...fields,value])
  return rows
}

export function compileDictionary(input){
  const [header,...data]=rows(input.replace(/^\uFEFF/,''))
  const expected=['キーワードID','記事仮番号','記事タイトル','主領域','関連領域','検索キーワード','キーワードの種類','関連度','検索時の注意点']
  if(header?.length!==expected.length || expected.some((s,i)=>header[i]!==s) || !data.length)
    throw Error('検索辞書の列名やデータを確認してください。')
  const byTitle=new Map(),ids=new Map()
  for(const [i,record] of data.entries()){
    const [,id,title,area,,term,,level]=record
    const name=normalize(title||''),word=normalize(term||'')
    const prior=byTitle.get(name)
    if(record.length!==header.length || !id || !name || !word || word.length>80 ||
      !domains.includes(area) || !['A','B','C'].includes(level) ||
      (prior&&(prior.id!==id || prior.area!==area)) || (ids.has(id)&&ids.get(id).name!==name))
      throw Error('検索辞書のデータに矛盾があります。行番号 '+(i+2))
    ids.set(id,{name,title})
    const item=prior||{id,area,terms:new Map()}
    const previous=item.terms.get(word)
    if(!previous || level<previous)item.terms.set(word,level)
    byTitle.set(name,item)
  }
  const stats={rows:data.length,articles:byTitle.size,A:0,B:0,C:0}
  const entries=[]
  for(const {id,area,terms} of byTitle.values()){
    const entry={id,title:ids.get(id).title,area,A:[],B:[]}
    for(const [word,level] of terms){
      stats[level]++
      // Indirect terms require manual context. Never use them by themselves.
      if(level!=='C')entry[level].push(word)
    }
    entries.push([id,entry])
  }
  return {entries,stats}
}

// Only an explicit editorial selection can connect this stable article URL
// to a dictionary topic. Never send the internal ID to public readers.
export function enrich(listing,bank,topic){
  const item=bank.get(topic)
  if(!item || !listing.areas.includes(item.area))return listing
  const used=new Set([listing.title,listing.headline,...listing.keywords,...listing.related].map(normalize))
  const aliases={A:item.A.filter(k=>!used.has(k)),B:item.B.filter(k=>!used.has(k))}
  return {...listing,aliases}
}

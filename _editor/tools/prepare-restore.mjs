// Offline only. Accept the single-row INSERT format of Wrangler's D1 export.
// Never execute SQL, connect to Cloudflare or overwrite an existing file.
import {createReadStream} from 'node:fs'
import {open,unlink} from 'node:fs/promises'
import {createInterface} from 'node:readline'
import {Readable} from 'node:stream'

const layouts={
  media:['id','slug','mime','content'],
  entries:['slug','version','draft','published','listing','dirty','updated']
}
const quote=s=>"'"+s.replaceAll("'","''")+"'"
function splitInsert(line){
  const match=/^INSERT INTO "(media|entries)"\s*\(([^)]+)\)\s*VALUES\s*\((.*)\);\s*$/i.exec(line)
  const table=match?.[1],cols=layouts[table]
  const invalid=()=>{throw Error('想定外の長いSQLです。表、列順と書き出し形式を確認してください。')}
  if(!cols||match[2].replace(/\s/g,'')!==cols.map(c=>'"'+c+'"').join(','))invalid()
  const input=match[3],values=[]
  // Only quoted strings (with doubled apostrophes), integers and NULL.
  const token=/\s*('(?:[^']|'')*'|NULL|-?\d+)\s*(,|$)/y
  for(const _ of cols){
    const part=token.exec(input)
    if(!part||Boolean(part[2])!==(values.length+1<cols.length))invalid()
    values.push(part[1])
  }
  if(token.lastIndex!==input.length||!/^'[a-z0-9-]{1,64}'$/.test(values[0]))invalid()
  const updates=[]
  for(const i of table==='media'?[3]:[2,3,4]){
    if(values[i]==='NULL')continue
    if(!values[i].startsWith("'"))invalid()
    const text=values[i].slice(1,-1).replaceAll("''","'")
    if(table==='media'&&!/^[A-Za-z0-9+/]+=*$/.test(text))invalid()
    const chunks=table==='media'?/.{1,80000}/g:/.{1,16000}/gsu
    for(const [part] of text.matchAll(chunks)){
      const column=cols[i]
      updates.push('UPDATE '+table+' SET '+column+'='+column+'||'+quote(part)+' WHERE '+cols[0]+'='+values[0]+';')
    }
    values[i]="''"
  }
  const sql=['INSERT INTO '+table+' ('+cols.join(',')+') VALUES ('+values.join(',')+');',...updates]
  if(sql.some(s=>Buffer.byteLength(s)>90000))invalid()
  return sql.join('\n')
}

export async function prepare(source,destination){
  const dest=await open(destination,'wx',0o600)
  let count=0,n=0
  try{
    const bytes=Readable.toWeb(createReadStream(source))
    const input=Readable.fromWeb(bytes.pipeThrough(new TextDecoderStream('utf-8',{fatal:true})))
    try{
      for await(const line of createInterface({input,crlfDelay:Infinity})){
        n++
        const large=Buffer.byteLength(line)>90000
        await dest.writeFile((large?splitInsert(line):line)+'\n')
        if(large)count++
      }
    }finally{input.destroy()}
    if(!n)throw Error('空のファイルです。')
    await dest.close()
    return count
  }catch(e){
    await dest.close()
    await unlink(destination)
    throw Error('読み込み位置 '+n+' 行目。'+e.message)
  }
}

if(import.meta.main){
  const [source,destination]=process.argv.slice(2)
  if(!source||!destination?.endsWith('.restore.sql'))throw Error('入力SQLと新規出力先（.restore.sql）を指定してください。')
  console.log('分割した行数',await prepare(source,destination))
}

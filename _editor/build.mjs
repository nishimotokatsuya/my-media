// Derive the templates and the initial, editable article from the existing site.
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs'
import {candidates} from './catalogue.mjs'
import {parseNotices} from './notices.mjs'
import {compileDictionary} from './dictionary.mjs'
import {fileURLToPath} from 'node:url'
import {listing, defaults} from './model.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=file=>readFileSync(file,'utf8')
const home=read('../index.html'), article=read('../button-support.html')
const get=(s,re)=>{const hit=s.match(re); if(!hit) throw Error('Template changed: '+re); return hit[1].trim().replace(/\s+/g,' ')}
const list=s=>[...s.matchAll(/<li>([^<]*)<\/li>/g)].map(m=>m[1])
const section=id=>get(article,new RegExp('<h2 id="'+id+'">[\\s\\S]*?<\\/h2>([\\s\\S]*?)<\\/section>'))
const heading=id=>get(article,new RegExp('<h2 id="'+id+'">([^<]+)'))
const moves=section('movements')
const blocks=[
  {type:'heading',text:heading('movements')},
  {type:'paragraph',text:get(moves,/<p>(.*?)<\/p>/)},
  ...[...moves.matchAll(/<div class="ability">(.*?)<\/div>/g)].map(([,s])=>({
    type:'ability',label:get(s,/<h3>(.*?)<\/h3>/),text:get(s,/<p>(.*?)<\/p>/)
  })),
  {type:'note',text:get(moves,/<p class="lead-note">(.*?)<\/p>/)},
  {type:'heading',text:heading('practice')},
  ...[...section('practice').matchAll(/<div class="case">(.*?)<\/div>/g)].map(([,s])=>({
    type:'example',label:get(s,/<h3>(.*?)<\/h3>/),text:get(s,/<p>(.*?)<\/p>/),
    badge:get(s,/<span class="tool-label">(.*?)<\/span>/),items:list(s).join('\n'),
    after:get(s,/<\/ul> *<p>(.*?)<\/p>/)
  })),
  {type:'heading',text:heading('tips')},
  {type:'tips',items:list(section('tips')).join('\n')},
  {type:'caution',text:get(article,/<aside class="caution">([\s\S]*?)<\/aside>/)}
]
if (blocks.length!==16 || blocks.some(b=>b.type==='example'&&!b.items)) throw Error('Check article migration')
const seed={title:get(article,/<h1>(.*?)<\/h1>/),headline:heading('movements'),
  summary:get(article,/<meta name="description" content="([^"]+)"/),
  areas:list(section('domains')),keywords:list(section('keywords')),
  related:['ぼたん','ボタンかけ','服の着脱','衣服の着脱','指先の使い方'],blocks}
const quote=v=>"'"+JSON.stringify(v).replaceAll("'","''")+"'"
function insert(slug,doc,idx){
  return 'INSERT OR IGNORE INTO entries (slug,version,draft,published,listing,dirty,updated) VALUES ('+
    ["'"+slug+"'",1,quote(doc),quote(doc),idx?quote(idx):'NULL',0,'unixepoch()*1000'].join(',')+');\n'
}
mkdirSync('.build',{recursive:true})
const catalogue='private/candidates.json'
const options=existsSync(catalogue)?[...candidates(JSON.parse(read(catalogue)))]:[]
if(process.env.REQUIRE_CANDIDATES==='1'&&options.length!==500)throw Error('記事候補500件を確認できません。')
const notices=process.env.INCLUDE_APPROVED_NOTICES==='1'?parseNotices(JSON.parse(read('private/approved-notices.json'))):[]
writeFileSync('.build/editorial.mjs','export const catalogue=new Map('+JSON.stringify(options)+')\nexport const notices='+JSON.stringify(notices)+'\n')
console.log('Editor candidates:',options.length,'Approved notices:',notices.length)
const path='private/keywords.csv'
const dictionary=existsSync(path)?compileDictionary(read(path)):null
if(!dictionary && process.env.REQUIRE_DICTIONARY==='1')throw Error('非公開の検索辞書がありません。')
console.log('Search dictionary:',dictionary?.stats??'not supplied')
writeFileSync('.build/terms.mjs','export default new Map('+JSON.stringify(dictionary?.entries||[])+')\n')
writeFileSync('.build/init.sql',read('schema.sql')+'\n'+read('migrations/0001_article_opens.sql')+'\n'+
  insert('home',defaults)+insert('button-support',seed,listing('button-support',seed)))
const bundle={
  home:home.replace(/<script>[\s\S]*?<\/script>/,'<script src="/search.js" defer></script>'),
  legacyCss:read('../style.css'),articleStyle:getStyle(article), search:read('search.js'), editor:read('editor.js'),
  css:read('editor.css'), panel:read('panel.html'),login:read('login.html'),access:read('access.js')
}
function getStyle(html){return html.match(/<style>([\s\S]+?)<\/style>/)[1]}
writeFileSync('.build/assets.mjs','export default '+JSON.stringify(bundle)+'\n')

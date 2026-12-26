import assert from 'node:assert/strict'
import {candidates} from '../catalogue.mjs'
import {pages,parseNotices,noticePage,navigation} from '../notices.mjs'

const row=['RS-999','テストタイトル','健康・生活','運動・感覚','あ、い、う、え、お、か、き、く、け、こ','2～5歳','中']
assert.equal(candidates([row]).get(row[0]).keywords.length,10)
for(const data of [[row,row],[row.slice(1)],[row,[...row.toSpliced(0,1,'RS-998')]],
  [row.toSpliced(4,1,'あ、ア、う、え、お、か、き、く、け、こ')],[row.toSpliced(5,1,'成人')]])
  assert.throws(()=>candidates(data))

const example={
  approved:true,operator:'架空のテスト名義',contact:'https://example.invalid/contact',date:'2026-12-26',
  text:Object.fromEntries(pages.map(([id])=>[id,'## 表示試験\n\nテストのために作成した無効な見本の本文です。<tag>']))
}
assert.equal(navigation([]),'')
for(const data of [{approved:false},{contact:''},{contact:'連絡先未定'},{operator:'非公開'},
  {date:'2026-02-29'},{text:{}},{text:{...example.text,privacy:'要入力 '+example.text.privacy}}])
  assert.throws(()=>parseNotices({...example,...data}))
const list=parseNotices(example)
assert.equal(list.length,5)
for(const p of list){
  const html=noticePage({name:'表示確認'},p,list,'https://example.invalid/','')
  assert.ok(html.includes('<h2>表示試験</h2>')&&html.includes('&lt;tag&gt;'))
  assert.ok(!html.includes('<tag>'))
  for(const [key] of pages)assert.ok(html.includes('href="/'+key+'.html"'))
}
console.log('Candidate input and notice publication checks passed.')

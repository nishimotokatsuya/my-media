export const domains = ['健康・生活','運動・感覚','認知・行動','言語・コミュニケーション','人間関係・社会性']
export const keys = ['health-life','motor-sensory','cognition-behavior','language-communication','relationships-social']
export const defaults = {
  name: '療育スコープ', heading: '記事を検索する', placeholder: '知りたいこと・困っていることを入力',
  button: '検索', note: 'サイト内のすべての記事から検索できます。', areas: '療育の5領域から探す',
  description: '療育に関する情報を、知りたいことや療育の5領域から探せるサイトです。'
}
export const fields = {
  heading:['text'], paragraph:['text'], ability:['label','text'], subheading:['text'],
  example:['label','text','badge','items','after'], tips:['items'], note:['text'], caution:['text'],
  strong:['text'], ordered:['items'], link:['label','href'], image:['id','alt','caption']
}
export const imageId = /^[a-f0-9]{32}$/
export const slugOK = /^(button-support|post-[a-f0-9]{20})$/
export function listing(slug, doc) {
  const {title,headline,summary,keywords,related,areas}=doc
  const body=doc.blocks.flatMap(b => fields[b.type].filter(k=>k!=='id'&&k!=='href').map(k=>b[k])).join('\n')
  return {url:'/'+slug+'.html',title,headline,summary,keywords,related,areas,body,...(doc.age?{age:doc.age}:{})}
}
export const normalize=s=>s.normalize('NFKC').toLocaleLowerCase('ja').replace(/\s+/g,'').replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96))

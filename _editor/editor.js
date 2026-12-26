'use strict'
const $=s=>document.querySelector(s)
const byId=id=>document.getElementById(id)
const normalize=s=>s.normalize('NFKC').toLocaleLowerCase('ja').replace(/\s+/g,'').replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96))
const el=(tag,cls,text)=>{
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(text)node.textContent=text
  return node
}
const uid=()=>crypto.randomUUID().replaceAll('-','')
const button=(text,fn,cls='',hint='')=>{
  const b=el('button',cls,text)
  if(hint){b.title=hint;b.setAttribute('aria-label',hint)}
  b.onclick=fn
  return b
}
const api=window.scopeApi
setup()

function setup(){
  const fieldNames={name:'サイト名',description:'サイトの説明文',heading:'検索欄の見出し',
    placeholder:'入力欄の案内文',button:'検索ボタンの文字',note:'検索欄の説明文',areas:'5領域の見出し'}
  const types={paragraph:'本文',heading:'見出し',subheading:'小見出し',image:'画像',
    strong:'太字の段落',ordered:'番号付きリスト',link:'リンク',tips:'箇条書き',ability:'解説カード',example:'事例カード',note:'補足',caution:'注意書き'}
  const fields={paragraph:['text'],heading:['text'],subheading:['text'],ability:['label','text'],
    example:['label','text','badge','items','after'],strong:['text'],ordered:['items'],link:['label','href'],tips:['items'],note:['text'],caution:['text'],image:['alt','caption']}
  const labels={href:'リンク先（https:// から始まるURL）',label:'見出し',text:'文章',badge:'リストの見出し',items:'箇条書き（1行に1項目）',after:'リストの後の文章',
    alt:'画像の説明（読み上げ用・公開時必須）',caption:'画像下の説明文（任意）'}
  const domains=['健康・生活','運動・感覚','認知・行動','言語・コミュニケーション','人間関係・社会性']
  const files=new Map()
  let entry,home=false,changed=false,busy=false,timer,insertAt,replacing,asLead
  const msg=(text,bad=false)=>{
    clearTimeout(timer)
    const out=$('#notice')
    out.className=bad?'error':''
    out.textContent=text
    out.hidden=false
    timer=setTimeout(()=>out.hidden=true,bad?8500:3200)
  }
  const run=async fn=>{
    if(busy)return
    busy=true
    $('main').inert=true
    try{await fn()}catch(e){msg(e.message,true)}
    finally{busy=false;$('main').inert=false}
  }
  function cleanup(){
    for(const {url} of files.values())URL.revokeObjectURL(url)
    files.clear()
  }
  function state(live,dirty){return live?(dirty?'公開中・下書きあり':'公開中'):'下書き'}
  function color(live,dirty){return live?(dirty?'blue':'green'):''}
  let page=1,counts=false,topics=[],loaded=false,request=0,debounce
  const original=a=>a.slug==='button-support'
  const views=a=>a.web+a.search
  const num=n=>n.toLocaleString('ja-JP')
  function list(data){
    const {articles,overview,matched,size}=data
    page=data.page
    counts=data.counts
    $('#from-candidates').hidden=!data.candidateCount
    if(data.ages&&!loaded)$('#age').replaceChildren(option('','指定しない'),...data.ages.map(a=>option(a,a)))
    if(data.topics){
      topics=data.topics
      loaded=true
      const select=$('#filter-topic')
      select.hidden=!topics.length
      for(const t of topics)select.append(option(t.id,t.id+'　'+t.title))
    }
    $('#sort').disabled=!counts
    if(!counts)$('#sort').value='updated'
    $('#count-note').textContent=counts?'閲覧数は集計開始後の概数です。外部・直接とサイト内検索から記事を開いた回数を合計します。領域一覧からの閲覧とプレビューは含みません。':'閲覧数を取得できません。記事の編集は続けられます。'
    $('#brand').textContent=data.name
    $('#overview').textContent='記事 '+num(overview.total)+'件　公開中 '+num(overview.live)+'件　下書きのみ '+num(overview.total-overview.live)+'件'
    const max=Math.max(1,Math.ceil(matched/size)),start=(page-1)*size
    $('#total').textContent=matched?'一覧 '+num(matched)+'件中 '+num(start+1)+'〜'+num(start+articles.length)+'件':'一覧 0件'
    $('#pages').hidden=max===1
    $('#page').textContent=page+' / '+max
    $('#prev').disabled=page===1
    $('#next').disabled=page===max
    const dest=$('#list')
    dest.replaceChildren()
    if(!overview.total&&$('#clear').hidden){
      const empty=el('div','empty')
      empty.append(el('h2','','最初の記事を書いてみましょう'),
        el('p','muted','「＋ 新しい記事」から始めます。タイトルだけでも下書き保存でき、公開するまで読者には見えません。'))
      dest.append(empty)
    }
    for(const a of articles){
      const item=el('article','row'),words=el('div')
      if(original(a))words.append(el('small','original','既存ページ（記事数の対象外）'))
      words.append(el('p','',a.title))
      if(a.liveTitle&&a.liveTitle!==a.title)words.append(el('small','','公開中のタイトル　'+a.liveTitle))
      words.append(el('small','','更新　'+date(a.updated)+(a.areas.length?'　'+a.areas.join(' / '):'')))
      if(counts)words.append(el('small','views','閲覧 '+num(views(a))+'回（外部・直接 '+num(a.web)+'回、サイト内検索 '+num(a.search)+'回）'))
      if(a.reference)words.append(el('small','', '管理番号　'+a.reference))
      item.append(words,el('span','chip '+color(a.live,a.dirty),state(a.live,a.dirty)),
        button('編集する',()=>open(a.slug)))
      dest.append(item)
    }
    if(!dest.children.length)dest.append(el('p','muted','該当する記事がありません。絞り込みを解除してみてください。'))
  }
  function filters(){
    return {q:$('#filter').value,mode:$('#filter-state').value,area:$('#filter-area').value,topic:$('#filter-topic').value}
  }
  async function loadPage(next,id){
    const params={...filters(),sort:$('#sort').value,page:next,includeTopics:!loaded}
    const data=await api('list',JSON.stringify(params))
    if(id!==request)return
    list(data)
    $('#list').inert=false
    $('#list').removeAttribute('aria-busy')
  }
  function refresh(next=1,delay=0){
    clearTimeout(debounce)
    const id=++request
    $('#clear').hidden=!Object.values(filters()).some(Boolean)
    $('#list').inert=true
    $('#list').setAttribute('aria-busy','true')
    $('#prev').disabled=$('#next').disabled=true
    $('#total').textContent='読み込んでいます…'
    debounce=setTimeout(async()=>{
      try{await loadPage(next,id)}
      catch(e){
        if(id!==request)return
        $('#list').inert=false
        $('#list').removeAttribute('aria-busy')
        $('#total').textContent='一覧を更新できませんでした。'
        $('#list').replaceChildren(button('再読み込み',()=>refresh(next)))
        $('#pages').hidden=true
        msg(e.message,true)
      }
    },delay)
  }
  function turn(n){refresh(page+n);$('#dashboard').scrollIntoView({block:'start'})}
  function option(id,text){
    const item=el('option','',text);item.value=id;return item
  }
  for(const name of domains)$('#filter-area').append(option(name,name))
  $('#filter-state').onchange=$('#filter-area').onchange=$('#filter-topic').onchange=$('#sort').onchange=()=>refresh()
  $('#clear').onclick=()=>{
    $('#filter').value=$('#filter-state').value=$('#filter-area').value=$('#filter-topic').value=''
    refresh()
  }
  $('#prev').onclick=()=>turn(-1)
  $('#next').onclick=()=>turn(1)
  function topicChoice(d){
    const select=$('#topic'),hint=$('#topic-hint')
    select.replaceChildren(option('','連携しない'))
    for(const t of topics)select.append(option(t.id,t.id+'　'+t.title))
    if(d.topic&&!topics.some(t=>t.id===d.topic))select.append(option(d.topic,d.topic+'（辞書を確認できません）'))
    $('#topic-label').hidden=hint.hidden=!topics.length&&!d.topic
    select.value=d.topic||''
    function explain(){
      const t=topics.find(t=>t.id===select.value)
      hint.textContent=t?t.title+' ／ 主領域「'+t.area+'」を選ぶと、公開時に関連語も検索に使われます。':
        select.value?'選んだテーマが見つかりません。再選択または連携を解除してください。':'同じ困りごとを扱う場合だけ選んでください。手入力のキーワードだけでも公開できます。'
    }
    select.onchange=()=>{if(select.value)d.topic=select.value;else delete d.topic;explain();mark()}
    explain()
  }
  $('#suggest').onclick=()=>{
    const d=entry.doc
    const before=[d.headline,d.summary]
    const text=d.blocks.filter(b=>b.type==='paragraph'||b.type==='note'||b.type==='ability').map(b=>b.text.trim()).find(Boolean)
    if(!d.headline.trim()&&d.title.trim())d.headline=$('#headline').value=d.title.trim()
    if(!d.summary.trim()&&text){
      const chars=Array.from(text.replace(/\s+/g,' '))
      d.summary=$('#summary').value=chars.slice(0,100).join('')+(chars.length>100?'…':'')
    }
    if(before[0]!==d.headline||before[1]!==d.summary)mark()
    if(!d.headline.trim()||!d.summary.trim())msg('タイトルと本文の文章を入力するか、空欄に直接入力してください。',true)
    status()
  }
  function date(n){return new Date(n).toLocaleString('ja-JP',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tokyo'})}
  function dashboard(){
    run(async()=>{
      clearTimeout(debounce)
      await loadPage(page,++request)
      cleanup()
      $('#dashboard').hidden=false
      $('#edit').hidden=true
      changed=false
      $('#notice').hidden=true
      window.scrollTo(0,0)
    })
  }
  let savedImages=[]
  function rememberImages(){
    savedImages=[...(entry.doc.blocks||[]),...(entry.published?.blocks||[])].filter(b=>b.type==='image').map(b=>b.id)
  }
  let candidates=[]
  $('#from-candidates').onclick=()=>run(async()=>{
    candidates=await api('candidates')
    $('#candidate-query').value=''
    showCandidates()
    $('#candidates').showModal()
    $('#candidate-query').focus()
  })
  $('#cancel-candidate').onclick=()=>$('#candidates').close()
  $('#candidate-query').oninput=showCandidates
  function showCandidates(){
    const terms=$('#candidate-query').value.trim().split(/\s+/).map(normalize)
    const hits=candidates.filter(r=>{
      const fields=[r.reference,r.title,r.age,...r.areas,...r.keywords].map(normalize)
      return terms.every(term=>fields.some(s=>s.includes(term)))
    })
    const list=$('#candidate-list'),more=$('#candidate-more')
    list.replaceChildren()
    $('#candidate-count').textContent=hits.length?'該当 '+hits.length+'件':'該当する候補がありません。検索語を減らしてみてください。'
    let shown=0
    function append(){
      const start=shown
      for(const item of hits.slice(start,start+20)){
        const row=el('div','candidate'),info=el('div')
        info.append(el('small','muted',item.reference+'　'+item.age+'　'+item.areas[0]),el('p','',item.title))
        const label=item.slug?'編集を再開':'選択'
        const choose=button(label,()=>{
          $('#candidates').close()
          open(item.slug,item)
        },'',label+'　'+item.reference+' '+item.title)
        row.append(info,choose);list.append(row);shown++
      }
      more.hidden=shown===hits.length
      if(start)list.children[start].querySelector('button').focus()
    }
    more.onclick=append
    append()
  }
  function open(slug,candidate){
    run(async()=>{
      const data=slug?await api('edit/'+slug):{
        slug:'post-'+uid().slice(0,20),version:0,published:null,dirty:1,
        doc:{title:'',headline:'',summary:'',areas:[],keywords:[],related:[],blocks:[{type:'paragraph',text:''}]}
      }
      if(candidate&&!slug){
        const {title,areas,keywords,reference,age}=candidate
        Object.assign(data.doc,{title,areas:[...areas],related:[...keywords],reference,age})
      }
      entry=data
      rememberImages()
      home=entry.slug==='home'
      changed=!!candidate&&!slug
      render()
      window.scrollTo(0,0)
    })
  }
  function status(){
    const live=!!entry.published
    const liveDoc=entry.published
    $('#dates').hidden=home||!live||!liveDoc?.modifiedAt
    $('#dates').textContent=liveDoc?.modifiedAt?
      (liveDoc.publishedAt?'公開　'+date(liveDoc.publishedAt)+'　':'')+'公開版更新　'+date(liveDoc.modifiedAt):''
    $('#entry-id').hidden=home
    $('#entry-id').textContent=home?'':(entry.doc.reference?'管理番号　'+entry.doc.reference+'　':'')+'記事ID　'+entry.slug
    $('#state').textContent=changed?'未保存':state(live,entry.dirty)
    $('#state').className='chip '+color(live,entry.dirty||changed)
    $('#detail').textContent=changed?'入力中の変更はまだ保存されていません。':
      entry.updated?'最終保存　'+date(entry.updated):'まずはタイトルを入力して下書き保存できます。'
    $('#edit-title').textContent=home?'サイトの文言':entry.version?'記事の編集':'新しい記事'
    $('#publish').textContent=live?'更新を公開':'公開する'
    $('#live').hidden=!live
    $('#live').href=home?'/':'/'+entry.slug+'.html'
    $('#unpublish').hidden=home||!live
    $('#reset').hidden=!live||!(entry.dirty||changed)
  }
  function mark(){if(!changed){changed=true;status()}}
  function field(container,obj,key,label,multi,max){
    const wrap=el('label','',label)
    const control=el(multi?'textarea':'input')
    control.maxLength=max
    if(multi)control.rows=2
    control.value=obj[key]||''
    control.oninput=()=>{obj[key]=control.value;mark()}
    wrap.append(control)
    container.append(wrap)
  }
  function render(){
    $('#notice').hidden=true
    $('#dashboard').hidden=true
    $('#edit').hidden=false
    $('#home-fields').hidden=!home
    $('#meta').hidden=home
    $('#content').hidden=home
    const d=entry.doc
    if(home){
      $('#home-fields').replaceChildren()
      for(const [k,s] of Object.entries(fieldNames)){
        const multi=['description','note'].includes(k)
        field($('#home-fields'),d,k,s,multi,multi?250:50)
      }
    }else{
      for(const k of ['title','headline','summary','keywords','related']){
        const input=byId(k), tags=Array.isArray(d[k])
        input.value=tags?d[k].join('、'):d[k]
        input.oninput=()=>{d[k]=tags?input.value.split(/[、,，]/).map(t=>t.trim()).filter(Boolean):input.value;mark()}
      }
      $('#category').value=d.category||''
      $('#category').oninput=()=>{
        const value=$('#category').value.trim()
        if(value)d.category=value
        else delete d.category
        mark()
      }
      $('#age').value=d.age||''
      $('#age').onchange=()=>{
        if($('#age').value)d.age=$('#age').value
        else delete d.age
        mark()
      }
      topicChoice(d)
      $('#areas').replaceChildren()
      for(const name of domains){
        const l=el('label'),c=el('input')
        c.type='checkbox'
        c.checked=d.areas.includes(name)
        c.onchange=()=>{d.areas=c.checked?[...d.areas,name]:d.areas.filter(s=>s!==name);mark()}
        l.append(c,name)
        $('#areas').append(l)
      }
      blocks()
    }
    status()
  }
  function choose(index){insertAt=index;$('#choose').showModal()}
  function file(index,replace,lead=false){
    if(!replace&&entry.doc.blocks.filter(b=>b.type==='image').length>=8)return msg('1記事につき画像は8枚までです。',true)
    insertAt=index
    replacing=replace
    asLead=lead
    $('#file').value=''
    $('#file').click()
  }
  function insert(type,index){
    if(type==='image')return file(index,false)
    const b={type}
    for(const k of fields[type])b[k]=k==='badge'?'使える道具・活動例':''
    entry.doc.blocks.splice(index,0,b)
    mark()
    blocks(index)
  }
  function blocks(active){
    const parent=$('#blocks')
    parent.replaceChildren()
    const arr=entry.doc.blocks,leadCard=$('#lead-card')
    const hasLead=!!arr[0]?.lead
    leadCard.replaceChildren()
    $('#first-image').hidden=hasLead
    $('#lead-help').textContent=hasLead?'タイトルの上に表示します。差し替え後は説明文も確認してください。':
      'タイトルの上に表示します。JPEG・PNG・WebP（20 MB以内）をここにドロップしても追加できます。'
    for(const [i,b] of arr.entries()){
      const card=el('section','block')
      card.dataset.type=b.type
      const name=types[b.type]
      const move=j=>{arr.splice(j,0,arr.splice(i,1)[0]);mark();blocks(j)}
      const ctrl=el('div','row split ctrl'),actions=el('div','row')
      const up=button('↑',()=>move(i-1),'','上へ移動'),down=button('↓',()=>move(i+1),'','下へ移動')
      up.disabled=i===(hasLead?1:0)
      down.disabled=i===arr.length-1
      actions.append(up,down,button('＋',()=>choose(i+1),'','直後に追加'),button('外す',()=>{
        if(!confirm('この'+name+'を編集欄から外しますか？'))return
        arr.splice(i,1)
        mark()
        blocks()
      },'danger'))
      if(!b.lead){
        ctrl.append(el('strong','',name),actions)
        card.append(ctrl)
      }
      if(b.type==='image'){
        const img=el('img')
        img.src=files.get(b.id)?.url||'/admin/media/'+b.id
        img.alt=b.alt||'添付した画像'
        card.append(img)
        if(b.lead){
          const tools=el('div','row ctrl')
          tools.append(button('先頭画像を差し替え',()=>file(0,true,true)),
            button('本文へ移す',()=>{delete b.lead;mark();blocks(0)}),
            button('外す',()=>{
              if(!confirm('先頭画像を編集欄から外しますか？'))return
              arr.shift();mark();blocks();$('#first-image').focus()
            },'danger','先頭画像を外す'))
          card.append(tools)
        }else{
          const tools=el('div','row ctrl')
          tools.append(button('画像を差し替え',()=>file(i,true)))
          if(!hasLead)tools.append(button('先頭画像にする',()=>{b.lead=true;move(0)}))
          card.append(tools)
        }
      }
      for(const k of fields[b.type]){
        const multi=['text','after','items'].includes(k)&&!['heading','subheading'].includes(b.type)
        const label=b.type==='link'&&k==='label'?'リンクの表示名':b.type==='ordered'?'番号付きリスト（1行に1項目）':labels[k]
        field(card,b,k,fields[b.type].length===1&&k==='text'?'':label,multi,k==='href'?2048:multi?16000:300)
        if(fields[b.type].length===1&&k==='text')card.lastChild.lastChild.setAttribute('aria-label',name)
      }
      const target=b.lead?leadCard:parent
      target.append(card)
      if(i===active)card.scrollIntoView({block:'center'})
    }
    const used=new Set(arr.filter(b=>b.type==='image').map(b=>b.id))
    const budget=$('#image-budget')
    const bytes=Array.from(used).reduce((sum,id)=>sum+(files.get(id)?.size||entry.sizes?.[id]||0),0)
    budget.hidden=!used.size
    budget.textContent='編集版の画像 '+used.size+'枚・合計約'+Math.ceil(bytes/1000)+' KB（データベース用の文字列に変換する前）。'+
      (bytes>200000?'500記事を想定した目安の200 KBを超えています。画像を軽くするか、保存前に残り容量を確認してください。':'画像は1記事合計200 KB以内が目安です。')
    const cover=$('#cover')
    $('#cover-label').hidden=!used.size
    if(!used.has(entry.doc.cover))delete entry.doc.cover
    cover.replaceChildren(option('','先頭の画像を使う'))
    let n=0
    for(const id of used)cover.append(option(id,hasLead&&id===arr[0].id?'記事の先頭画像':'本文の画像 '+(++n)+' 枚目'))
    cover.value=entry.doc.cover||''
    cover.onchange=()=>{
      if(cover.value)entry.doc.cover=cover.value
      else delete entry.doc.cover
      mark()
    }
    for(const [id,file] of files)if(!used.has(id)){
      URL.revokeObjectURL(file.url)
      files.delete(id)
    }
  }

  async function resize(input){
    if(input.size>20000000||!['image/jpeg','image/png','image/webp'].includes(input.type))throw Error('20MB以内のJPEG・PNG・WebPを選んでください。')
    const img=new Image(),url=URL.createObjectURL(input)
    img.src=url
    try{
      await img.decode()
      if(img.naturalWidth*img.naturalHeight>64000000)throw Error('画像が大きすぎます。小さい画像を選んでください。')
      const canvas=document.createElement('canvas')
      const ctx=canvas.getContext('2d')
      let scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight))
      for(let i=0;i<6;i++,scale*=.8){
        canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
        canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
        ctx.drawImage(img,0,0,canvas.width,canvas.height)
        let blob=await new Promise(r=>canvas.toBlob(r,'image/webp',.84))
        if(blob?.type!=='image/webp'){
          ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
          ctx.drawImage(img,0,0,canvas.width,canvas.height)
          blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.85))
        }
        if(blob&&blob.size<=640000)return blob
      }
      throw Error('画像を縮小できませんでした。別の画像をお試しください。')
    }finally{URL.revokeObjectURL(url)}
  }
  function attach(input,index,replace,lead){
    if(!input)return
    const arr=entry.doc.blocks
    if(!replace&&arr.filter(b=>b.type==='image').length>=8)return msg('1記事につき画像は8枚までです。',true)
    if(lead && !!arr[0]?.lead!==replace)return msg('先頭画像は1枚までです。差し替えボタンを使ってください。',true)
    return run(async()=>{
      const blob=await resize(input)
      const id=uid()
      files.set(id,{blob,size:blob.size,url:URL.createObjectURL(blob)})
      const old=replace?arr[index]:null
      if(old&&old.id===entry.doc.cover)entry.doc.cover=id
      const block={type:'image',id,alt:old?.alt||'',caption:old?.caption||''}
      if(lead)block.lead=true
      arr.splice(index,replace?1:0,block)
      mark();blocks(index)
    })
  }
  $('#file').onchange=()=>attach($('#file').files[0],insertAt,replacing,asLead)
  const drop=$('#lead')
  drop.ondragover=e=>{e.preventDefault();if(!entry.doc.blocks[0]?.lead)drop.classList.add('over')}
  drop.ondragleave=()=>drop.classList.remove('over')
  drop.ondrop=e=>{
    e.preventDefault()
    drop.classList.remove('over')
    const files=e.dataTransfer.files
    if(files.length!==1)return msg('先頭画像は1枚だけ選んでください。',true)
    attach(files[0],0,false,true)
  }
  function save(action){
    if(!home&&!entry.doc.title.trim()){
      $('#title').focus();return msg('記事タイトルを入力してください。',true)
    }
    if(action==='publish'&&!home){
      const missing=[['#title','記事タイトル'],['#headline','検索結果の見出し'],['#summary','短い説明文']]
      for(const [sel,label] of missing)if(!$(sel).value.trim()){
        $(sel).focus();return msg(label+'を入力してください。',true)
      }
      const noAlt=Array.from(document.querySelectorAll('.block[data-type=image]')).map(n=>n.querySelector('input')).find(input=>!input.value.trim())
      if(noAlt){noAlt.focus();return msg('画像の説明を入力してください。',true)}
      if(entry.doc.topic){
        const topic=topics.find(t=>t.id===entry.doc.topic)
        if(!topic){$('#topic').focus();return msg('検索辞書のテーマを選び直してください。',true)}
        if(!entry.doc.areas.includes(topic.area)){$('#areas input').focus();return msg('主領域「'+topic.area+'」を選ぶか、辞書の連携を解除してください。',true)}
      }
      if(entry.doc.reference&&!entry.doc.age){$('#age').focus();return msg('対象年齢を選んでください。',true)}
      if(!entry.doc.areas.length){$('#areas input').focus();return msg('関連する領域を選んでください。',true)}
    }
    if(action==='unpublish'&&!confirm('公開中の記事を非公開にして、現在の内容を下書きとして保存しますか？'))return
    run(async()=>{
      const form=new FormData()
      const {doc,version,slug}=entry
      if(action==='publish'){
        let duplicate=false
        if(!home){
          const check=await api('list',JSON.stringify({q:doc.title,duplicateOf:slug}))
          duplicate=check.duplicate
        }
        const prompt=home?'現在の編集内容をサイトに公開しますか？':
          (duplicate?'同じタイトルの別の記事があります。\n':'')+
          '「'+doc.title+'」を公開しますか？\n本文と出典、対象年齢、安全性、画像の権利、個人情報を確認し、この版の公開を承認する場合のみ進んでください。'
        if(!confirm(prompt))return
      }
      const saved={...doc}
      if(!home){
        const seen=new Set()
        for(const field of ['keywords','related'])saved[field]=doc[field].filter(word=>{
          const key=normalize(word)
          if(!key||seen.has(key))return false
          seen.add(key);return true
        })
      }
      let removeImages=[]
      if(!home){
        const keep=new Set(doc.blocks.filter(b=>b.type==='image').map(b=>b.id))
        if(action==='draft')for(const b of entry.published?.blocks||[])if(b.type==='image')keep.add(b.id)
        removeImages=[...new Set(savedImages)].filter(id=>!keep.has(id))
        if(removeImages.length&&!confirm('下書きと公開版の両方から外れる画像が'+removeImages.length+'枚あります。元の画像を保管済みですか？ 保存するとこの'+removeImages.length+'枚をサーバーから削除します。'))return
      }
      form.set('entry',JSON.stringify({doc:saved,slug,version,action,removeImages,reviewed:action==='publish'&&!home}))
      for(const b of doc.blocks||[]){
        const file=b.type==='image'&&files.get(b.id)
        if(file?.blob)form.set(b.id,file.blob,'image')
      }
      const result=await api('save',form)
      // Keep the local preview URL, but don't send the same file again.
      // If the save fails the blob is still available for a retry.
      for(const file of files.values())delete file.blob
      Object.assign(entry,result)
      if(!home)for(const field of ['keywords','related']){
        doc[field]=saved[field]
        byId(field).value=saved[field].join('、')
      }
      if(action==='publish'){
        entry.published=structuredClone(doc)
        if(result.reviewedAt)entry.published.reviewedAt=result.reviewedAt
        if(result.publishedAt)entry.published.publishedAt=result.publishedAt
        if(result.modifiedAt)entry.published.modifiedAt=result.modifiedAt
        if(home)$('#brand').textContent=doc.name
      }
      if(action==='unpublish')entry.published=null
      rememberImages()
      changed=false
      status()
      msg({draft:'下書きを保存しました。',publish:'公開しました。',unpublish:'非公開にしました。'}[action])
    })
  }
  const frame=$('#view iframe')
  $('#preview').onclick=()=>run(async()=>{
    const {html}=await api('preview',JSON.stringify({slug:entry.slug,doc:entry.doc}))
    const page=new DOMParser().parseFromString(html,'text/html')
    for(const image of page.images){
      const id=image.getAttribute('src').split('/').pop()
      if(files.has(id)) image.src=files.get(id).url
    }
    for(const a of Array.from(page.links))a.removeAttribute('href')
    frame.srcdoc='<!DOCTYPE html>'+page.documentElement.outerHTML
    $('#view').showModal()
  })
  $('#close').onclick=()=>$('#view').close()
  $('#narrow').onclick=()=>{$('#narrow').textContent=frame.classList.toggle('narrow')?'通常幅':'スマホ幅'}
  $('#first-image').onclick=()=>file(0,false,true)
  $('#save').onclick=()=>save('draft')
  $('#publish').onclick=()=>save('publish')
  $('#unpublish').onclick=()=>save('unpublish')
  $('#reset').onclick=()=>{
    if(!confirm('編集欄を公開中の内容に戻しますか？ 保存するまでは下書きは残ります。'))return
    entry.doc=structuredClone(entry.published)
    mark();render()
  }
  for(const [type,title] of Object.entries(types))$('#types').append(button(title,()=>{$('#choose').close();insert(type,insertAt)}))
  $('#cancel').onclick=()=>$('#choose').close()
  $('#add').append(button('＋ 本文',()=>insert('paragraph',entry.doc.blocks.length)),
    button('＋ 見出し',()=>insert('heading',entry.doc.blocks.length)),
    button('＋ 画像',()=>file(entry.doc.blocks.length,false)),button('＋ その他',()=>choose(entry.doc.blocks.length)))
  const leave=()=>!changed||confirm('保存していない変更を破棄しますか？')
  $('#back').onclick=()=>{if(leave())dashboard()}
  $('#filter').oninput=()=>refresh(1,180)
  $('#new').onclick=()=>open()
  $('#settings').onclick=()=>open('home')
  $('#logout').onclick=()=>{if(leave())run(async()=>{await api('logout','');changed=false;location.replace('/admin/')})}
  window.addEventListener('beforeunload',e=>{if(changed){e.preventDefault();e.returnValue=true}})
  dashboard()
}

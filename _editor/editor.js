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
    tips:'箇条書き',ability:'解説カード',example:'事例カード',note:'補足',caution:'注意書き'}
  const fields={paragraph:['text'],heading:['text'],subheading:['text'],ability:['label','text'],
    example:['label','text','badge','items','after'],tips:['items'],note:['text'],caution:['text'],image:['alt','caption']}
  const labels={label:'見出し',text:'文章',badge:'リストの見出し',items:'箇条書き（1行に1項目）',after:'リストの後の文章',
    alt:'画像の説明（読み上げ用・公開時必須）',caption:'画像下の説明文（任意）'}
  const domains=['健康・生活','運動・感覚','認知・行動','言語・コミュニケーション','人間関係・社会性']
  const files=new Map()
  let entry,home=false,changed=false,busy=false,all=[],timer,insertAt,replacing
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
  function list(){
    const q=$('#filter').value.trim().toLowerCase()
    const dest=$('#list')
    dest.replaceChildren()
    for(const a of all.filter(x=>x.title.toLowerCase().includes(q))){
      const item=el('article','row')
      const words=el('div')
      words.append(el('p','',a.title),el('small','','更新　'+date(a.updated)))
      item.append(words,el('span','chip '+color(a.live,a.dirty),state(a.live,a.dirty)),
        button('編集する',()=>open(a.slug)))
      dest.append(item)
    }
    if(!dest.children.length)dest.append(el('p','muted','該当する記事がありません。'))
  }
  function date(n){return new Date(n).toLocaleString('ja-JP',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tokyo'})}
  function dashboard(){
    run(async()=>{
      const data=await api('list')
      cleanup()
      all=data.articles
      $('#filter').value=''
      $('#brand').textContent=data.name
      list()
      $('#dashboard').hidden=false
      $('#edit').hidden=true
      changed=false
      $('#notice').hidden=true
      window.scrollTo(0,0)
    })
  }
  function open(slug){
    run(async()=>{
      const data=slug?await api('edit/'+slug):{
        slug:'post-'+uid().slice(0,20),version:0,published:null,dirty:1,
        doc:{title:'',headline:'',summary:'',areas:[],keywords:[],related:[],blocks:[{type:'paragraph',text:''}]}
      }
      entry=data
      home=entry.slug==='home'
      changed=false
      render()
      window.scrollTo(0,0)
    })
  }
  function status(){
    const live=!!entry.published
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
  function file(index,replace){
    if(!replace&&entry.doc.blocks.filter(b=>b.type==='image').length>=8)return msg('1記事につき画像は8枚までです。',true)
    insertAt=index
    replacing=replace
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
    const arr=entry.doc.blocks
    for(const [i,b] of arr.entries()){
      const card=el('section','block')
      card.dataset.type=b.type
      const name=types[b.type]
      const move=j=>{arr.splice(j,0,arr.splice(i,1)[0]);mark();blocks(j)}
      const ctrl=el('div','row split ctrl'),actions=el('div','row')
      const up=button('↑',()=>move(i-1),'','上へ移動'),down=button('↓',()=>move(i+1),'','下へ移動')
      up.disabled=i===0
      down.disabled=i===arr.length-1
      actions.append(up,down,button('＋',()=>choose(i+1),'','直後に追加'),button('外す',()=>{
        if(!confirm('この'+name+'を編集欄から外しますか？'))return
        arr.splice(i,1)
        mark()
        blocks()
      },'danger'))
      ctrl.append(el('strong','',name),actions)
      card.append(ctrl)
      if(b.type==='image'){
        const img=el('img')
        img.src=files.get(b.id)?.url||'/admin/media/'+b.id
        img.alt=b.alt||'添付した画像'
        card.append(img,button('画像を差し替え',()=>file(i,true)))
      }
      for(const k of fields[b.type]){
        const multi=['text','after','items'].includes(k)&&!['heading','subheading'].includes(b.type)
        field(card,b,k,fields[b.type].length===1&&k==='text'?'':labels[k],multi,multi?16000:300)
        if(fields[b.type].length===1&&k==='text')card.lastChild.lastChild.setAttribute('aria-label',name)
      }
      parent.append(card)
    }
    if(active!==undefined)parent.children[active]?.scrollIntoView({block:'center'})
    const used=new Set(arr.filter(b=>b.type==='image').map(b=>b.id))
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
  $('#file').onchange=()=>run(async()=>{
    const input=$('#file').files[0]
    if(!input)return
    const blob=await resize(input)
    const id=uid()
    files.set(id,{blob,url:URL.createObjectURL(blob)})
    const arr=entry.doc.blocks,old=replacing?arr[insertAt]:null
    arr.splice(insertAt,replacing?1:0,{type:'image',id,alt:old?.alt||'',caption:old?.caption||''})
    mark();blocks(insertAt)
  })
  function save(action){
    if(action==='publish'&&!home){
      const missing=[['#title','記事タイトル'],['#headline','検索結果の見出し'],['#summary','短い説明文']]
      for(const [sel,label] of missing)if(!$(sel).value.trim()){
        $(sel).focus();return msg(label+'を入力してください。',true)
      }
      const noAlt=Array.from(document.querySelectorAll('.block[data-type=image]')).map(n=>n.querySelector('input')).find(input=>!input.value.trim())
      if(noAlt){noAlt.focus();return msg('画像の説明を入力してください。',true)}
      if(!entry.doc.areas.length){$('#areas input').focus();return msg('関連する領域を選んでください。',true)}
    }
    if(action==='unpublish'&&!confirm('公開中の記事を非公開にして、現在の内容を下書きとして保存しますか？'))return
    run(async()=>{
      const form=new FormData()
      const {doc,version,slug}=entry
      if(action==='publish'){
        let duplicate=false
        if(!home){
          const title=normalize(doc.title)
          const {articles}=await api('list')
          duplicate=articles.some(a=>a.slug!==slug && [a.title,a.liveTitle].some(t=>t&&normalize(t)===title))
        }
        if(!confirm(duplicate?'同じタイトルの別の記事があります。このまま公開しますか？':'現在の編集内容をサイトに公開しますか？'))return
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
      form.set('entry',JSON.stringify({doc:saved,slug,version,action}))
      for(const b of doc.blocks||[])if(b.type==='image'&&files.has(b.id))form.set(b.id,files.get(b.id).blob,'image')
      const result=await api('save',form)
      Object.assign(entry,result)
      if(!home)for(const field of ['keywords','related']){
        doc[field]=saved[field]
        byId(field).value=saved[field].join('、')
      }
      if(action==='publish'){
        entry.published=structuredClone(doc)
        if(home)$('#brand').textContent=doc.name
      }
      if(action==='unpublish')entry.published=null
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
  $('#first-image').onclick=()=>file(0,false)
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
    button('＋ 画像',()=>file(entry.doc.blocks.length,false)),button('＋ その他',()=>choose(entry.doc.blocks.length)))
  const leave=()=>!changed||confirm('保存していない変更を破棄しますか？')
  $('#back').onclick=()=>{if(leave())dashboard()}
  $('#filter').oninput=list
  $('#new').onclick=()=>open()
  $('#settings').onclick=()=>open('home')
  $('#logout').onclick=()=>{if(leave())run(async()=>{await api('logout','');changed=false;location.replace('/admin/')})}
  window.addEventListener('beforeunload',e=>{if(changed){e.preventDefault();e.returnValue=true}})
  dashboard()
}

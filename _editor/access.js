'use strict'
;(() => {
  const lock=document.getElementById('lock')
  const form=document.getElementById(lock?'unlock':'login')
  const password=document.getElementById('password')
  const error=document.getElementById('error')
  const channel=lock && 'BroadcastChannel' in window ? new BroadcastChannel('scope-admin') : null
  let timer, deadline=0, lastCheck=0, checking=false, leaving=false

  function conceal(){
    if(!lock||lock.open||leaving)return
    clearTimeout(timer)
    for(const modal of document.querySelectorAll('dialog[open]'))modal.close()
    document.body.classList.add('locked')
    password.value=''
    error.textContent=''
    lock.showModal()
  }

  async function api(path,body){
    const options={cache:'no-store',credentials:'same-origin',redirect:'error'}
    if(body!==undefined)Object.assign(options,{method:'POST',headers:{'X-Scope-Editor':'1'},body})
    let res
    try{res=await fetch('/admin/'+path,options)}
    catch{throw Error(path==='save'?'保存結果を確認できません。入力を残したまま通信を確認し、別のタブで保存状態を確認してください。':'通信できません。接続を確認してもう一度お試しください。')}
    if(res.status===401&&path!=='login')conceal()
    if(!(res.headers.get('content-type')||'').includes('application/json'))throw Error('通信を確認し、もう一度お試しください。')
    const json=await res.json()
    if(!res.ok)throw Error(json.error)
    if(path==='logout'){
      leaving=true
      clearTimeout(timer)
      channel?.postMessage('logout')
    }
    return json
  }
  window.scopeApi=api

  // Only explicit activity extends a session. Background tabs never send a heartbeat.
  async function verify(){
    if(checking||leaving||lock.open||document.hidden)return
    checking=true
    const start=Date.now()
    try{
      const {remaining}=await api('session','')
      if(!Number.isFinite(remaining)||remaining<=0)throw Error()
      if(leaving||lock.open)return
      lastCheck=start
      deadline=start+remaining
      clearTimeout(timer)
      timer=setTimeout(conceal,Math.max(0,deadline-Date.now()))
    }catch{conceal()}
    finally{checking=false}
  }

  form.onsubmit=async e=>{
    e.preventDefault()
    const button=form.querySelector('button')
    if(button.disabled)return
    button.disabled=true
    error.textContent=''
    try{
      const pending=api('login',password.value)
      password.value=''
      await pending
      if(!lock){location.replace('/admin/');return}
      lock.close()
      document.body.classList.remove('locked')
      await verify()
      if(!lock.open&&!document.querySelector('#list article')&&document.getElementById('edit').hidden)location.reload()
    }catch(err){
      error.textContent=err.message
      password.focus()
    }finally{button.disabled=false}
  }

  if(!lock)return
  lock.addEventListener('cancel',event=>event.preventDefault())
  if(channel)channel.onmessage=e=>{if(e.data==='logout')conceal()}
  function activity(){
    if(lock.open||leaving||document.hidden)return
    const now=Date.now()
    if(deadline&&now>=deadline)conceal()
    else if(now-lastCheck>60000)verify()
  }
  for(const name of ['pointerdown','keydown','input','wheel'])document.addEventListener(name,activity,{capture:true,passive:true})
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden||lock.open)return
    if(deadline&&Date.now()>=deadline)conceal()
    else verify()
  })
  window.addEventListener('pagehide',e=>{if(e.persisted)conceal()})
  window.addEventListener('pageshow',e=>{if(e.persisted)conceal()})
  verify()
})()

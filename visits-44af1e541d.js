/* Public site only. Both cookies contain today's date in Japan, identical for
   all visitors. A report has no random identifier, page name, query or URL. */
;(()=>{
 'use strict'
 const reader='https://articles.ryouikuscope.com',home='https://ryouikuscope.com'
 const optedOut=()=>navigator.globalPrivacyControl||navigator.doNotTrack==='1'||window.doNotTrack==='1'||navigator.cookieEnabled===false
 if(window.top!==window||![home,reader].includes(location.origin)||optedOut())return
 const day=t=>new Date(t+32400000).toISOString().slice(0,10)
 const daily='__Secure-rsDay',session='__Secure-rsVisit'
 const present=(key,d)=>document.cookie.split(';').some(s=>s.trim()===key+'='+d)
 function mark(key,d,lifetime){
   document.cookie=key+'='+d+'; Domain=ryouikuscope.com; Path=/; Secure; SameSite=Lax; '+lifetime
   return present(key,d)
 }
 let stopped='',showPage=true,away=false,start=null,timer
 function send(d,kind,view,ms){
   if(stopped===d||optedOut()||(!ms&&kind==='r'&&!view))return
   const body=d+':'+kind+(view?'1':'0')+':'+ms
   try{
     void fetch(reader+'/visits',{method:'POST',body,credentials:'omit',redirect:'error',cache:'no-store',keepalive:true,
       referrerPolicy:location.origin===reader?'origin':'no-referrer'
     }).then(r=>{if(r.status===429)stopped=d}).catch(()=>{})
   }catch{}
 }
 function report(d,ms){
   if(stopped===d||optedOut())return
   try{
     const first=!present(daily,d)
     const fresh=first||!present(session,d)
     if(first&&!mark(daily,d,'Expires='+new Date(Date.parse(d+'T00:00:00+09:00')+86400000).toUTCString()))return
     if(!mark(session,d,'Max-Age=1800'))return
     send(d,first?'n':fresh?'s':'r',showPage,ms)
     showPage=false
   }catch{} // Disabled storage must never impede the page.
 }
 const visible=()=>!away&&!document.prerendering&&document.visibilityState==='visible'&&document.hasFocus()&&!optedOut()
 function begin(){
   if(start||!visible()||navigator.onLine===false)return
   const wall=Date.now()
   start={wall,mono:performance.now()}
   report(day(wall),0)
   timer=setInterval(()=>flush(visible()),60000)
 }
 function flush(keep){
   if(!start)return
   const wall=Date.now(),mono=performance.now(),was=start
   if(!keep){clearInterval(timer);start=null}
   else start={wall,mono}
   // A delayed callback after sleep must not add hours of unattended time.
   const elapsed=Math.max(0,Math.round(mono-was.mono))
   const ms=Math.min(elapsed,60000,Math.max(0,wall-was.wall))
   const before=day(was.wall),after=day(wall)
   if(before===after){
     if(ms)report(after,ms)
     return
   }
   const midnight=Date.parse(after+'T00:00:00+09:00')
   const part=Math.max(0,Math.min(ms,midnight-was.wall))
   if(part&&day(midnight-1)===before)send(before,'r',false,part)
   if(ms>part||keep)report(after,ms-part)
 }
 const sync=()=>visible()?begin():flush(false)
 window.addEventListener('focus',begin)
 window.addEventListener('blur',()=>flush(false))
 window.addEventListener('online',begin)
 window.addEventListener('offline',()=>flush(false))
 document.addEventListener('visibilitychange',sync)
 document.addEventListener('prerenderingchange',sync)
 window.addEventListener('pagehide',()=>{away=true;flush(false)})
 window.addEventListener('pageshow',e=>{away=false;if(e.persisted)showPage=true;sync()})
 begin()
})()

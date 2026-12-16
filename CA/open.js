chrome.action.onClicked.addListener(tab=>chrome.tabs.sendMessage(tab.id,{type:'toggle'},{frameId:0}).catch(()=>{}))
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!sender.tab||sender.url?.split('?')[0]!==chrome.runtime.getURL('index.html'))return
 const tab=sender.tab.id
 async function handle(){
  if(msg.type==='overlay')return chrome.tabs.sendMessage(tab,msg,{frameId:0})
  if(msg.type!=='api')throw Error('未対応の操作')
  const u=new URL(msg.url)
  if(/^https:\/\/nvapi\.nicovideo\.jp\/v4\/watch\/[a-z]{0,5}\d+$/.test(u.href)){
   const result=await chrome.tabs.sendMessage(tab,{type:'watch',url:u.href,data:msg.data},{frameId:0})
   if(!result?.data)throw Error(result?.error||'視聴ページを再読み込みしてください')
   return result.data
  }
  if(!/^https:\/\/(?:[a-z0-9-]+\.)*nvcomment\.nicovideo\.jp\/v1\/threads$/.test(u.href))throw Error('接続先を確認してください')
  const r=await fetch(u,{method:'POST',credentials:'include',redirect:'error',signal:AbortSignal.timeout(24000),
   headers:{'Content-Type':'application/json','X-Frontend-Id':'6','X-Frontend-Version':'0','X-Request-With':'https://www.nicovideo.jp'},body:JSON.stringify(msg.data)})
   .catch(e=>{throw Error(e.name==='TimeoutError'?'タイムアウト':'接続失敗（通信・サイト権限を確認）')})
  const j=await r.json().catch(()=>null)
  if(!r.ok||!j?.data||j.meta?.status>=400){
   const status=Number.isInteger(j?.meta?.status)?j.meta.status:null
   const code=j?.meta?.errorCode
   const reason=['EXPIRED_TOKEN','INVALID_TOKEN','FORBIDDEN','UNAUTHORIZED','NOT_FOUND','TOO_MANY_REQUESTS'].includes(code)?code:'応答エラー'
   throw Error(r.status+(status?' / API '+status:'')+' '+reason)
  }
  return j.data
 }
 handle().then(data=>reply({data}),e=>reply({error:e.message}))
 return true
})

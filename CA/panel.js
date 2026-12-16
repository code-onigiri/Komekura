(()=>{
let host,frame,button,stopArt,videoId,closeArt,activeVideo
const watchId=()=>location.pathname.match(/^\/watch\/([a-z]*\d+)\/?$/)?.[1]
function visiblePlayer(){
 for(const player of document.querySelectorAll('.PlayerPresenter')){
  if(player.checkVisibility())return player
 }
}
const style=document.createElement('style')
style.textContent=`
 [data-komekura]{display:grid;place-items:center;flex:none;width:40px;height:40px;padding:0;border:0;border-radius:50%;background:none;color:white;cursor:pointer}
 [data-komekura]:hover,[data-komekura][aria-expanded=true]{background:#ffffff30}
 [data-komekura-panel]:not([hidden]){position:absolute;inset:0;display:flex;flex-direction:column;background:var(--colors-layer-surface-high-em,Canvas);color:var(--colors-text-high-em,CanvasText)}
 section:has(> [data-komekura-panel]:not([hidden])){position:relative}
 /* 折りたたみ時だけ通常フローで場所を確保。展開中は公式リストの高さを変えない。 */
 section.h_auto > [data-komekura-panel]:not([hidden]){position:relative;flex:0 1 min(320px,55vh);min-height:0}
 section.h_auto:has(> [data-komekura-panel]:not([hidden])) > :not([data-komekura-panel]){display:none}
 section:has(> [data-komekura-panel]:not([hidden])) > :not([data-komekura-panel]){visibility:hidden}
 body > [data-komekura-panel]:not([hidden]){position:fixed;inset:auto 16px 16px auto;width:min(388px,95vw);height:min(440px,70vh);z-index:2147483647;border-radius:8px;overflow:hidden;box-shadow:0 4px 20px #0003}`
document.head.append(style)
function createPanel(){
 host=document.createElement('div')
 host.dataset.komekuraPanel=''
 host.hidden=true
 const root=host.attachShadow({mode:'closed'})
 root.innerHTML=`<style>
  header{display:flex;align-items:center;gap:8px;padding:0 8px 0 16px;height:48px;border-bottom:1px solid #8883;font-size:14px}
  strong{margin-right:auto}
  button{color:inherit;background:none;border:0;border-radius:20px;padding:0 10px;height:36px;font:inherit;cursor:pointer}
  button:hover{background:#8882}
  iframe{width:100%;flex:1;min-height:0;border:0}
 </style><header><strong>職人コメ</strong><button hidden>重ね表示を終了</button>
 <button aria-label="閉じる"><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="2"><path d="M2 2l12 12M14 2L2 14"/></svg></button></header>`
 stopArt=root.querySelector('button')
 stopArt.onclick=()=>closeArt?.()
 stopArt.nextElementSibling.onclick=toggle
 frame=document.createElement('iframe')
 frame.title='職人コメの発掘と保存'
 frame.src=chrome.runtime.getURL('index.html?id='+videoId)
 root.append(frame)
}
function toggle(){
 // 遷移直後のクリックでも現在の動画を開く。
 sync()
 if(!button)return
 if(!host)createPanel()
 host.hidden=!host.hidden
 button.setAttribute('aria-expanded',String(!host.hidden))
 if(host.hidden)button.focus({preventScroll:true})
 else syncPanel()
}
function syncPanel(){
 const mode=document.body.dataset.colorScheme
 host.style.colorScheme=mode==='light'||mode==='dark'?mode:'light dark'
 // 公式一覧は取り外さない。閉じたときに元のスクロール位置・開閉状態に戻す。
 const section=document.querySelector('[class~="grid-area_[sidebar]"] [aria-label="コメントメニュー"]')?.closest('section')
 const parent=section?.checkVisibility()?section:document.body
 if(host.parentNode===parent&&host.isConnected)return
 if(host.isConnected&&parent.moveBefore)parent.moveBefore(host,null)
 else parent.append(host)
}
function sync(){
 const id=watchId()
 if(id!==videoId){
  closeArt?.()
  host?.remove()
  button?.remove()
  frame=host=button=stopArt=null
  videoId=id
 }
 if(!id)return
 if(activeVideo&&!activeVideo.isConnected)closeArt()
 if(!button){
  button=document.createElement('button')
  button.type='button'
  button.dataset.komekura=''
  button.title='職人コメ'
  button.setAttribute('aria-label',button.title)
  button.setAttribute('aria-expanded','false')
  button.innerHTML=`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
   <path d="M7 15H3V4h15v11h-6l-5 4zM21 8v11h-4v3l-4-3h-2"/><path d="M6 8h9M6 11h6"/></svg>`
  button.onclick=toggle
 }
 const settings=visiblePlayer()?.querySelector('button[aria-label="設定"]')
 if(settings&&settings.previousElementSibling!==button)settings.before(button)
 if(host)syncPanel()
}
window.navigation?.addEventListener('currententrychange',sync)
window.addEventListener('pageshow',sync)
sync()
setInterval(sync,600) // URLが変わらないプレイヤーの再描画・テーマ変更も拾う。
async function watch(msg){
 const r=await fetch(msg.url,{method:'POST',credentials:'include',redirect:'error',signal:AbortSignal.timeout(24000),
  headers:{'Content-Type':'application/json','X-Frontend-Id':'6','X-Frontend-Version':'0','X-Request-With':location.origin+location.pathname},
  body:JSON.stringify(msg.data)})
 const j=await r.json().catch(()=>null)
 const nvComment=j?.data?.comment?.nvComment||j?.data?.nvComment
 if(r.ok&&nvComment)return {data:{nvComment}}
 const status=r.ok&&Number.isInteger(j?.meta?.status)?j.meta.status:r.status
 const reason=j?.meta?.reasonCode||j?.data?.reasonCode
 if(reason==='HARMFUL_VIDEO')return {error:status+' 視聴制限（HARMFUL_VIDEO）'}
 return {error:status+' '+(r.ok&&!nvComment?'コメント情報なし':'応答エラー')}
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg.type==='toggle'){toggle();return}
 if(msg.type==='watch'){
  watch(msg).then(reply,e=>reply({error:e.name==='TimeoutError'?'タイムアウト':'視聴ページからの通信に失敗しました'}))
  return true
 }
 if(msg.type!=='overlay')return
 const v=visiblePlayer()?.querySelector('video[data-name="video-content"]')
 if(!v||watchId()!==msg.id||!frame){reply('再生中の動画を確認してください');return}
 closeArt?.()
 // 公式のコメント面と同じ階層。操作パネルやメニューの上には描かない。
 const stage=v.closest('[data-name="inner"]')||v.parentElement
 const c=document.createElement('canvas')
 c.width=1920;c.height=1080
 c.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;z-index:2'
 stage.append(c)
 const renderer=new NiconiComments(c,msg.comments,{format:'formatted'})
 let callback=0
 // 1.15秒などが浮動小数点の誤差で1コマ前に切り捨てられないようにする。
 const vpos=seconds=>Math.round(seconds*1e6)/1e4
 function paint(_,metadata){
  renderer.drawCanvas(vpos(metadata.mediaTime))
  callback=v.requestVideoFrameCallback(paint)
 }
 function seeking(){
  v.cancelVideoFrameCallback(callback)
  renderer.clear()
 }
 function resume(){
  v.cancelVideoFrameCallback(callback)
  renderer.drawCanvas(vpos(v.currentTime),true)
  callback=v.requestVideoFrameCallback(paint)
 }
 activeVideo=v
 stopArt.hidden=false
 v.addEventListener('seeking',seeking)
 v.addEventListener('seeked',resume)
 closeArt=()=>{
  v.cancelVideoFrameCallback(callback)
  v.removeEventListener('seeking',seeking)
  v.removeEventListener('seeked',resume)
  renderer.destroy();c.remove();stopArt.hidden=true;closeArt=activeVideo=null
 }
 if(!host.hidden)toggle()
 v.scrollIntoView({block:'center'})
 if(Number.isFinite(msg.start))v.currentTime=msg.start/1000
 if(!v.seeking)resume()
 reply('動画に重ねています。公式コメントは必要に応じてオフにしてください。')
})
})()

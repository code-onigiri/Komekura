const $=id=>document.getElementById(id), say=s=>{$('status').textContent=s}
const params=new URLSearchParams(location.search)
const valid=s=>/^(?:[a-z]{0,5}\d+|demo)$/.test(s)
let db,id,meta,rows=[],groups=[],current,limit=80,controller
const request=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
const range=v=>IDBKeyRange.bound([v],[v,[]])
const read=(s,k)=>request(db.transaction(s).objectStore(s).get(k))
function commit(m,batch=[],erase=false){
 const tx=db.transaction(['videos','comments'],'readwrite'), c=tx.objectStore('comments'),v=tx.objectStore('videos')
 if(erase){c.delete(range(m.id));v.delete(m.id)}
 if(!erase||batch.length)v.put(m,m.id)
 for(const r of batch)c.put(r,[m.id,r.thread,r.fork,String(r.c.no??r.c.id)])
 return new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error)})
}
async function load(v){
 if(id!==v)preact.render(preact.h(Probe,{key:v}),$('diagnostics'))
 id=v;$('vid').value=id;meta=await read('videos',id)||{id,progress:{},warnings:[],pins:[]}
 rows=await request(db.transaction('comments').objectStore('comments').getAll(range(id)))
 const l=$('library');l.replaceChildren(new Option('視聴中の動画に戻る',''))
 for(const k of await request(db.transaction('videos').objectStore('videos').getAllKeys()))l.add(new Option(k,k))
 l.value=id
 if(l.selectedIndex<0)l.selectedIndex=0
 current=null;$('selection').hidden=true
 $('mode').selectedIndex=0;$('q').value='';limit=80
 analyze()
 const first=groups.find(g=>g.score>=5)
 if(first)select(first);else render()
 say(id+' ｜ '+rows.length+' 件保存　'+(meta.state||'未取得')+' '+meta.warnings.join(' '))
}
const pause=ms=>new Promise(ok=>setTimeout(ok,ms))
async function ask(message){
 const result=await chrome.runtime.sendMessage(message).catch(()=>{throw Error('拡張機能との通信に失敗しました。ページを再読み込みしてください')})
 if(!result||result.error)throw Error(result?.error||'拡張機能を再読み込みしてください')
 return result.data
}
async function post(url,data){
 controller.signal.throwIfAborted()
 const result=await ask({type:'api',url,data}).catch(e=>{
  const stage=url.endsWith('/v1/threads')?'コメントAPI':'視聴情報'
  throw Error(stage+' ｜ '+e.message)
 })
 controller.signal.throwIfAborted()
 return result
}
async function resolveWatch(video){
 const d=await post('https://nvapi.nicovideo.jp/v4/watch/'+video,{actionTrackId:crypto.randomUUID().slice(0,10).replace('-','a')+'_'+Date.now()})
 const n=d.comment?.nvComment||d.nvComment
 if(!n?.threadKey||!n.params?.targets?.length)throw Error('コメント情報なし')
 const u=new URL(n.server||'https://public.nvcomment.nicovideo.jp')
 if(!/^https:\/\/(?:[a-z0-9-]+\.)*nvcomment\.nicovideo\.jp$/.test(u.origin))throw Error('未知の接続先')
 return {...n,server:u.origin}
}
async function fetchPage(n,target,when){
 const d=await post(n.server+'/v1/threads',{params:{...n.params,targets:[target]},threadKey:n.threadKey,additionals:{when,res_from:-1000}})
 if(!Array.isArray(d?.threads)||d.threads.some(t=>!Array.isArray(t?.comments)))throw Error('不明な応答形式')
 return d.threads
}
async function mine(reset){
 let n=await resolveWatch(id)
 if(reset||meta.state?.startsWith('全対象')){meta.progress={};meta.warnings=[]}
 meta.state='途中';await commit(meta)
 for(const target of n.params.targets){
 const key=target.id+':'+target.fork,p=meta.progress[key]??={when:Math.floor(Date.now()/1000)+1}
 let retries=0
 while(!p.done){
 controller.signal.throwIfAborted()
 say(key+' ｜ '+new Date(p.when*1000).toLocaleString()+' 以前を取得中　保存 '+await request(db.transaction('comments').objectStore('comments').count(range(id)))+' 件')
 let threads
 try{threads=await fetchPage(n,target,p.when)}
 catch(e){
 if(++retries<=3&&/EXPIRED_TOKEN|INVALID_TOKEN/.test(e.message)){await pause(4000);n=await resolveWatch(id);continue}
 if(retries<=3&&/\b429\b/.test(e.message)){say('取得制限のため60秒待機中');for(let i=0;i<60;i++){controller.signal.throwIfAborted();await pause(1000)}continue}
 throw e}
 retries=0
 const batch=threads.flatMap(t=>t.comments.map(c=>({thread:String(t.id??target.id),fork:t.fork??target.fork,c})))
 const oldest=Math.min(...batch.map(r=>Math.floor(Date.parse(r.c.postedAt)/1000)))
 if(!batch.length||batch.some(r=>r.c.no===1)){
 if(!batch.length&&!p.seen)meta.warnings.push(key+' 初回0件')
 p.done=true
 }
 else if(!Number.isFinite(oldest)||oldest>p.when){await commit(meta,batch);throw Error('投稿日時を確認できません')}
 else {
 if(oldest===p.when&&batch.length>=1000)meta.warnings.push(key+' 同秒集中・欠損の可能性 '+oldest)
 p.seen=true; p.when=Math.min(p.when-1,oldest)
 }
 await commit(meta,batch)
 await pause(4000)
 }
 }
 meta.state='全対象の走査終了（全件保証なし）';await commit(meta)
}
function analyze(){
 const by=new Map()
 groups=[]
 for(const r of rows.sort((a,b)=>Date.parse(a.c.postedAt)-Date.parse(b.c.postedAt)||a.c.no-b.c.no)){
 const c=r.c,k=JSON.stringify([r.thread,r.fork,c.userId||c.id||c.no])
 let g=by.get(k)
 if(!g||Math.abs(g.start-c.vposMs)>2500||Date.parse(c.postedAt)-g.last>600000){
 g={a:[],start:c.vposMs,uid:JSON.stringify([r.thread,r.fork,c.no??c.id])};by.set(k,g);groups.push(g)}
 g.a.push(r);g.last=Date.parse(c.postedAt);g.start=Math.min(g.start,c.vposMs)
 }
 for(const g of groups){
 const a=g.a.map(r=>r.c),why=[]
 let score=0
 function add(test,n,label){if(test){score+=n;why.push(label)}}
 add(a.some(c=>/[\u2000-\u200b\u00a0]{2,}/.test(c.body)),4,'特殊空白')
 add(a.some(c=>/[ 　]{3,}/.test(c.body)),2,'位置調整')
 add(a.some(c=>c.body.split('\n').length>=3),3,'複数行')
 add(a.some(c=>/[─-╿▀-▟◆◇★☆●○]{2}/u.test(c.body)),2,'図形')
 const layout=score>0
 add(a.some(c=>c.commands?.some(x=>/^(ender|full)$/.test(x))),2,'装飾指定')
 add(a.length>=3,3,'同一投稿者の集中投稿')
 add(a.length>=2&&a.every(c=>c.commands?.some(x=>['ue','shita'].includes(x))),2,'固定表示')
 add(a.length>=2&&new Set(a.map(c=>c.body)).size===1,-4,'同文反復')
 add(a.every(c=>/^[wｗ8８草！!]+$/i.test(c.body)),-8,'定型反応')
 if(!layout||a.every(c=>/^[\s\p{Emoji_Presentation}\p{Extended_Pictographic}\u200d\ufe0f]+$/u.test(c.body)&&!/[◆◇★☆●○]/u.test(c.body)))score=Math.min(score,4)
 g.score=score;g.why=why.join(' / ');g.pinned=meta.pins.includes(g.uid)
 }
 groups.sort((a,b)=>b.score-a.score||a.start-b.start)
}
function stamp(ms){return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(Math.floor(ms/10)%100).padStart(2,'0')}
function render(){
 const l=$('list'),m=$('mode').selectedIndex,q=$('q').value
 const hits=groups.filter(g=>(g.pinned||m===1||(!m&&g.score>=5))&&(!q||g.a.some(r=>r.c.body.includes(q))))
 $('count').textContent=hits.length+' 組 ｜ '+rows.length+' 件中';l.replaceChildren()
 for(const g of hits.slice(0,limit)){
 const b=document.createElement('button')
 b.textContent=(g.pinned?'★ ':'')+stamp(g.start)+'  ·  '+g.a.length+'件　'+g.a[0].c.body.trim().slice(0,55)
 b.classList.toggle('active',g===current);b.onclick=()=>select(g);l.append(b)}
 $('more').hidden=hits.length<=limit
}
function formatted(parts,layer=0,offset=0){
 return parts.map(({c,fork},i)=>{
  const posted=Date.parse(c.postedAt)
  return {id:offset+i+1,vpos:Math.floor(c.vposMs/10),date:Math.floor(posted/1000),date_usec:posted%1000*1000,
   content:c.body,mail:c.commands||[],owner:fork==='owner',premium:!!c.isPremium,user_id:layer,layer}
 })
}
function select(g){
 current=g;render();$('selection').hidden=false;$('pin').textContent=g.pinned?'保護解除':'保護'
 $('title').textContent=stamp(g.start)+'　'+g.a.length+' 件　'+new Date(g.last).toLocaleDateString()
 $('raw').textContent=(g.why||'特徴なし')+' （'+g.score+'点）\n'+g.a.map(({c})=>stamp(c.vposMs)+'  '+(c.commands||[]).join(' ')+'\n'+c.body).join('\n\n')
}
$('mode').onchange=$('q').oninput=()=>{limit=80;render()}
$('more').onclick=()=>{limit+=80;render()}
$('pin').onclick=async()=>{
 if(!current)return
 const g=current
 g.pinned=!g.pinned
 meta.pins=groups.filter(x=>x.pinned).map(x=>x.uid)
 await commit(meta);select(g)
}
$('watch').onclick=async()=>{
 if(params.get('id')!==id)return say('詳細から視聴中の動画に戻ってください')
 const comments=[],artists=new Set()
 for(const g of groups){
  const author=g.a[0].c.userId
  if(g.score>=5&&author)artists.add(author)
 }
 // 作品はそのまま、同じ投稿者の候補外コメントは上・下固定だけを補う。
 let layer=0
 for(const g of groups){
  let parts=g.a
  if(g.score<5){
   if(!artists.has(parts[0].c.userId))continue
   parts=parts.filter(({c})=>{
    const position=c.commands?.find(x=>/^(ue|shita|naka)$/i.test(x))
    return position&&position.toLowerCase()!=='naka'
   })
   if(!parts.length)continue
  }
  comments.push(...formatted(parts,layer++,comments.length))
 }
 if(!comments.length)return say(rows.length?'職人候補がありません。詳細で全グループを確認できます。':'先に「過去ログを取得」を押してください')
 say(await ask({type:'overlay',id,comments}))
}
$('show').onclick=async()=>{
 if(!current||params.get('id')!==id)return say('この動画の作品を選択してください')
 say(await ask({type:'overlay',id,comments:formatted(current.a),start:current.start}))
}
function download(a,suffix){
 const url=URL.createObjectURL(new Blob([JSON.stringify({id,meta,rows:a})],{type:'application/json'})),link=document.createElement('a')
 link.href=url;link.download=id+'-'+suffix+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
$('save').onclick=()=>current&&download(current.a,current.start)
$('exportAll').onclick=()=>rows.length&&download(rows,'all')
async function put(v,a,pins=[]){
 if(!valid(v)||!Array.isArray(a)||!a.length||!a.every(r=>typeof r?.c?.body==='string'&&Number.isFinite(r.c.vposMs)&&Number.isFinite(Date.parse(r.c.postedAt))&&(r.c.no??r.c.id)!=null&&typeof r.thread==='string'&&typeof r.fork==='string'&&(!r.c.commands||Array.isArray(r.c.commands)&&r.c.commands.every(x=>typeof x==='string'))))throw Error('コメ蔵のJSON形式を確認してください')
 const m=await read('videos',v)||{id:v,progress:{},warnings:[],pins:[],state:'読込済み'}
 m.pins=[...new Set([...m.pins,...pins])]
 await commit(m,a);await load(v)
}
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 const d=JSON.parse(await f.text());e.target.value=''
 await put(d.id,d.rows,d.meta?.pins||[])
}
$('library').onchange=e=>load(e.target.value||params.get('id')||'')
$('del').onclick=async()=>{if(id&&confirm(id+' の全保存データを削除しますか？')){await commit(meta,[],true);await load(id)}}
async function start(reset,when){
 const v=$('vid').value.trim().replace(/^https:\/\/www\.nicovideo\.jp\/watch\//,'').split(/[?#]/)[0]
 if(!valid(v)||v==='demo')return say('動画IDを確認してください')
 const toggle=busy=>{for(const el of document.querySelectorAll('input,button,select,fieldset'))el.disabled=busy;$('stop').disabled=!busy}
 toggle(true);controller=new AbortController()
 try{
 return await navigator.locks.request('archive-'+v,{ifAvailable:true},async lock=>{
 if(!lock)throw Error('他のタブで取得中です')
 if(when!==undefined)return testConnection(v,when)
 await load(v)
 try{await mine(reset)}finally{await load(v)}
 })
 }catch(e){
 const hint=/\b403\b/.test(e.message)?'　アクセスが拒否されました。同じブラウザで公式動画を再生できるか確認してください。':''
 say((when===undefined?$('status').textContent+' ｜ ':'')+(controller.signal.aborted?'一時停止':'停止 '+e.message+hint))
 }
 finally{toggle(false)}
}
$('dig').onclick=()=>start(false);$('fresh').onclick=()=>start(true);$('stop').onclick=()=>controller.abort()
window.onunhandledrejection=e=>say('エラー '+e.reason)
async function init(){
 const r=indexedDB.open('ca',1)
 r.onupgradeneeded=()=>{for(const k of ['videos','comments'])r.result.createObjectStore(k)}
 db=await request(r)
 await load(valid(params.get('id')||'')?params.get('id'):'')
}
init()

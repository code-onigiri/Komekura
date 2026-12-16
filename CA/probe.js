async function testConnection(video,when){
 say('視聴情報を確認中…')
 const n=await resolveWatch(video)
 const target=n.params.targets.find(t=>t.fork==='main')||n.params.targets[0]
 say('コメントAPIを確認中…')
 const threads=await fetchPage(n,target,when)
 let count=0,oldest=Infinity,newest=-Infinity
 for(const thread of threads)for(const c of thread.comments){
  const time=Date.parse(c?.postedAt)
  oldest=Math.min(oldest,time);newest=Math.max(newest,time);count++
 }
 say(count?`応答 ${count} 件（テスト分は未保存）`:'応答は0件です。過去ログを読めるか確認できませんでした。')
 return {video,thread:target.id,fork:target.fork,when,count,oldest,newest}
}

const {h}=preact
const localTime=ms=>new Date(ms).toLocaleString('ja-JP')
function ProbeResult({label,result:r}){
 const dated=Number.isFinite(r.oldest)
 return h('p',null,
  h('b',null,`${label} ｜ ${r.video} · ${r.fork} · ${r.count} 件`),h('br'),
  '指定　',localTime(r.when*1000),
  dated&&h('span',null,h('br'),'最古　',localTime(r.oldest),h('br'),'最新　',localTime(r.newest)),
  r.count>0&&!dated&&h('strong',null,h('br'),'投稿日時を確認できません'),
  dated&&Math.floor(r.newest/1000)>r.when&&h('strong',null,h('br'),'指定日時より新しい投稿が含まれています'))
}

class Probe extends preact.Component {
 check=async e=>{
  e.preventDefault()
  const value=e.currentTarget.elements.when.value
  const now=Date.now(),time=value?Date.parse(value):now-60000
  if(!Number.isFinite(time)||time>now)return say('過去の日時を指定してください')
  const latest=await start(false,Math.floor(time/1000))
  if(!latest)return
  const last=this.state.latest
  const same=last&&last.video===latest.video&&last.thread===latest.thread&&last.fork===latest.fork
  this.setState({latest,previous:same?last:null})
 }
 render(_,{latest,previous}){
  return h(preact.Fragment,null,
   h('form',{onSubmit:this.check},
    h('label',null,'指定日時（端末の時刻）',h('input',{name:'when',type:'datetime-local',step:1})),
    h('button',{id:'probe'},'1ページ確認')),
   h('small',null,'空欄なら1分前。日時を変えて投稿範囲を比較できます。テストでは保存しません。'),
   latest&&h(ProbeResult,{label:'直近',result:latest}),
   previous&&h(ProbeResult,{label:'前回',result:previous}))
 }
}

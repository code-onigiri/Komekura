const assert=require('node:assert/strict')
let callback,hits=0
global.chrome={action:{onClicked:{addListener(){}}},runtime:{getURL:s=>'chrome-extension://test/'+s,onMessage:{addListener:f=>callback=f}}}
global.fetch=async(u,o)=>{hits++;assert.equal(o.credentials,'include');return Response.json({data:{ok:true}})}
chrome.tabs={sendMessage:async(tab,msg,options)=>{
 assert.equal(tab,2);assert.equal(options.frameId,0);assert.equal(msg.type,'watch')
 return {data:{ok:true}}
}}
require('../CA/open.js')
async function go(){
 for(const url of ['https://nvapi.nicovideo.jp/v4/watch/sm9','https://public.nvcomment.nicovideo.jp/v1/threads','https://example.org/v1/threads']){
 const r=await new Promise(resolve=>callback({url,type:'api',data:{}},{tab:{id:2},url:'chrome-extension://test/index.html?id=sm9'},resolve))
 assert.equal(!!r.data?.ok,!url.includes('example.org'))
 }
 assert.equal(hits,1)
 const send=()=>new Promise(resolve=>callback({type:'api',url:'https://public.nvcomment.nicovideo.jp/v1/threads'},{tab:{id:2},url:'chrome-extension://test/index.html'},resolve))
 global.fetch=async()=>Response.json({meta:{status:403,errorCode:'PRIVATE_VALUE',errorMessage:'private text'}},{status:403})
 assert.equal((await send()).error,'403 / API 403 応答エラー')
 global.fetch=async()=>Response.json({meta:{status:401,errorCode:'EXPIRED_TOKEN'}})
 assert.match((await send()).error,/EXPIRED_TOKEN/)
 global.fetch=async()=>{throw new DOMException('private text','TimeoutError')}
 assert.equal((await send()).error,'タイムアウト')
 console.log('worker ok')
}
go()

import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 path=os.path.abspath("CA")
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
 errors=[]
 p=b.new_page(viewport={'width':388,'height':800},timezone_id='Asia/Tokyo');p.set_default_timeout(5000)
 p.on('pageerror',lambda x:errors.append(str(x)))
 p.goto(Path(path,'index.html').as_uri())
 p.click('#options > summary')
 p.get_by_text('保存・読み込み').click()
 data={'id':'sm1','rows':[{'thread':'1','fork':'main','c':{'no':1,'body':'A   B\nC\nD','vposMs':3000,'postedAt':'2024-01-01T00:00:00Z'}}]}
 p.set_input_files('#file',{'name':'test.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
 p.wait_for_selector('#pin');p.click('#pin');p.wait_for_selector('#pin:text("解除")')
 p.reload();p.click('#options > summary');p.get_by_text('保存・読み込み').click()
 p.select_option('#library','sm1');p.wait_for_selector('#pin:text("解除")')
 p.evaluate("window.setTimeout=(f)=>queueMicrotask(f);void 0")
 p.evaluate("""() => { window.fetch=async(url,o)=>{const q=JSON.parse(o.body),data=q.params?{threads:[{...q.params.targets[0],comments:(q.additionals.when>1700000003?[3,2]:[2,1]).map(i=>({no:i,body:"例",postedAt:new Date((1700000000+i)*1000).toISOString(),vposMs:600}))}]}:{comment:{nvComment:{threadKey:"x",params:{targets:["main","easy","owner"].map(fork=>({id:"1",fork}))}}}};return Response.json({data})}}""")
 p.evaluate("""() => { window.calls=[];window.chrome??={};window.chrome.runtime={sendMessage:async m=>{
  if(m.data.params)calls.push([m.data.params.targets[0].fork,m.data.additionals.when])
  return (await fetch(m.url,{body:JSON.stringify(m.data)})).json()
 }} }""")
 p.fill('#vid','sm9');p.click('#connection summary')
 before=p.evaluate('Math.floor(Date.now()/1000)')
 p.click('#probe');p.wait_for_selector('#diagnostics p')
 fork,when=p.evaluate('calls[0]')
 assert fork=='main' and before-60<=when<=p.evaluate('Math.floor(Date.now()/1000)')-60
 p.fill('[name=when]','2023-11-15T07:13:22');p.click('#probe')
 p.wait_for_selector('#diagnostics p:nth-of-type(2)')
 latest,previous=p.locator('#diagnostics p').all_inner_texts()
 assert '7:13:21' in latest and '7:13:23' in previous and '7:13:23' not in latest
 assert p.evaluate('calls[1]')==['main',1700000002]
 assert p.evaluate("read('videos','sm9')") is None
 assert p.evaluate("request(db.transaction('comments').objectStore('comments').count(range('sm9')))")==0
 p.fill('[name=when]','2023-11-15T07:13:20');p.click('#probe')
 p.wait_for_selector('#diagnostics strong')
 assert '指定日時より新しい' in p.inner_text('#diagnostics strong')
 p.fill('[name=when]','2099-01-01T00:00');p.click('#probe')
 assert '過去の日時' in p.inner_text('#status') and p.evaluate('calls.length')==3
 p.fill('[name=when]','');p.fill('#vid','sm12')
 p.evaluate('''() => {window.originalFetch=fetch;window.fetch=(url,o)=>url.endsWith('/threads')?Response.json({data:{threads:[]}}):originalFetch(url,o)}''')
 p.click('#probe');p.wait_for_selector('#status:text("0件")')
 assert '前回' not in p.inner_text('#diagnostics') and 'sm12' in p.inner_text('#diagnostics')
 p.evaluate("() => {window.fetch=async()=>Response.json({error:'403 FORBIDDEN'})}")
 p.click('#probe');p.wait_for_selector('#status:text("403")')
 assert '視聴情報' in p.inner_text('#status')
 p.evaluate("() => {window.fetch=originalFetch}")
 p.fill('#vid','sm9');p.click('#dig');p.wait_for_selector('#status:text("全対象の走査終了")')
 print(p.inner_text('#status'));assert '9 件' in p.inner_text('#status')
 p.goto(Path(path,'index.html').as_uri()+'?id=sm12')
 p.wait_for_selector('#status:text("sm12")')
 p.evaluate("""async()=>{
  window.chrome??={};chrome.runtime={sendMessage:async m=>{window.sent=m;return {data:'ok'}}}
  await put('sm12',['\\u{1f600}   \\u{1f600}','\\u{1f601}','\\u{1f602}','赤文字','連投','普通','◆◆◆\\n◆◆\\n◆','■■■\\n   ■\\n■■■'].map((body,i)=>({thread:'1',fork:'main',c:{body,no:i+1,userId:String(i<6?Math.floor(i/3):i),postedAt:new Date(1700000000000+i*1000).toISOString(),commands:['ue','red'],vposMs:1000*i}})))
 }""")
 p.click('#watch')
 assert p.evaluate("sent.comments.map(c=>c.content)") == ['◆◆◆\n◆◆\n◆','■■■\n   ■\n■■■']
 assert p.evaluate("!('start' in sent) && rows.length===8")
 p.evaluate("""async()=>await put('sm12',[1,2,3].map(i=>({thread:'1',fork:'main',c:{no:10+i,body:'   part '+i,commands:['ue'],vposMs:6050+i*10,userId:'art',postedAt:new Date(1700000006100+i*20).toISOString()}})))""")
 p.click('#watch')
 parts=p.evaluate("sent.comments.filter(c=>c.content.includes('part'))")
 assert [c['vpos'] for c in parts]==[606,607,608]
 assert [c['date_usec'] for c in parts]==[120000,140000,160000]
 assert len({c['layer'] for c in parts})==1
 assert p.evaluate('new Set(sent.comments.map(c=>c.layer)).size')==3
 p.evaluate("""async()=>await put('sm12',[
  ['art',['red','ue']],['art',['shita']],['art',['naka']],['art',[]],
  ['other',['ue']],[null,['shita']],['art',['naka','ue']]
 ].map(([userId,commands],i)=>({thread:'1',fork:'main',c:{no:20+i,body:'extra'+i,commands,vposMs:25000+i*10,userId,postedAt:new Date(1700000050000+i*1000).toISOString()}})))""")
 p.click('#watch')
 assert p.evaluate("sent.comments.filter(c=>c.content.startsWith('extra')).map(c=>c.content)") == ['extra0','extra1']
 assert p.evaluate("sent.comments.length===7 && rows.length===18")
 assert not errors,errors
 b.close()

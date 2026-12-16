import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
 errors=[]
 p=b.new_page()
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('https://www.nicovideo.jp/**',lambda r:r.fulfill(body='<video width=640 height=360></video>',content_type='text/html'))
 p.goto('https://www.nicovideo.jp/watch/sm9')
 p.evaluate("""()=>{window.chrome??={};chrome.runtime={getURL:s=>location.origin+'/'+s,onMessage:{addListener:f=>window.handler=f}};const original=Element.prototype.attachShadow;Element.prototype.attachShadow=function(o){return original.call(this,{mode:'open'})}}""")
 for f in ['bundle.js','panel.js']:p.add_script_tag(path='CA/'+f)
 p.route('https://nvapi.nicovideo.jp/**',lambda r:r.fulfill(json={'meta':{'status':403},'data':{'reasonCode':'HARMFUL_VIDEO'}},status=403,headers={'Access-Control-Allow-Origin':'https://www.nicovideo.jp','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'*'}))
 result=p.evaluate("""()=>new Promise(resolve=>handler({type:'watch',url:'https://nvapi.nicovideo.jp/v4/watch/sm9',data:{}},{},resolve))""")
 assert '403' in result['error'] and 'HARMFUL_VIDEO' in result['error']
 icon=p.get_by_role('button',name='職人コメ',exact=True)
 p.evaluate("handler({type:'toggle'},{},()=>{})")
 assert p.locator('body > [data-komekura-panel] iframe').is_visible()
 p.frames[1].wait_for_url('**/index.html?id=sm9',timeout=2000)
 p.frames[1].evaluate("document.title='取得中'")
 p.evaluate("""()=>{
  const player=document.createElement('div')
  player.className='PlayerPresenter'
  const v=document.querySelector('video')
  player.innerHTML='<div data-name="inner" style="position:relative;width:640px;height:360px"><div data-name="content"></div><div data-name="comment"></div></div><div class="controls"><button aria-label="設定"></button></div>'
  document.body.insertAdjacentHTML('beforeend','<aside class="grid-area_[sidebar]"><section><header><button aria-label="コメントメニュー"></button></header><div id="official" style="height:50px;overflow:auto"><div style="height:300px"></div></div></section></aside>')
  document.querySelector('aside').style.height='180px'
  document.querySelector('aside section').style.height='100%'
  document.querySelector('aside').insertAdjacentHTML('afterend','<div id="below">関連動画</div>')
  document.querySelector('#official').scrollTop=100
  v.dataset.name='video-content';player.querySelector('[data-name=content]').append(v);document.body.prepend(player)
  v.requestVideoFrameCallback=f=>{window.onFrame=f;return 1}
  v.cancelVideoFrameCallback=()=>{window.onFrame=null}
  const sample=new OffscreenCanvas(1920,200).getContext('2d')
  window.pixels=()=>{
   sample.clearRect(0,0,1920,200);sample.drawImage(document.querySelector('canvas'),0,0)
   return sample.getImageData(0,0,1920,200).data.some(x=>x!==0)
  }
  const other=document.createElement('video');other.width=800;other.height=450;document.body.append(other)
 }""")
 p.wait_for_selector('aside section [data-komekura-panel] iframe',timeout=2500)
 assert p.frames[1].title()=='取得中'
 assert p.locator('.controls [data-komekura] + [aria-label=設定]').count()==1
 assert not p.locator('#official').is_visible()
 panel=p.locator('[data-komekura-panel]')
 bounds=panel.bounding_box()
 assert bounds['height']==180 and bounds['y']+bounds['height']<=p.locator('#below').bounding_box()['y']
 assert p.locator('iframe').bounding_box()['height']>0
 p.get_by_role('button',name='閉じる').click(timeout=2000)
 assert not p.locator('iframe').is_visible()
 assert p.locator('#official').is_visible() and p.evaluate("document.querySelector('#official').scrollTop")==100
 icon.click(timeout=2000)
 show="""()=>handler({type:'overlay',id:'sm9',comments:[{content:'ABC',vpos:125,mail:['ue']}],start:1250},{},console.log)"""
 p.evaluate(show)
 assert not p.locator('iframe').is_visible() and p.locator('canvas').bounding_box()['width']==640
 assert p.locator('[data-name=inner] > [data-name=comment] + canvas').count()==1
 assert p.evaluate("document.querySelector('video').currentTime")==1.25
 assert not p.evaluate("onFrame(0,{mediaTime:1.24});pixels()")
 assert p.evaluate("onFrame(0,{mediaTime:1.25});pixels()")
 assert not p.evaluate("onFrame(0,{mediaTime:5});pixels()")
 assert p.evaluate("onFrame(0,{mediaTime:2});pixels()")
 assert not p.evaluate("document.querySelector('video').dispatchEvent(new Event('seeking'));pixels()")
 assert p.evaluate("document.querySelector('video').dispatchEvent(new Event('seeked'));pixels()")
 icon.click(timeout=2000)
 p.get_by_text('重ね表示を終了').click(timeout=2000)
 assert not p.locator('canvas').count()
 assert p.evaluate('onFrame===null')
 p.evaluate(show)
 # 同一タブの遷移直後、タイマーが動く前にボタンを押す。
 src=p.evaluate("""()=>{
  history.pushState({},'', '/watch/sm12')
  document.querySelector('[data-komekura]').click()
  return document.querySelector('[data-komekura-panel]').shadowRoot.querySelector('iframe')?.src
 }""")
 assert src.endswith('index.html?id=sm12'),src
 assert p.locator('canvas').count()==0
 # 同じ動画でプレイヤーの親ごと再生成された場合。非表示の旧プレイヤーも残す。
 p.evaluate("""()=>{
  const old=document.querySelector('.PlayerPresenter')
  old.hidden=true
  document.querySelector('[data-komekura]').remove()
  const next=document.createElement('section')
  next.innerHTML='<div class="PlayerPresenter"><button aria-label="設定"></button></div><a href="/tag/test">タグ</a>'
  document.body.append(next)
 }""")
 p.wait_for_selector('section .PlayerPresenter [data-komekura]',timeout=2000)
 assert p.locator('[data-komekura]').count()==1
 assert p.locator('section a').get_attribute('href')=='/tag/test'
 icon.click(timeout=2000)
 assert p.locator('#official').is_visible()
 icon.click(timeout=2000)
 assert p.locator('iframe').is_visible()
 p.evaluate("history.pushState({},'', '/tag/test')")
 p.wait_for_selector('[data-komekura]',state='detached',timeout=2000)
 for video in ['sm12','sm9']:
  p.go_back()
  icon.click(timeout=2000)
  assert p.locator('iframe').is_visible()
  assert p.locator('iframe').get_attribute('src').endswith('index.html?id='+video)
 print('panel ok')
 assert not errors,errors
 b.close()

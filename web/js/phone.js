'use strict'
const tokenKey='island.phone.v1'
// Mirrors pet.js; the phone page does not load the display scripts.
const places=['月光森林','水晶星球','银河深处'],loot=['月光花','星晶石','银河羽'],dur=[30,180,600]
let token=localStorage.getItem(tokenKey), pollTimer, fails=0, lastResult=null, last=null, cheerUntil=0, gameStop=null
const note=s=>$('note').textContent=s
function api(path,body){
 const headers={'X-Island':'1'}
 if(token)headers.Authorization='Bearer '+token
 if(body)headers['Content-Type']='application/json'
 return fetch('/api/'+path,{method:body?'POST':'GET',headers,body:body&&JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout?.(6000)})
}
function show(name){for(const s of ['pairing','panel'])$(s).hidden=s!==name}
function forget(msg){
 token=null
 localStorage.removeItem(tokenKey)
 clearTimeout(pollTimer)
 $('link').textContent=''
 show('pairing')
 note(msg)
}
$('pairForm').onsubmit=async e=>{
 e.preventDefault()
 note('正在配对…')
 try{
   const r=await api('pair',{code:$('code').value.trim(),name:$('name').value.trim()})
   if(r.status===403)return note('配对码不正确或已过期，请在展示端重新生成。')
   if(!r.ok)throw Error()
   const d=await r.json()
   token=d.token
   localStorage.setItem(tokenKey,token)
   $('code').value=''
   note('配对成功：'+d.name)
   poll()
 }catch{note('无法连接 M2，请确认手机与 M2 在同一网络。')}
}
function render(d){
 show('panel')
 last=d
 const isle=d.island,pet=isle.pets.find(q=>q.sign===isle.id)
 document.documentElement.style.setProperty('--a','#'+(colors[isle.id]||'9ee9f5'))
 if(Number.isInteger(isle.id)){$('toAquarium').href='index.html?sign='+isle.id;$('toGallery').href='hologram.html?sign='+isle.id}
 $('petName').textContent=pet?names[pet.sign]+' · '+signs[pet.sign][0]:'还没有孵化星灵'
 $('petMode').textContent=!pet?'':pet.away?'正在星际旅行':pet.sleep?'睡梦中':isle.mode?isle.mode+(isle.why?'（'+isle.why+'）':''):''
 drawPet(pet,isle)
 $('bars').replaceChildren(...(pet?['饱食','心情','能量','亲密','成长'].flatMap((label,i)=>{
   const v=pet['hmebx'[i]],row=document.createElement('div'),bar=document.createElement('progress')
   row.className='stat'
   row.innerHTML='<span></span><span></span>'
   row.children[0].textContent=label
   row.children[1].textContent=v
   bar.max=100
   bar.value=v
   return [row,bar]
 }):[]))
 $('food').textContent='✦ 星粮 × '+isle.food
 $('role').textContent=(d.role==='control'?'可操作':'仅查看')+' · '+d.name
 const pick=$('pick')
 if(pick.dataset.key!==isle.pets.map(q=>q.sign).join()){
   pick.replaceChildren(...isle.pets.map(q=>new Option(names[q.sign]+' · '+signs[q.sign][0],q.sign)))
   pick.dataset.key=isle.pets.map(q=>q.sign).join()
 }
 if(document.activeElement!==pick)pick.value=isle.id
 $('sleepBtn').textContent=pet?.sleep?'唤醒':'睡觉'
 const control=d.role==='control'
 for(const b of $('controls').querySelectorAll('button'))b.disabled=!control||!pet||pet.away||(b.dataset.cmd==='immerse'&&!d.display)
 pick.disabled=!control
 renderMore(isle,pet,control)
 $('log').replaceChildren(...d.results.slice().reverse().map(r=>{const el=document.createElement('p');el.textContent='✓ '+r.msg;return el}))
 $('link').textContent=d.display?'● 已连接':'● 已连接 · 展示端未打开，仍可照料'
 const latest=d.results[d.results.length-1]
 if(lastResult===null)lastResult=latest?.id||0
 else if(latest&&latest.id>lastResult){
   note(latest.msg)
   react(latest.msg)
   lastResult=latest.id
 }
 if(d.role!=='control')note('当前为仅查看权限，可在展示端「手机配对」中允许操作。')
}
function drawPet(pet,isle){
 const stage=$('stage')
 stage.hidden=!pet
 if(!pet)return
 db.pets={[pet.sign]:pet}
 const lv=pet.x<35?1:pet.x<100?2:3
 const mood=pet.away?'away':pet.sleep?'sleep':pet.h<25?'hungry':pet.e<20?'tired':pet.m<35?'sad':isle.mode==='打盹'?'nap':''
 const f=pet.away?'trip':mood==='sleep'||mood==='nap'?'sleep':Date.now()<cheerUntil||!mood&&(isle.mode==='雀跃'||isle.mode==='撒娇')?'happy':''
 stage.dataset.mood=mood
 stage.dataset.act=pet.away||pet.sleep?'':isle.mode||''
 $('caption').textContent=({away:'星际旅行中',sleep:'睡梦中',hungry:'肚子饿了',tired:'有点困',sad:'想一起玩',nap:'打盹中'})[mood]||isle.mode||'自在漫游'
 // Only rebuild the SVG when the look changes so CSS animations keep running smoothly.
 const key=[pet.sign,lv,f,route(pet)].join()
 if($('pet').dataset.key!==key){
   $('pet').innerHTML=art(pet.sign,lv,f,'ph')
   $('pet').dataset.key=key
 }
 if(!stage.querySelector('i'))for(let n=0;n<18;n++){
   const s=document.createElement('i')
   s.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*70+'%;animation-delay:'+Math.random()*3+'s'
   stage.append(s)
 }
}
function canAct(){
 const pet=last?.island.pets.find(q=>q.sign===last.island.id)
 return last?.role==='control'&&pet&&!pet.away&&!pet.sleep?pet:null
}
function react(msg){
 const b=$('bubble')
 b.textContent=msg
 b.classList.add('show')
 clearTimeout(react.t)
 react.t=setTimeout(()=>b.classList.remove('show'),3500)
 cheerUntil=Date.now()+2200
 if(last)drawPet(last.island.pets.find(q=>q.sign===last.island.id),last.island)
 setTimeout(()=>last&&drawPet(last.island.pets.find(q=>q.sign===last.island.id),last.island),2300)
}
function hearts(){
 for(let n=0;n<3;n++){
   const h=document.createElement('em')
   h.textContent='♥'
   h.style.setProperty('--x',(n-1)*40+'px')
   h.onanimationend=()=>h.remove()
   $('stage').append(h)
 }
}
const button=(label,cmd,arg,ok,tip)=>`<button data-cmd="${cmd}"${arg===undefined?'':' data-arg="'+arg+'"'}${ok?'':' disabled'}>${label}${tip?'<small>'+tip+'</small>':''}</button>`
function renderMore(isle,pet,control){
 const go=!!(control&&pet&&!pet.sleep&&!pet.away),
  day=isle.day?.date===new Date().toDateString()?isle.day:{list:[],paid:false}
 const html={
  wishCard:'<b>今日心愿</b>'+['照料一次','完成小游戏','带回藏品'].map((t,i)=>'<p class="'+(day.list.includes(i)?'done':'')+'">'+(day.list.includes(i)?'✓ ':'○ ')+t+'</p>').join('')+
   button(day.paid?'已领取':'领取 5 星粮','wish',undefined,go&&!day.paid&&day.list.length===3),
  sceneCard:(()=>{
   if(day.scene==null)return '<b>今日奇遇</b><p>今天的小岛会发生什么呢？</p>'+button('揭晓今日奇遇','scene',-1,go)
   const [title,line,a,b]=islandEvent(day)
   return '<b>今日奇遇 · '+title+'</b><p>'+line+'</p>'+(day.choice!=null?'<p class="done">今天已选择「'+[a,b][day.choice]+'」，明天再见。</p>':
    '<div class="grid">'+button(a,'scene',0,go,'亲密 +4')+button(b,'scene',1,go,'星粮 +3')+'</div>')
  })(),
  tripCard:pet?.trip!=null?'<b>星际旅行 · '+places[pet.trip]+'</b><p>'+(pet.left>0?'旅途中，剩余 '+pet.left+' 秒':'已经回来啦，带着礼物！')+'</p>'+
   button('接回并领取奖励','trip',-1,!!(control&&pet.left<=0)):
   '<b>星际旅行</b><small>每次消耗 20 能量、10 饱食，回来带礼物和信件</small>'+(go&&(pet.e<20||pet.h<10)?'<p>需要 20 能量和 10 饱食，先喂食或休息吧。</p>':'')+'<div class="grid">'+places.map((v,i)=>
    button(v,'trip',i,go&&pet.e>=20&&pet.h>=10,(i?dur[i]/60+' 分钟':'30 秒')+' · '+loot[i]+(isle.items.includes(i)?' ✓':''))).join('')+'</div>'
 }
 for(const k in html)if($(k).dataset.html!==html[k]){$(k).innerHTML=html[k];$(k).dataset.html=html[k]}
 for(const b of $('more').querySelectorAll('[data-game]'))b.disabled=!go
}
function play(kind){
 if(!canAct())return note('需要可操作权限，且星灵醒着、在家时才能玩。')
 const field=$('field'),info=$('playInfo')
 field.replaceChildren()
 $('play').hidden=false
 let timers=[]
 gameStop=()=>{timers.forEach(clearInterval);timers=[];$('play').hidden=true;gameStop=null}
 const finish=(arg,text)=>{info.textContent=text+' 正在把奖励发到星灵岛…';timers.push(setTimeout(()=>{gameStop?.();send('game',arg)},1200))}
 if(kind==='pairs'){
   field.className=''
   const faces=['☾','✦','◉','☄'],cards=[0,1,2,3,0,1,2,3]
   for(let i=cards.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]]}
   let first=null,lock=false,tries=0,done=0
   info.textContent='翻出相同的星象，配齐四对得 2 星粮、8 成长'
   cards.forEach((c,i)=>{
     const b=document.createElement('button')
     b.className='card2';b.textContent='✧'
     b.onclick=()=>{
       if(lock||b.disabled||first===b)return
       b.textContent=faces[c];b.classList.add('open')
       if(!first){first=b;return}
       tries++
       const prev=first;first=null
       if(prev.textContent!==b.textContent){
         lock=true
         info.textContent='记住位置，再试一次 · 已尝试 '+tries+' 次'
         timers.push(setTimeout(()=>{for(const x of [prev,b]){x.textContent='✧';x.classList.remove('open')}lock=false},800))
         return
       }
       prev.disabled=b.disabled=true
       done++
       info.textContent='已配对 '+done+'/4 · 尝试 '+tries+' 次'
       if(done===4)finish(0,'全部配对！')
     }
     field.append(b)
   })
   return
 }
 field.className='rain'
 const end=Date.now()+15000
 let caught=0
 const tickRain=()=>{
   const left=Math.ceil((end-Date.now())/1000)
   if(left<=0){
     timers.forEach(clearInterval);timers=[]
     return caught?finish(Math.min(25,caught),'接住了 '+caught+' 颗星星！'):(info.textContent='没有接到星星，再试一次吧！')
   }
   info.textContent='点击下落的星星 · '+left+' 秒 · 已接住 '+caught+' 颗'
   const s=document.createElement('button')
   s.className='fall';s.textContent='✦'
   s.style.left=4+Math.random()*80+'%'
   s.onpointerdown=()=>{caught++;s.remove()}
   s.onanimationend=()=>s.remove()
   field.append(s)
 }
 tickRain()
 timers.push(setInterval(tickRain,600))
}
async function poll(){
 clearTimeout(pollTimer)
 if(!token)return show('pairing')
 try{
   const r=await api('status')
   if(r.status===401)return forget('此手机已被移除或配对已失效，请重新配对。')
   if(!r.ok)throw Error()
   render(await r.json())
   fails=0
 }catch{
   fails++
   $('link').textContent='○ 连接中断，正在重连…'
 }
 pollTimer=setTimeout(poll,fails?Math.min(3000*2**Math.min(fails,3),15000):2000)
}
async function send(cmd,arg){
 note('正在发送…')
 // The same nonce on a retry returns the first result instead of a second reward.
 const nonce=Date.now().toString(36)+Math.random().toString(36).slice(2,10)
 for(let attempt=0;attempt<2;attempt++){
   try{
     const r=await api('command',arg===undefined?{cmd,nonce}:{cmd,arg,nonce})
     if(r.status===401)return forget('配对已失效，请重新配对。')
     if(r.status===403)return note('当前为仅查看权限。')
     if(!r.ok)throw Error()
     const d=await r.json()
     if(d.msg){
       lastResult=Math.max(lastResult||0,d.id)
       note(d.msg)
       react(d.msg)
     }else note(d.error||'已发送，等待展示端执行…')
     setTimeout(poll,d.msg?300:1200)
     return
   }catch{}
 }
 note('发送失败，请检查网络。')
}
$('controls').onclick=e=>{const b=e.target.closest('button[data-cmd]');if(b&&!b.disabled)send(b.dataset.cmd)}
$('more').onclick=e=>{
 const b=e.target.closest('button')
 if(!b||b.disabled)return
 if(b.dataset.game)return play(b.dataset.game)
 if(b.dataset.cmd)send(b.dataset.cmd,b.dataset.arg===undefined?undefined:Number(b.dataset.arg))
}
$('pet').onclick=()=>{
 const pet=last?.island.pets.find(q=>q.sign===last.island.id)
 if(!pet||last.role!=='control'||pet.away)return
 const el=$('pet')
 el.classList.remove('poke');void el.offsetWidth;el.classList.add('poke')
 if(!pet.sleep)hearts()
 send(pet.sleep?'sleep':'pet')
}
$('pet').onanimationend=e=>{if(e.animationName==='poke')$('pet').classList.remove('poke')}
$('quit').onclick=()=>gameStop?.()
$('pick').onchange=e=>send('switch',Number(e.target.value))
$('forget').onclick=()=>{if(confirm('解除后需要重新输入配对码。'))forget('已解除本机配对。展示端可在设备列表中移除该设备。')}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()})
poll()

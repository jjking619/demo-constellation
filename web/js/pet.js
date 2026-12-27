'use strict'
let lastTouch=0, lastIdle=0, lightTimer, lastState=''
const sky=$('sky'),pet=$('pet')
function look(x,y){
 pet.style.setProperty('--x',x+'px')
 pet.style.setProperty('--y',y+'px')
}
function move(x,y){
 pet.style.setProperty('--dx',x+'px')
 pet.style.setProperty('--dy',y+'px')
}
function mood(){
 if(!p)return 'egg'
 if(p.end)return saves.clock()>=p.end?'home':'away'
 if(p.sleep)return 'sleep'
 if(face)return 'joy'
 if(p.h<25)return 'hungry'
 if(p.e<20)return 'tired'
 if(p.m<35)return 'sad'
 if(Date.now()-lastTouch>12000 && (lifeMode==='打盹'||(!lifeMode&&Date.now()-lastTouch>60000)))return 'nap'
 return 'idle'
}
function updateMood(){
 const m=mood()
 if(lastState===m)return
 if(lastState==='nap'&&m==='idle')say('醒啦！试试点点周围的星空。')
 lastState=m
 sky.dataset.mood=m
 $('mood').textContent=({egg:'等待孵化',away:'探索中',home:'带礼物回来啦',sleep:'睡梦中',joy:'开心',hungry:'肚子饿了',tired:'有点困',sad:'想一起玩',nap:'打盹中',idle:'自在漫游'})[m]
 pet.innerHTML=art(id,level(p),m==='nap'||m==='sleep'?'sleep':p?.end?'trip':face)
 look(0,0)
 move(0,m==='sleep'||m==='nap'?20:0)
}
function idle(){
 updateMood()
 if(!p||busy||box.open||document.hidden||Date.now()-lastTouch<4000||Date.now()-lastIdle<5500/buddy.tempo())return
 lastIdle=Date.now()
 if(lastState==='idle'||lastState==='away'){
   const r=(Math.random()*2-1)*buddy.tempo()
   move(r*Math.min(86,sky.clientWidth*.16),Math.random()*20-12)
   look(r*5,Math.random()*5-2)
 }
}
function follow(e,travel){
 if(!p||busy||p.sleep||p.end||box.open)return
 lastTouch=Date.now()
 updateMood()
 const r=sky.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top
 const dx=x/r.width-.5,dy=y/r.height-.5
 look(dx*12,dy*10)
 if(!travel)return
 move(dx*(r.width-210),dy*Math.max(20,r.height-252))
 const light=$('light')
 light.style.left=x+'px'
 light.style.top=y+'px'
 light.hidden=false
 clearTimeout(lightTimer)
 lightTimer=setTimeout(()=>light.hidden=true,1050)
}
sky.addEventListener('pointermove',e=>follow(e,false))
sky.addEventListener('click',e=>{if(!e.target.closest('button'))follow(e,true)})
const say=s=>$('msg').textContent=s,level=q=>!q?0:q.x>=100?3:q.x>=35?2:1,phase=['星灵蛋','幼生期','成长期','守护形态'],places=['月光森林','水晶星球','银河深处'],loot=['月光花','星晶石','银河羽'],dur=[30,180,600]
// Simulation time is persisted with each pet, including while other pets are selected.
function tick(){
if(!p)return
let n=Math.floor((Date.now()-p.time)/1000)
if(n<1)return
p.time+=n*1000
p.h=Math.max(0,p.h-n/900);p.m=Math.max(0,p.m-n/1200)
p.e=Math.min(100,p.e+n/(p.sleep?1:300))
}
let buddy
function choose(i,initial=false){
  if(busy)return
  box.close()
  heart.reset()
  lastTouch=Date.now()
  stamp=0
  const selectedBefore=db.id
  id=db.id=i
  $('aquarium').href='index.html?sign='+i
  if(!document.body.classList.contains('compact'))$('gallery').href='hologram.html?sign='+i
  if(location.protocol.startsWith('http') && location.search&&!document.body.classList.contains("compact"))history.replaceState(null,'',location.pathname)
  lifeMode=''
  p=db.pets[i]
  face=''
  clearTimeout(timer)
  tick()
  draw()
  if(!initial || i!==selectedBefore)save()
  buddy.greet()
  refreshLife()
  say(!p?'选择喜欢的星灵，轻触蛋壳唤醒它。':
      p.end?'去探索面板查看旅程。':
      p.sleep?'嘘，星灵正在休息。':'点一下身边的星空，我会追着光跑！')
}
function draw(){
const l=level(p),a=$('actions'),s=$('stats'),rest=p?.sleep,trip=p?.end
document.body.style.setProperty('--a','#'+colors[id])
$('hint').textContent=signs[id][0]+'  /  '+form(p)
lastTouch=Date.now()
lastState=''
updateMood()
heart.cancel()
heart.render(p,lifeMode)
renderTasks()
paintHome()
$('light').hidden=true
$('pet').onclick=()=>care(p?.sleep?'唤醒':p?'摸摸':'孵化')
s.innerHTML='<small>'+signs[id][1]+'　/　'+Object.keys(db.pets).length+' OF 12</small><h2>'+names[id]+' <em>'+signs[id][2]+'︎</em></h2>'
if(!p){
s.innerHTML+='<p>选一颗星灵蛋，点击孵化。其他伙伴可以随时在图鉴里领养。</p><div class="grid">'+signs.map(([n],i)=>`<button class="${i===id?'hot':''}" onclick="choose(${i})">${n}</button>`).join('')+'</div>'
a.innerHTML='<button class="hot" onclick="care(\'孵化\')">✧ 孵化'+names[id]+'</button>';return}
a.innerHTML=trip?'<button class="hot" onclick="trips()">查看探索进度</button>':(rest?['唤醒']:['喂食','摸摸','睡觉']).map(k=>`<button onclick="care('${k}')">${k}</button>`).join('')
if(!trip&&!rest)a.insertAdjacentHTML('beforeend','<button class="bondOpen" onclick="heart.menu()">陪一会</button>')
s.innerHTML+='<div id="bars"></div><div class="row"><span>✦ 星粮 × '+db.food+'</span><span>藏品 '+db.items.length+'/3</span></div><button id="dress" onclick="decorate()">装扮浮岛</button>'
bars()
}
function bars(){if(!p)return;$('bars').innerHTML=['饱食','心情','能量','亲密','成长'].map((k,i)=>{let v=Math.floor([p.h,p.m,p.e,p.b,p.x][i]);return '<div class="row">'+k+'<span>'+v+'</span></div><progress style="--bar:'+['#ffc486','#ff9fc1','#90eddf','#b7acff','var(--a)'][i]+'" max="100" value="'+v+'"></progress>'}).join('')+'<p>'+(p.end?places[p.dest]+' · '+remain():p.sleep?'休息中 · 每秒恢复 1 点能量':p.x<100?'再获 '+((p.x<35?35:100)-p.x)+' 成长即可进化':'已进化为'+form(p))+'</p>'}
function reward(x,msg){
let old=level(p);p.x=Math.min(100,p.x+x);p.b=Math.min(100,p.b+2);p.m=Math.min(100,p.m+6);face='happy';save();draw()
say(msg+(level(p)>old?' ✦ 进化为'+form(p)+'！':''))
clearTimeout(timer);timer=setTimeout(()=>{face='';updateMood()},1700)
}
function care(k){
if(busy)return
if(!p){busy=true;$('pet').className='birth';say('蛋壳裂开了……');setTimeout(()=>{busy=false;$('pet').className='';p=db.pets[id]={h:62,m:75,e:85,x:0,b:0,time:Date.now()};eventForPet('孵化');buddy.greet();reward(0,'你好！我是'+names[id]+'，先喂我一颗星粮吧。')},1050);return}
tick()
if(p.end)return trips()
if(k==='唤醒'||k==='睡觉'){heart.reset();delete p.trace;face='';eventForPet(k);p.sleep=!p.sleep;draw();save();say(p.sleep?'晚安，休息时会恢复能量。':'睡醒啦，一起来玩！');return}
if(p.sleep)return say('先唤醒我吧。')
if(k==='喂食'){if(!db.food)return say('星粮用完了，去捕捉流星吧。');if(p.h>=99)return say('我已经吃饱啦。');advancePath(0,1);eventForPet(k);task(0);db.food--;p.h=Math.min(100,p.h+25);heart.feel('proud');reward(6,'好吃！成长 +6');heart.fx('food')}
else{if(Date.now()-stamp<2600)return say('再等一小会儿，摸摸就能增加成长啦。');stamp=Date.now();advancePath(0,1);eventForPet(k);task(0);heart.feel('warm');reward(2,'喜欢你摸摸我的头！成长 +2');heart.fx('hug')}
}
function openBox(t,html){heart.cancel();$('title').textContent=t;$('body').innerHTML=html;box.showModal()}
function book(){if(busy)return;openBox('星灵图鉴 · '+Object.keys(db.pets).length+'/12','<div class="grid">'+names.map((n,i)=>`<button onclick="choose(${i})">${art(i,level(db.pets[i]),'','b')}${n}<br>${signs[i][0]} · ${form(db.pets[i])}</button>`).join('')+'</div><h3>探索藏品</h3>'+loot.map((v,i)=>db.items.includes(i)?'✦ '+v:'◇ 未发现').join('　'))}
async function startIsland(){
  document.querySelector('main').inert=true
  try {
    await saves.open()
  } catch {
    $('msg').textContent='无法读取存档，已暂停写入。请检查 M2 连接后刷新。'
    return
  }
  buddy=createCompanion()
  document.querySelector('main').inert=false
const requested=new URLSearchParams(location.search).get('sign')
choose(/^(?:[0-9]|1[01])$/.test(requested)?Number(requested):db.id,true)
setInterval(()=>{
 tick()
 animateLife()
 bars()
 idle()
 heart.render(p,lifeMode)
 buddy.pulse()
 if(db.day.date!==new Date().toDateString())renderTasks()
 if(p?.end&&$('claim')){
   if($('flight'))$('flight').value=1-(p.end-saves.clock())/(dur[p.dest]*1000)
   $('claim').textContent=remain()
   $('claim').disabled=p.end>saves.clock()
 }
},1000)
}
initializeStudio()
'use strict'
let lifeMode='', requestNo=0
async function obtainLife(path){
 const r=await fetch('/api/'+path,{headers:{'X-Island':'1'},cache:'no-store',signal:AbortSignal.timeout(8000)})
 if(!r.ok)throw Error()
 return r.json()
}
async function refreshLife(){
 const n=++requestNo
 if(!p||saves.local()){
   lifeMode=''
   $('rhythm').textContent=p?'静态预览':'✧ 等待初遇'
   return
 }
 try{
   const data=(await obtainLife('life'))[id]
   if(n!==requestNo||!data)return
   lifeMode=data.mode
   $('rhythm').textContent='✧ '+names[id]+' · '+lifeMode
 }catch{if(n===requestNo)$('rhythm').textContent='生活状态暂时离线'}
}
function animateLife(){
 const mode=p&&!busy&&!box.open&&lastState==='idle'&&Date.now()-lastTouch>4000?lifeMode:''
 if(sky.dataset.act!==mode)sky.dataset.act=mode
 $('clock').textContent=new Date().toTimeString().slice(0,5)
 $('caption').textContent=names[id]+'  ·  '+(mode||$('mood').textContent)
}
async function diary(){
 if(!p)return say('孵化后就可以写日记啦。')
 if(saves.local())return say('请启动板端服务查看日记。')
 const current=id
 openBox(names[id]+' · 星灵日记','<div id="pages">正在翻页…</div>')
 const root=$('pages')
 try{
   const info=(await obtainLife('diary'))[current]
   if(!info)throw Error()
   root.replaceChildren()
   const add=(tag,str)=>{
     const el=document.createElement(tag)
     el.textContent=str
     root.append(el)
   }
   add('small','性格成长  /  '+info.mode)
   ;['活泼','依恋','好奇','勇气','亲密'].forEach((label,i)=>{
     add('div',label+'　'+info.traits[i])
     const bar=document.createElement('progress')
     bar.max=100
     bar.value=info.traits[i]
     root.append(bar)
   })
   add('p',info.hour===null?'还在学习你的作息。近 30 天内同一时段互动满 3 天后显示。':'最近我们常在 '+info.hour+' 点见面。')
   for(const [day,entry] of info.pages){
     add('h3',day)
     add('p',entry)
   }
 }catch{root.textContent='日记暂时不可用，请等待存档完成后再打开。'}
}
async function immerse(){
 const on=document.body.classList.toggle('immersive')
 animateLife()
 try{
  if(on&&navigator.userActivation?.isActive)await document.documentElement.requestFullscreen()
  else if(document.fullscreenElement)await document.exitFullscreen()
 }catch{} // CSS fills the viewport even in embedded browsers.
}
document.addEventListener('fullscreenchange',()=>{
 if(!document.fullscreenElement&&!document.body.classList.contains('monitor'))document.body.classList.remove('immersive')
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!document.body.classList.contains('monitor')&&document.body.classList.contains('immersive'))immerse()
})
setInterval(()=>{if(buddy&&!document.hidden)refreshLife()},15000)

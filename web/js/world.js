'use strict'
// Only store compact numeric IDs and counters. All artwork and copy are local.
const branches=['星光守护者','银河旅行者','星图学者','极光幻灵']
const seals=['♥','✧','☾','✵']
const themes=['暮光岛','森之月','琉璃海','星云湾']
const palettes=[['#183c58','#57c795'],['#442986','#61d2fc'],['#231449','#d475ac']]
const letters=[
 ['我从树梢捡到一粒发光的种子，听见它在打呼。','月光落在花瓣上，我给你留了最亮的一朵。'],
 ['水晶洞里有一百个回声，每个都在说想你。','我沿着冰蓝的小径走，脚下的星星一颗颗亮起来。'],
 ['星鲸翻了个身，尾巴扫落一整场流星雨。','在银河的尽头，我看见了我们的小岛。']
]
function route(pet){
 const scores=pet?.paths||[0,0,0]
 if(scores.every(x=>x>=3)&&pet.stamps===7)return 3
 return scores.indexOf(Math.max(...scores))
}
function advancePath(i,n){
 p.paths??=[0,0,0]
 p.paths[i]=Math.min(9999,p.paths[i]+n)
}
function form(q){
 return q?.x>=100?branches[route(q)]:phase[level(q)]
}
function crest(q){
 const i=route(q)
 return [
 '<path d="M-32 -72L-40 -105L-16 -94L0 -119L16 -94L40 -105L32 -72Z" fill="#ffd873"/><circle cy="-87" r="6" fill="#e78a71"/>',
 '<g transform="translate(0 -87) rotate(-16)"><circle r="18" fill="#60dcff"/><ellipse rx="43" ry="8" fill="none" stroke="#ffe695" stroke-width="5"/></g>',
 '<path d="M0 -76Q-19 -91 -40 -84V-112Q-19 -119 0 -104Q19 -119 40 -112V-84Q19 -91 0 -76Z" fill="#ad92ff"/><path d="M0 -104V-76"/>',
 '<path d="M0 -126L8 -102L34 -96L8 -88L0 -64L-8 -88L-34 -96L-8 -102Z" fill="#ff91cf"/><ellipse cy="-94" rx="54" ry="21" fill="none" stroke="#82ffe0" stroke-dasharray="5 4"/>'
 ][i]
}
function evolution(){
 if(!p)return say('先孵化星灵吧。')
 const scores=p.paths||[0,0,0]
 openBox('进化星图',`<div class="forecast">${art(id,3,'','forecast')}<div><small>${p.x<100?'预计形态':'当前形态'} · 成长 ${p.x}/100</small><h3>${branches[route(p)]}</h3>100 成长后按最高倾向变换，同分按下列顺序。</div></div>`+
 ['喂食、摸摸 +1','探索领奖 +3','小游戏获奖 +2','三项均达 3，且本伙伴走完三地'].map((s,i)=>
 `<div class="trail ${route(p)===i?'lit':''}"><b>${seals[i]}　${branches[i]}</b><small>${s}</small><strong>${i<3?scores[i]:places.filter((_,j)=>p.stamps&(1<<j)).length+'/3'}</strong></div>`).join('')+
 '<p>倾向从 V6 开始累计。前往旅行收集印章，解锁隐藏形态。</p>')
}
function landscape(i){
 const [skyColor,glow]=palettes[i]
 return `<svg class="view" viewBox="0 0 360 124" aria-hidden="true"><rect width="360" height="124" fill="${skyColor}"/><circle cx="261" cy="48" r="39" fill="${glow}" opacity=".22"/><circle cx="261" cy="48" r="26" fill="#ffe7b2"/>${Array.from({length:23},(_,n)=>`<circle cx="${n*53%357}" cy="${n*n*13%89}" r="${n%3*.6+.45}" fill="white"/>`).join('')}
 <path d="M0 98L65 49L106 77L153 34L245 107L323 60L360 82V124H0Z" fill="${glow}" opacity=".65"/>
 <path d="M0 79Q58 66 152 102T360 77V124H0Z" fill="#101637"/>
 ${i===2?'<ellipse cx="261" cy="48" rx="66" ry="9" fill="none" stroke="#fabaff" stroke-width="4" transform="rotate(-14 261 48)"/>':Array.from({length:9},(_,n)=>`<g transform="translate(${n*44} ${94+n%3*10}) scale(${1-n%4*.13})"><path fill="${i?'#86eeff':'#0c2638'}" d="${i?'M-13 0L-7 -37L4 -52L16 -21L9 0Z':'M-21 4L-10 -14H-16L0 -52L16 -14H10L21 4Z'}"/></g>`).join('')}</svg>`
}
function openWorld(title,html){
 if(box.open){$('title').textContent=title;$('body').innerHTML=html;box.scrollTop=0}
 else openBox(title,html)
}
function paintHome(){
 starPairs.paint()
 sky.dataset.theme=db.theme||0
 renderVista()
 const list=db.display??(db.decor>=0?[db.decor]:[])
 $('deco').innerHTML=list.map(i=>ornament(i)).join('')
}
function decorate(){
 const list=db.display??(db.decor>=0?[db.decor]:[])
 openWorld('我的浮岛',`<p>岛屿风景 · 探索对应地点解锁</p><div class="scenes">${themes.map((name,i)=>
 `<button class="${(db.theme||0)===i?'lit':''}" ${!i||db.items.includes(i-1)?'':'disabled'} onclick="furnish(${i},true)">${i?landscape(i-1):'<div class="dusk">☽</div>'}${name}<small>${i?places[i-1]:'初始'}</small></button>`).join('')}</div>
 <p>陈列台 · 点击摆放或收起，可同时展示三件</p><div class="grid">${loot.map((name,i)=>`<button class="${list.includes(i)?'lit':''}" ${db.items.includes(i)?'':'disabled'} onclick="furnish(${i},false)">${ornament(i)}${name}<small>${list.includes(i)?'已摆放':db.items.includes(i)?'可摆放':'未获得'}</small></button>`).join('')}</div>`)
 starPairs.garden()
}
function furnish(i,theme){
 if(theme){if(i&&!db.items.includes(i-1))return;db.theme=i}
 else{
  if(!db.items.includes(i))return
  db.display??=db.decor>=0?[db.decor]:[]
  db.display=db.display.includes(i)?db.display.filter(j=>j!==i):[...db.display,i]
 }
 paintHome();save();decorate()
}
function album(){
 if(!p)return say("请先孵化一只星灵。")
 const cards=p.cards||[]
 openWorld('旅行邮册 · '+cards.length+'/6',letters.map((texts,i)=>texts.map((line,j)=>{
  const got=cards.includes(2*i+j)
  return `<div class="mail ${got?'':'locked'}">${landscape(i)}<b>0${2*i+j+1}　${places[i]}</b><p>${got?line:'尚未寄达 · 前往这里旅行'}</p></div>`
 }).join('')).join(''))
}
function souvenir(i){
 p.stamps=(p.stamps||0)|(1<<i)
 p.cards??=[]
 let card=i*2+Math.floor(Math.random()*2)
 if(p.cards.includes(card))card^=1
 const fresh=!p.cards.includes(card)
 if(fresh)p.cards.push(card)
 else db.food++
 return card
}
const encounters=[
 ['坠落的星芒','一颗小流星卡在了树梢。','帮它回家','收集星尘'],
 ['水晶来客','小矿工迷了路，朝你晃了晃提灯。','为它指路','交换补给'],
 ['鲸歌电台','一段来自银河深处的旋律在岛上回荡。','陪它哼唱','寻找信号']
]
const extraScenes=[
 ['迷路的萤火虫','一只萤火虫绕着月光花兜圈，像在找回家的小路。','陪它回家','沿途采果'],
 ['冰晶画室','晨光照进冰洞，墙上浮现出一幅尚未完成的星图。','一起画完','收集晶砂'],
 ['远星邮差','一艘纸船载着没有落款的信，轻轻靠在浮岛边。','写封回信','帮忙送信']
]
function islandEvent(d){return (d.extra===true?extraScenes:encounters)[d.scene]}
function surprise(){
 if(!ready())return
 const d=daily()
 if(d.scene==null){d.scene=Math.floor(Math.random()*3);d.extra=Math.random()<0.5;save()}
 const [title,line,a,b]=islandEvent(d)
 openBox('今日奇遇 · '+title,landscape(d.scene)+'<p>'+line+'</p>'+
 (d.choice!=null?'<p>今天已选择「'+[a,b][d.choice]+'」，明天再见。</p>':
 `<div class="scenes"><button onclick="resolveScene(0)">${a}<small>亲密 +4 · 陪伴 +1</small></button><button onclick="resolveScene(1)">${b}<small>星粮 +3 · 探险 +1</small></button></div>`))
}
function resolveScene(choice){
 const d=daily()
 if(!p||d.scene==null||d.choice!=null)return
 d.choice=choice
 if(choice)db.food+=3
 else p.b=Math.min(100,p.b+4)
 advancePath(choice,1)
 eventForPet('奇遇')
 box.close();draw();save()
 say(islandEvent(d)[choice+2]+' ✦ '+(choice?'获得 3 颗星粮':'亲密提升了！'))
}

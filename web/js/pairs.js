'use strict'
// V7.3 · Match pairs and collect lights for the island.
const starPairs=(()=>{
 const motifs=['月牙','晨星','行星','彗星']
 const shapes=[
  '<path fill="#ffe599" d="M45 8A26 26 0 1 0 58 47A27 27 0 0 1 45 8Z"/><path fill="#fff" d="M46 20l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/>',
  '<path fill="#f8b6d9" d="M32 4L39 24L60 32L39 40L32 60L25 40L4 32L25 24Z"/><circle cx="32" cy="32" r="7" fill="white"/>',
  '<circle cx="32" cy="32" r="19" fill="#84caff"/><path d="M14 30Q23 35 50 25" stroke="#bfedff" stroke-width="5" fill="none"/><ellipse transform="rotate(-24 32 32)" cx="32" cy="32" rx="30" ry="8" stroke="#ffe4af" stroke-width="3" fill="none"/>',
  '<path stroke="#92ebd7" stroke-width="4" stroke-linecap="round" d="M12 30L34 8M28 33L53 8M33 46L55 24"/><circle cx="20" cy="43" r="13" fill="#86e4d8"/><circle cx="16" cy="39" r="5" fill="white"/>'
 ]
 const props=[
  ['月灯',1,'<path d="M31 60V15Q31 6 20 9L17 17M22 60H41" stroke="#c8a3ff" fill="none" stroke-width="4"/><circle cx="17" cy="27" r="16" fill="#ffe9a7" opacity=".18"/><circle cx="17" cy="27" r="10" fill="#ffe29a"/><path fill="#fff8d5" d="M17 19l2 6 5 2-5 2-2 6-2-6-5-2 5-2Z"/>'],
  ['星芽',3,'<path d="M32 47V17M32 41Q9 40 8 23Q29 23 32 41M32 36Q34 15 56 20Q52 35 32 36" fill="#85e7ca" stroke="#65c3b8" stroke-width="3"/><path fill="#ffe295" d="M32 1l4 9 10 3-10 4-4 10-4-10-10-4 10-3Z"/><path fill="#b695ec" d="M15 43H49L44 60H20Z"/>'],
  ['小望远镜',5,'<path d="M30 30L12 59M30 30L48 59M30 30V60" stroke="#dfb07d" stroke-width="4" stroke-linecap="round"/><g transform="rotate(-28 31 25)"><rect x="4" y="21" width="29" height="9" rx="3" fill="#a9c9fa"/><rect x="18" y="15" width="37" height="20" rx="5" fill="#9898f5"/><ellipse cx="54" cy="25" rx="6" ry="12" fill="#83edff" stroke="#ffe8b4" stroke-width="3"/></g>']
 ]
 const icon=shape=>'<svg aria-hidden="true" viewBox="0 0 64 64">'+shape+'</svg>'
 function deck(random=Math.random){
   const cards=[0,1,2,3,0,1,2,3]
   for(let i=cards.length-1;i>0;i--){
     const j=Math.floor(random()*(i+1))
     ;[cards[i],cards[j]]=[cards[j],cards[i]]
   }
   return cards
 }
 function round(cards){
   const done=new Set()
   let first=null,locked=false,tries=0
   return {
     flip(i){
       if(locked||!Number.isInteger(i)||i<0||i>=cards.length||done.has(i)||first===i)return null
       if(first===null){first=i;return {type:'first'}}
       const prev=first
       first=null
       tries++
       if(cards[prev]!==cards[i]){
         locked=true
         return {type:'miss',prev,tries}
       }
       done.add(i);done.add(prev)
       return {type:done.size===cards.length?'won':'match',prev,tries,pairs:done.size/2}
     },
     unlock(){locked=false}
   }
 }
 function wins(data){return Number.isSafeInteger(data.pairWins)&&data.pairWins>0?Math.min(data.pairWins,999999):0}
 function placed(data,i){return !!props[i]&&wins(data)>=props[i][1]&&Number.isInteger(data.lights)&&!!(data.lights & (1<<i))}
 function toggle(data,i){
   if(!Number.isInteger(i)||!props[i]||wins(data)<props[i][1])return false
   data.lights=((Number.isInteger(data.lights)?data.lights:0)&7)^(1<<i)
   return true
 }
 function paint(){
   $('garden').innerHTML=props.map(([name,,shape],i)=>placed(db,i)?icon(shape):'').join('')
 }
 function garden(){
   const count=wins(db)
   $('body').insertAdjacentHTML('beforeend','<p>星光花园 · 全岛翻牌通关 '+count+' 次</p><div class="grid lamps">'+props.map(([name,need,shape],i)=>
    '<button data-lamp="'+i+'" aria-pressed="'+placed(db,i)+'" '+(count<need?'disabled':'')+'>'+icon(shape)+name+'<small>'+(count<need?'再通关 '+(need-count)+' 次':placed(db,i)?'已摆放':'可摆放')+'</small></button>').join('')+'</div>')
   for(const b of $('body').querySelectorAll('[data-lamp]'))b.onclick=()=>{
      if(toggle(db,Number(b.dataset.lamp))){paint();save();decorate()}
   }
 }
 function win(){
   const count=db.pairWins=Math.min(wins(db)+1,999999)
   const item=props.find(([,n])=>n===count)
   db.food+=2
   advancePath(2,2)
   eventForPet('游戏')
   task(1)
   heart.feel('bright')
   reward(8,'翻牌完成！星粮 +2，成长 +8')
   return {count,item,next:props.find(([,n])=>n>count)}
 }
 function play(){
   if(!ready())return
   const cards=deck(),session=round(cards),owner=p
   openBox('星光翻牌','<p>翻出相同的星象，配齐四对获得 2 星粮和 8 成长。不限时。</p><div id="matches" aria-label="翻牌区"></div><p role="status" id="matchInfo">选一张牌开始 · 已配对 0/4</p>')
   const root=$('matches'),info=$('matchInfo')
   const active=()=>root.isConnected&&box.open&&owner===p
   function hide(b,i){
     b.textContent='✧'
     b.className=''
     b.setAttribute('aria-label','第 '+(i+1)+' 张，未翻开')
   }
   function finish(tries){
     const {count,item,next}=win()
     openWorld('星光翻牌 · 完成','<div class="pairPrize">'+icon(item?item[2]:shapes[1])+'<h3>'+(item?'解锁了'+item[0]:'四对星象全部点亮')+'</h3><p>'+tries+' 次尝试 · 星粮 +2 · 成长 +8</p><p>'+(next?'再通关 '+(next[1]-count)+' 次解锁'+next[0]:'星光花园的装饰已全部解锁')+'</p><button class="hot" onclick="decorate()">布置花园</button> <button id="anotherPair">再玩一次</button></div>')
     $('anotherPair').onclick=()=>{box.close();play()}
   }
   cards.forEach((symbol,i)=>{
     const b=document.createElement('button')
     hide(b,i)
     root.append(b)
     b.onclick=()=>{
       if(!active())return
       const step=session.flip(i)
       if(!step)return
       b.innerHTML=icon(shapes[symbol])
       b.className='revealed'
       b.setAttribute('aria-label','第 '+(i+1)+' 张，'+motifs[symbol])
       if(step.type==='first'){info.textContent='再找一张'+motifs[symbol];return}
       const prev=root.children[step.prev]
       if(step.type==='miss'){
         info.textContent='记住这两个位置，再试一次。'
         setTimeout(()=>{
           if(!active())return
           hide(b,i);hide(prev,step.prev);session.unlock()
           info.textContent='继续翻牌 · 已尝试 '+step.tries+' 次'
         },850)
         return
       }
       b.disabled=prev.disabled=true
       info.textContent='已配对 '+step.pairs+'/4 · 尝试 '+step.tries+' 次'
       if(step.type==='won')finish(step.tries)
     }
   })
 }
 return {play,win,paint,garden,round,deck,placed,toggle,wins}
})()

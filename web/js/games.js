'use strict'
function daily(){
 const today=new Date().toDateString()
 if(db.day?.date!==today)db.day={date:today,list:[],paid:false}
 return db.day
}
function task(k){
 const d=daily()
 if(!d.list.includes(k))d.list.push(k)
 renderTasks()
}
function renderTasks(){
 const d=daily()
 $('tasks').innerHTML='<b>今日心愿</b>'+['照料一次','完成小游戏','带回藏品'].map((t,i)=>
 d.list.includes(i)?'<span class="done">✓ '+t+'</span>':'<span>○ '+t+'</span>').join('')+
 '<button class="hot" '+(d.paid||d.list.length<3?'disabled':'')+' onclick="bonus()">'+(d.paid?'已领取':'领取 5 星粮')+'</button>'
}
function bonus(){
 const d=daily()
 if(d.paid||d.list.length!==3)return
 d.paid=true
 db.food+=5
 save()
 draw()
 say('今日心愿全部达成，收到了 5 颗星粮！')
}

function ready(){if(busy)return false;if(!p){say('先孵化一只星灵吧！');return false}tick();if(p.sleep||p.end){say(p.sleep?'先唤醒星灵吧。':'星灵正在外面，先查看探索进度。');return false}return true}
function remain(){let n=Math.ceil((p.end-saves.clock())/1000);return n>0?'剩余 '+n+' 秒':'已返回，领取奖励'}
function trips(){
 if(p?.end){
  const i=p.dest
  openBox(places[i],landscape(i)+'<p>星灵正在远行，关闭网页后旅程继续。</p><progress id="flight" max="1" value="'+(1-(p.end-saves.clock())/(dur[i]*1000))+'"></progress><button class="hot" id="claim" '+(p.end>saves.clock()?'disabled':'')+' onclick="claim()">'+remain()+'</button>')
  return
 }
 if(!ready())return
 openBox('星际旅行','<p>每次消耗 20 能量、10 饱食。每地两封信，集齐后再访多得 1 星粮。</p>'+places.map((v,i)=>
 `<button class="destination" onclick="depart(${i})">${landscape(i)}<b>${v} · ${i?dur[i]/60+' 分钟':'30 秒'}</b><small>${loot[i]} · 成长 +${15+i*5} · 星粮 +${2+i} · 邮册 ${(p.cards||[]).filter(c=>Math.floor(c/2)===i).length}/2</small></button>`).join(''))
}
function depart(i){
 if(!saves.idle())return say('请等存档同步完成后再出发。')
 if(!ready())return
 box.close()
 if(p.e<20||p.h<10)return say('先喂食或休息，需要 20 能量和 10 饱食。')
 p.e-=20;p.h-=10;p.dest=i;p.end=saves.clock()+dur[i]*1000
 save();draw();say('我出发啦！可以切换到其他伙伴。')
}
function claim(){
 if(!p?.end||saves.clock()<p.end)return
 if(!saves.idle())return say('请等存档同步完成后再领取。')
 const i=p.dest,previous=p.cards?.length||0,card=souvenir(i)
 advancePath(1,3)
 eventForPet('探索');task(2);buddy.rememberTrip(i);delete p.end;heart.feel('proud');box.close()
 if(!db.items.includes(i))db.items.push(i)
 db.food+=2+i
 const message=loot[i]+' · 星粮 +'+(2+i+Number(previous===p.cards.length))+' · 成长 +'+(15+i*5)
 reward(15+i*5,message)
 openBox(names[id]+' 从'+places[i]+'寄来',landscape(i)+'<h3>'+letters[i][card%2]+'</h3><p>'+message+'</p><button onclick="album()">旅行邮册</button> <button class="hot" onclick="decorate()">布置家园</button>')
}
box.onclose=()=>{if(!box.open)clearInterval(loop)}

function showerWin(x,f){
  advancePath(2,2);eventForPet('游戏');task(1)
  db.food+=f
  heart.feel('bright')
  reward(x,'挑战结束！星粮 +'+f+'，成长 +'+x)
}

// A round owns its field. Ignore late callbacks after closing or replacing the dialog.
function game(lines){
  clearInterval(loop)
  if(!ready())return
  openBox(lines?'星座连线':'捕捉流星','<p id="score"></p><div id="field"></div>')
  const field=$('field'), score=$('score')
  function active(){return box.open && field.isConnected}
  function finish(x,f){
    if(!active())return
    clearInterval(loop)
    box.close()
    if(!x)return say('没有接到星星，再试一次吧！')
    showerWin(x,f)
  }
  if(lines){
    const pts=paths[id]
    const unique=[...new Map(pts.map(pt=>[pt.join(),pt])).values()]
    score.textContent='按数字从小到大点亮'+signs[id][0]+'，完成获得 12 成长和 1 星粮。'
    field.innerHTML='<svg viewBox="-180 -145 360 290" preserveAspectRatio="none"><polyline fill="none" stroke="#78f6fe" stroke-width="2"/></svg>'
    const lit=new Set()
    unique.forEach(([x,y],i)=>{
      const b=document.createElement('button')
      b.style.left=(50+x/3.6)+'%'
      b.style.top=(50+y/2.9)+'%'
      b.textContent=i+1
      b.style.zIndex=100-i
      b.onclick=()=>{
        if(i!==lit.size){
          score.textContent='下一颗是 '+(lit.size+1)+' 号星。'
          return
        }
        b.style.zIndex=1
        b.disabled=true
        b.style.pointerEvents='none'
        b.className='hot'
        lit.add([x,y].join())
        const stop=pts.findIndex(pt=>!lit.has(pt.join()))
        field.querySelector('polyline').setAttribute('points',pts.slice(0,stop<0?pts.length:stop).join(' '))
        if(lit.size===unique.length){
          score.textContent='星图点亮！'
          const ok=document.createElement('button')
          ok.className='hot'
          ok.textContent='领取奖励'
          ok.onclick=()=>finish(12,1)
          score.append(ok)
        }
      }
      field.append(b)
    })
    return
  }
  const end=Date.now()+15000
  let last=0, caught=0
  function drop(){
    if(!active())return
    const now=Date.now()
    if(now>=end)return finish(Math.min(20,caught*2),Math.ceil(caught/3))
    score.textContent='点击下落的星星 · '+Math.ceil((end-now)/1000)+' 秒 · 已接住 '+caught+' 颗'
    if(now-last<600)return
    last=now
    const b=document.createElement('button')
    b.className='star'
    b.textContent='✦'
    b.style.left=8+Math.random()*84+'%'
    b.onclick=()=>{if(Date.now()<end)caught++;b.remove()}
    b.onanimationend=()=>b.remove()
    field.append(b)
  }
  drop()
  loop=setInterval(drop,100)
}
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
function remain(){let n=Math.ceil((p.end-Date.now())/1000);return n>0?'剩余 '+n+' 秒':'已返回，领取奖励'}
function trips(){
if(p?.end){openBox(places[p.dest],'<p>旅程结束后可带回星粮和藏品。关闭网页也会继续计时。</p><button class="hot" id="claim" '+(p.end>Date.now()?'disabled':'')+' onclick="claim()">'+remain()+'</button>');return}
if(!ready())return
openBox('选择目的地','<p>每次消耗 20 能量和 10 饱食。睡觉可以恢复能量。</p>'+places.map((v,i)=>`<p><button onclick="depart(${i})">${v} · ${i?dur[i]/60+' 分钟':'30 秒'}</button>　${loot[i]} + ${2+i} 星粮</p>`).join(''))}
function depart(i){box.close();tick();if(p.e<20||p.h<10)return say('先喂食或休息，需要 20 能量和 10 饱食。');p.e-=20;p.h-=10;p.dest=i;p.end=Date.now()+dur[i]*1000;save();draw();say('我出发啦！可以切换到其他伙伴。')}
function claim(){if(!p.end||Date.now()<p.end)return;let i=p.dest;eventForPet('探索');task(2);buddy.rememberTrip(i);delete p.end;box.close();if(!db.items.includes(i))db.items.push(i);db.food+=2+i;reward(15+i*5,'带回了'+loot[i]+'和 '+(2+i)+' 颗星粮，成长 +'+(15+i*5))}
box.onclose=()=>{if(!box.open)clearInterval(loop)}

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
    eventForPet('游戏');task(1)
    db.food+=f
    reward(x,'挑战结束！星粮 +'+f+'，成长 +'+x)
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
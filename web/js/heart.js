'use strict'
// No timers, DOM or storage in the rules. A past save without a trace is valid.
const heartRules = (() => {
  const minute = 60000
  const labels = {
    egg:'等待孵化', away:'正在旅行', home:'盼你收信', sleep:'睡梦中',
    hungry:'肚子饿了', tired:'有点困', lonely:'想你了', gentle:'静静陪你',
    warm:'很安心', bright:'兴高采烈', curious:'好奇', serene:'悠闲', proud:'心满意足'
  }
  const moves = {
    hug: ['抱抱','warm','靠近一点，我把最软的地方留给你。','要不要靠在一起，安静待一会儿？'],
    stars: ['一起观星','curious','看，那三颗星连起来，像不像一艘小船？','天边有几颗新星，陪我找找看？'],
    five: ['击掌','bright','啪！这一次，我们刚好合拍。','我练了一招，来跟我击个掌吧！']
  }
  const lifetime = {gentle:15, warm:10, bright:6, curious:8, proud:8}
  function feel(q,kind,now){
    if(!q || q.end || q.sleep || !Object.hasOwn(lifetime,kind))return
    q.trace={kind,at:now}
  }
  function read(q,now,mode=''){
    if(!q)return 'egg'
    if(q.end)return now>=q.end?'home':'away'
    if(q.sleep)return 'sleep'
    if(q.h<25)return 'hungry'
    if(q.e<20)return 'tired'
    const t=q.trace
    if(t && Object.hasOwn(lifetime,t.kind) && Number.isFinite(t.at) &&
        now>=t.at && now-t.at<minute*lifetime[t.kind])return t.kind
    if(q.m<35)return 'lonely'
    if(mode==='观星'||mode==='探索小岛')return 'curious'
    if(['撒娇','等你回家','想起你','摆弄纪念品'].includes(mode))return 'warm'
    if(mode==='追星光')return 'bright'
    if(q.m>=85 && q.e>=60)return 'bright'
    return 'serene'
  }
  function suggest(q,sign,mode,now,round){
    const state=read(q,now,mode)
    if(['away','home','sleep','egg','tired','hungry'].includes(state))return null
    if(['lonely','gentle'].includes(state))return 'hug'
    const order=['five','hug','stars']
    const first=mode==='观星'||mode==='探索小岛'?2:['撒娇','等你回家','想起你'].includes(mode)?1:mode==='追星光'?0:[0,1,2,1,0,2,1,2,0,1,2,2][sign]
    return order[(first+round)%3]
  }
  function respond(q,action,now){
    if(!q || q.sleep || q.end || !Object.hasOwn(moves,action))return null
    const [,kind,message]=moves[action]
    const gain=!Number.isFinite(q.bondAt)||now-q.bondAt>=30*minute
    const before=q.b
    if(gain){
      q.b=Math.min(100,q.b+2)
      q.m=Math.min(100,q.m+4)
      q.bondAt=now
    }
    feel(q,kind,now)
    return {message, gain, delta:q.b-before}
  }
  return {read,feel,suggest,respond,labels,moves}
})()

const heart = (() => {
  const now=()=>saves.clock?.()??Date.now()
  const {read,labels,moves}=heartRules
  let offered=null,expires=0,round=0,quietUntil=0,cleanup
  const bar=$('invitation')
  const tones={bright:'#ffdd8b',gentle:'#a4dcff',warm:'#ffbaca',curious:'#bfcaff',
    proud:'#96f5dc',lonely:'#e9cdff',hungry:'#ffc888',tired:'#b8bcff'}
  const descriptions={
    gentle:'想给你留个安静的角落。', warm:'在你身边，我很安心。', bright:'现在特别想跟你击掌！',
    curious:'不知道那颗星的背面是什么样？', proud:'刚刚一起做到的事，我还在回味呢。',
    lonely:'有点想你了，能陪我一会儿吗？', serene:'风刚刚好，想在岛上慢慢走。', hungry:'肚子空空的，想吃点星粮。',
    tired:'眼皮有点沉，想休息一下。', sleep:'正在梦里旅行。', away:'正在路上，回来再跟你分享。',home:'给你带了礼物，去旅行页看看吧。'
  }
  function cancel(){
    offered=null
    bar.hidden=true
  }
  function clearFx(){
    clearTimeout(cleanup)
    $('glints').replaceChildren()
    delete sky.dataset.response
  }
  function reset(){
    cancel()
    clearFx()
    round=0
  }
  function feel(kind){heartRules.feel(p,kind,now())}
  function render(q,mode,monitor=false,stamp=now()){
    const state=read(q,stamp,mode)
    const label=labels[state]
    if(sky.dataset.emotion!==state){
      sky.dataset.emotion=state
      sky.style.setProperty('--tone',tones[state]||'#f4deac')
    }
    if(!monitor){
      const shown=lastState==='nap'?'打盹中':lastState==='joy'?'开心':label
      if($('mood').textContent!==shown)$('mood').textContent=shown
      if(offered && (expires<=stamp || !q || q.sleep || q.end || !db.companion?.auto || box.open || document.hidden))cancel()
    }
    return label
  }
  function fx(kind){
    clearFx()
    if(!p||p.sleep||p.end)return
    const burst=$('glints')
    sky.dataset.response=kind
    const icon={hug:'♥',five:'✦',stars:'✧',food:'✦',gentle:'♡'}[kind]||'✦'
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      for(let j=0;j<9;j++){
        const mote=document.createElement('span')
        mote.textContent=icon
        const a=j*Math.PI/8
        mote.style.setProperty('--tx',Math.round(Math.cos(a)*(88+j%3*17))+'px')
        mote.style.setProperty('--ty',Math.round(-Math.sin(a)*100-16)+'px')
        mote.style.animationDelay=j*55+'ms'
        burst.append(mote)
      }
    }
    cleanup=setTimeout(clearFx,2250)
  }
  function respond(action){
    if(!p||busy||box.open)return ''
    tick()
    const result=heartRules.respond(p,action,now())
    if(!result)return p.end?'等我回岛再一起玩吧。':'先让我睡一会儿吧。'
    cancel()
    quietUntil=Math.max(quietUntil,now()+3*60000)
    lastTouch=Date.now()
    clearTimeout(timer)
    face=''
    lastState=''
    updateMood()
    render(p,lifeMode)
    fx(action)
    bars()
    save()
    const text=result.message+(result.delta>0?'  亲密 +'+Number(result.delta.toFixed(1)):'')
    say(text)
    return result.message
  }
  function invite(){
    if(offered || !p || busy || box.open || document.hidden || !db.companion?.auto ||
       now()<quietUntil || document.body.classList.contains('immersive'))return ''
    const key=heartRules.suggest(p,id,lifeMode,now(),round)
    if(!key)return ''
    offered=key
    round++
    expires=now()+45000
    $('acceptInvite').textContent=moves[key][0]
    $('inviteText').textContent=moves[key][3]
    bar.hidden=false
    return moves[key][3]
  }
  function menu(){
    if(!p||busy||box.open||p.end||p.sleep)return
    cancel()
    const state=read(p,now(),lifeMode)
    openBox(names[id]+' · '+labels[state],
      '<p>'+descriptions[state]+'</p><div class="bonds">'+
      Object.entries(moves).map(([key,a],i)=>'<button data-bond="'+key+'"><b aria-hidden="true">'+['♡','✧','✋'][i]+'</b>'+a[0]+'</button>').join('')+
      '</div><p class="bondHelp">每只星灵每 30 分钟可获得一次亲密 +2、心情 +4。随时都能互动。</p>')
    for(const el of $('body').querySelectorAll('[data-bond]')){
      el.onclick=()=>{box.close();respond(el.dataset.bond)}
    }
  }
  function describe(){
    return descriptions[read(p,now(),lifeMode)]||'等我们见面吧。'
  }
  $('acceptInvite').onclick=()=>{if(offered && now()<expires)respond(offered);cancel()}
  $('laterInvite').onclick=()=>{quietUntil=now()+15*60000;cancel();say('好，接下来 15 分钟我会安静待着。')}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()})
  return {reset,render,feel,fx,respond,invite,cancel,menu,describe,quiet:()=>now()<quietUntil}
})()

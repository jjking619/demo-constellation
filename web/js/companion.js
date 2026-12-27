'use strict'
// Local companion. Only structured memories and settings persist.
function createCompanion(){
  const roles=[
    ['勇敢','小队长，今天想挑战什么？','我们先把最小的那件事拿下。','敢不敢和我比一场流星赛？',1.08],
    ['沉稳','我把浮岛打理好了，坐坐吧。','慢慢来，歇一会儿也算进步。','要不要一起去森林里找月光花？',.88],
    ['好奇','刚刚有两颗星星撞在一起！你看见了吗？','先把烦恼搁在我这儿，尾巴借你靠。','猜猜今晚的星星能连成什么？',1.07],
    ['体贴','今天也给你留了最软的云。','靠近一点吧，我把月光调柔一些。','你想安静看会儿鱼，还是和我聊聊？',.91],
    ['自信','我的太阳又升起来了！','今天你已经做得很好了，给你一枚小勋章。','来一场流星挑战，看看能接住几颗！',1.04],
    ['细心','今天的第一片叶子刚好落在这里。','把手头的事分小一点，先喝口水。','我把星图排好了，想试试连线吗？',.96],
    ['优雅','今天的晚霞和你的心情相配吗？','留一点时间给自己，让心慢慢平静下来。','我们一起给浮岛挑件装饰吧。',.95],
    ['神秘','星星藏了一个秘密，想听吗？','夜色很安静。你可以暂时什么都不做。','银河深处有一根羽毛，想去找找吗？',.90],
    ['爱冒险','风向正好，随时可以出发！','远行也需要停靠，我们先休整一下。','月光森林、水晶星球，你想先去哪儿？',1.09],
    ['坚韧','今天也往前走一小步吧。','爬山要找落脚点，累了就停一停。','再做一次小游戏，看看我们走了多远。',.92],
    ['理性','星鲸在线，今天想研究什么？','建议进入短暂休整模式，起身活动一下吧。','要不要一起看看星球的运行轨迹？',1],
    ['浪漫','我把一小片星海带给你啦。','让烦恼变成泡泡，跟着水流飘走吧。','去鱼缸看一场水里的流星雨吧。',.94]
  ]
  const panel=$('companion'), log=$('history'), input=$('words')
  const settings=db.companion ||= {auto:true}
  const fields={name:'我怎么称呼你',like:'你喜欢的事物',wish:'想让我记住的事'}
  const lengths={name:16,like:36,wish:60}
  let lastEvent='',lastReply=0,nextPrompt=0,round=0
  const role=()=>roles[id]
  const memo=()=>p.memory ||= {}
  const call=()=>memo().name?memo().name+'，':''
  const note=s=>$('voiceNote').textContent=s
  
  function line(text,user=false){
    const row=document.createElement('div')
    row.textContent=text
    if(user)row.className='mine'
    log.append(row)
    while(log.children.length>24)log.firstChild.remove()
    log.scrollTop=log.scrollHeight
  }
  function reply(text,aloud=true){
    lastReply=Date.now()
    line(text)
    if(aloud&&$('speak').checked)readOut(text)
  }
  function recall(){
    const m=memo(), facts=[]
    if(m.name)facts.push('你叫'+m.name)
    if(m.like)facts.push('你喜欢'+m.like)
    if(m.wish)facts.push('你让我记住「'+m.wish+'」')
    if(m.feeling)facts.push('上次你说'+m.feeling)
    if(m.keepsake)facts.push('我们一起找到了'+m.keepsake)
    return facts.length?'我记得'+facts.join('，')+'。':'我还不知道你的喜好，试试告诉我「我喜欢看星星」。'
  }
  function remember(k,value){
    if(!value||value.length>lengths[k])return '请用 1 到 '+lengths[k]+' 个字告诉我。'
    memo()[k]=value
    save()
    return k==='name'?'好，以后我就叫你'+value+'。':k==='like'?'记住啦，你喜欢'+value+'。':'我记下了「'+value+'」。'
  }
  function journal(){
    openBox('记忆簿','<p>记忆随存档保存，仅对这只星灵生效。留空并保存可删除单项。</p><form class="memo" id="editMemo"></form>')
    const form=$('editMemo'), m=memo()
    for(const k in fields){
      const label=document.createElement('label'), field=document.createElement('input')
      label.textContent=fields[k]
      field.name=k
      field.maxLength=lengths[k]
      field.value=m[k]||''
      field.autocomplete='off'
      label.append(field)
      form.append(label)
    }
    const summary=document.createElement('small')
    summary.textContent=['上次心情 · '+(m.feeling||'暂无'),'最近的藏品 · '+(m.keepsake||'暂无'),'相遇天数 · '+(m.visits||1)].join('　')
    form.append(summary)
    form.insertAdjacentHTML('beforeend','<button class="hot">保存记忆</button><button type="button" id="forget">清空这只星灵的记忆</button>')
    form.onsubmit=e=>{
      e.preventDefault()
      for(const k in fields)m[k]=form.elements[k].value.trim()
      save()
      box.close()
      reply('记忆簿已经更新。',false)
    }
    $('forget').onclick=()=>{
      if(!confirm('清空当前星灵的称呼、喜好、约定、心情、相遇记录、日记及习惯？养成进度和藏品会保留。为保护隐私，岛内的全部恢复点也会清除。'))return
      stopVoice()
      eventForPet('清空')
      delete p.memory
      delete p.trace
      heart.reset()
      log.replaceChildren()
      input.value=''
      save()
      box.close()
      reply('这只星灵的记忆已清空。',false)
    }
  }
  function clock(minutes){
    settings.until=minutes?Date.now()+minutes*60000:0
    save()
    updateClock()
    return minutes?'好，'+minutes+' 分钟后提醒你休息。请保持星灵岛页面打开。':'已取消这次休息提醒。'
  }
  function updateClock(){
    const left=Math.ceil((settings.until-Date.now())/60000)
    $('restClock').textContent=!settings.until?'休息提醒':left>0?'剩余 '+left+' 分钟':'提醒到时'
  }
  $('restClock').onclick=()=>{
    openBox('休息提醒','<p>保持页面打开，后台到时会在返回时提醒。此提醒由所有伙伴共享。</p><form class="memo" id="setClock"><input aria-label="分钟" id="minutes" type="number" min="1" max="180" required value="25"><button class="hot">开始计时（分钟）</button></form>')
    $('setClock').onsubmit=e=>{e.preventDefault();box.close();reply(clock(Number($('minutes').value)))}
    if(settings.until){
      const cancel=document.createElement('button')
      cancel.type='button'
      cancel.textContent='取消计时'
      cancel.onclick=()=>{box.close();reply(clock(0))}
      $('setClock').append(cancel)
    }
  }
  function answer(text){
    const t=text.trim().replace(/[。！？，,.!?]+$/u,'').trim()
    const m=memo()
    if(/^(你心情怎么样|你开心吗|你现在什么心情|心情如何|你感觉怎么样)$/.test(t))return heart.describe()
    if(/^(抱抱|抱一下|抱抱我|击掌|一起观星|看星星|一起看星星)$/.test(t))
      return heart.respond(t.startsWith('抱')?'hug':t==='击掌'?'five':'stars')
    if(/^(帮助|你会什么|怎么玩)$/.test(t))return '试试说「我叫小安」「我喜欢骑车」「记住周末去露营」「我累了」「抱抱」「击掌」「一起观星」「你心情怎么样」「喂食」「摸摸」「睡觉」「醒醒」「你饿吗」「去探索」「25分钟后提醒我休息」。'
    if(/你还记得|记得我|我叫什么|我是谁|我喜欢什么|我说过什么|我的喜好/.test(t))return recall()
    if(/^(你是谁|你叫什么|你的性格|介绍自己|你是什么性格)/.test(t))return '我是'+signs[id][0]+'的'+names[id]+'，性格'+role()[0]+'。'+role()[1]
    let match=t.match(/^(?:我叫|叫我|我的名字是|以后叫我)\s*(.+)$/)
    if(match)return remember('name',match[1])
    match=t.match(/^(?:我喜欢|我最喜欢|我的爱好是)\s*(.+)$/)
    if(match)return remember('like',match[1])
    match=t.match(/^(?:请|帮我)?记住[：:，,\s]*(.+)$/)
    if(match)return remember('wish',match[1])
    match=t.replace(/\s/g,'').match(/^(?:请)?([0-9]{1,3}|[一二两三四五六七八九十百零]+)分钟(?:以?后)?提醒我(?:休息|喝水)?$/)
    if(match){
      const num=match[1].replace('两','二'),digits='零一二三四五六七八九'
      const cn=s=>s.split('').reduce((v,d)=>v*10+digits.indexOf(d),0)
      const parts=num.split('十')
      const minutes=/^\d+$/.test(num)?Number(num):/^[一二三四五六七八九]?十[一二三四五六七八九]?$/.test(num)?(cn(parts[0])||1)*10+cn(parts[1]):num.length===1?cn(num):0
      return minutes>=1&&minutes<=180?clock(minutes):'请用 1 到 180 之间的数字设置分钟数。'
    }
    if(/^(取消提醒|停止计时|取消计时)$/.test(t))return clock(0)
    if(/^(秘密|想听|说个秘密|讲个故事|讲故事)$/.test(t))return '昨天，一颗星星掉进了鱼缸。我想捞它，尾巴却碰碎了整片星空。原来那是月亮的倒影。'
    if(/^(你好呀?|嗨|早上好|早安|晚上好|在吗|哈喽)/.test(t))return call()+role()[1]
    if(/^(你饿|你累|状态|你好吗|你怎么样|你现在)/.test(t)){
      tick()
      return '饱食'+Math.floor(p.h)+'，能量'+Math.floor(p.e)+'。'+(p.end?remain():p.sleep?'我在睡觉。':p.h<30?'给我喂点星粮好吗？':p.e<20?'我想休息。':role()[3])
    }
    if(/^(好多了|好些了|好点了)$/.test(t)&&m.feeling){
      m.feeling='好多了'
      heart.feel('warm')
      save()
      return call()+'听你这么说我就放心了。'+role()[3]
    }
    if(/^(陪我玩|我好无聊|好无聊|玩什么|有点无聊)/.test(t))return call()+role()[3]
    if(/^(喂食|吃饭|喂你|喂你吃饭|摸摸你?|睡觉吧?|晚安|醒醒|起床|唤醒)$/.test(t)){
      if(p.end)return remain()
      const action=/醒|起床/.test(t)?'唤醒':/睡|晚安/.test(t)?'睡觉':/摸/.test(t)?'摸摸':'喂食'
      if(p.sleep&&action!=='唤醒')return '我在睡觉，说「醒醒」就好。'
      if(!p.sleep&&action==='唤醒')return '我已经醒啦！'
      if(action==='摸摸'&&Date.now()-stamp<2600)return '好痒呀，等一下再摸吧。'
      care(action)
      return $('msg').textContent
    }
    if(/^(去探索|开始探索|星际探索|星际旅行|去旅行|打开探索)$/.test(t)){
      if(p.sleep)return '先叫醒我吧。'
      trips()
      return p.end?remain():'出发前选一个目的地吧。'
    }
    if(/^(谢谢|多谢)/.test(t))return call()+'不用客气，我一直在浮岛上。'
    if(/^(我|今天|现在|心情|有点|好|很|太|真|不|难过|开心|累|压力)/.test(t)){
      const feeling=/不累|不困|不难过|不伤心/.test(t)?'好多了':/不开心|不高兴|难过|伤心|烦|焦虑|压力|低落/.test(t)?'有点难过':/累|疲惫|困/.test(t)?'有点累':/开心|高兴|快乐|好起来|好多了/.test(t)?'很开心':''
      if(feeling){
        m.feeling=feeling
        const glad=feeling==='好多了'||feeling==='很开心'
        if(!p.sleep&&!p.end){
          clearTimeout(timer)
          heart.feel(glad?'bright':'gentle')
          face=glad?'happy':''
          lastState=''
          updateMood()
          heart.render(p,lifeMode)
          heart.fx(glad?'five':'gentle')
          timer=setTimeout(()=>{face='';updateMood()},1800)
        }
        save()
        return call()+(['好多了','很开心'].includes(feeling)?'这份开心我也收到啦！'+role()[3]:role()[2])
      }
    }
    return '这句我还没学会。可以问「你还记得什么」，或点「帮助」看看我会的说法。'
  }
  function send(text){
    text=text.trim().slice(0,100)
    if(!text||!p||busy||box.open)return
    stopVoice()
    lastTouch=Date.now()
    updateMood()
    heart.cancel()
    line(text,true)
    eventForPet('聊天')
    reply(answer(text))
    save()
  }
  $('talk').onsubmit=e=>{e.preventDefault();send(input.value);input.value=''}
  $('suggest').onclick=e=>{if(e.target.tagName==='BUTTON')send(e.target.textContent)}
  $('journal').onclick=journal
  $('initiative').checked=settings.auto
  $('initiative').onchange=e=>{
    settings.auto=e.target.checked
    if(!settings.auto)heart.cancel()
    nextPrompt=Date.now()+35000
    save()
    reply(settings.auto?'好，我会偶尔来找你。':'我会安静陪着你，已设的休息提醒仍然有效。',false)
  }

  const {readOut,stopVoice,active}=createVoice(role,note,send)
  function greet(){
    stopVoice()
    panel.hidden=!p
    input.value=''
    log.replaceChildren()
    $('trait').textContent=names[id]+' · '+role()[0]
    if(!p)return
    const m=memo(),today=new Date().toDateString()
    const returning=m.lastDay&&m.lastDay!==today
    if(m.lastDay!==today){
      m.visits=(m.visits||0)+1
      m.lastDay=today
      save()
    }
    nextPrompt=Date.now()+35000
    lastEvent=''
    round=0
    const intro=returning&&m.feeling&&!['好多了','很开心'].includes(m.feeling)?'上次你说'+m.feeling+'，今天好些了吗？':
      m.like?'我记得你喜欢'+m.like+'。'+role()[1]:role()[1]
    if(settings.auto&&!heart.quiet())reply(call()+intro,false)
    else reply('安静陪伴中，想聊天时随时叫我。',false)
    updateClock()
  }
  function pulse(){
    if(document.hidden||box.open||busy)return
    if(!p){
      if(settings.until&&settings.until<=Date.now()){
        settings.until=0
        save()
        say('休息时间到了，起来活动一下吧。')
      }
      return
    }
    updateClock()
    const now=Date.now()
    if(active()||now-lastReply<5000)return
    if(settings.until&&settings.until<=now){
      settings.until=0
      save()
      updateClock()
      reply(call()+'时间到啦！放松一下肩膀，喝口水吧。')
      return
    }
    if(!settings.auto||p.sleep||heart.quiet()||now-lastReply<18000||input.value.trim()||document.activeElement===input)return
    const state=mood()
    const cues={
      hungry:'肚子咕咕叫，能给我一颗星粮吗？',
      tired:'有点累了，点「睡觉」让我恢复能量吧。',
      sad:'我想和你一起接流星。',
      home:'我回来啦！点我收下这次的礼物。'
    }
    if(cues[state]&&lastEvent!==state){
      lastEvent=state
      const ask=state==='sad'?heart.invite():''
      reply(call()+(ask||cues[state]))
      nextPrompt=now+180000
      return
    }
    if(!cues[state])lastEvent=''
    if(state!=='idle'||now<nextPrompt||now-lastReply<30000||now-lastTouch<9000)return
    const m=memo()
    if(round%2===0){
      const ask=heart.invite()
      if(ask){
        reply(call()+ask)
        round++
        nextPrompt=now+180000
        return
      }
    }
    const prompts=[role()[3]]
    if(lifeMode==='等你回家')prompts.push('这个点我们常常在一起，今天也陪你看星星。')
    if(lifeMode==='撒娇')prompts.push('我挪过来一点，你摸摸我的头好不好？')
    if(lifeMode==='探索小岛')prompts.push('我刚绕岛走了一圈，要不要听听我发现了什么？')
    if(lifeMode==='追星光')prompts.push('花园的星光一闪一闪的，陪我追一会儿吧！')
    if(lifeMode==='摆弄纪念品')prompts.push('我在擦旅行带回的纪念品，还记得那次出发吗？')
    if(m.wish)prompts.push('你让我记住「'+m.wish+'」，有新进展吗？')
    if(m.like)prompts.push('今天有时间享受一下你喜欢的'+m.like+'吗？')
    if(m.feeling&&!['好多了','很开心'].includes(m.feeling))prompts.push('刚才你说'+m.feeling+'，现在好些了吗？')
    prompts.push('要不要稍微休息一下，看看远处？')
    reply(call()+prompts[Math.floor(round++/2)%prompts.length])
    nextPrompt=now+180000
  }
  return {greet,pulse,rememberTrip:i=>{memo().keepsake=loot[i]},tempo:()=>role()[4]}
}

'use strict'
function createVoice(role, note, send){
  // The browser supplies the microphone and speaker. Inference runs on M2 only.
  const mic=$('mic'), toggle=$('speak')
  let listening=null, playback=null, context=null, available=false
  mic.disabled=toggle.disabled=true
  toggle.checked=false
  function statusHint(){
    note(!available?'请启动 M2 离线服务，当前可打字交流。':mic.disabled?'录音不可用，请从 127.0.0.1 打开。':'M2 离线语音 · 点「说话」开始，再点「结束」发送，限 10 秒。')
  }
  async function connect(){
    try{
      if(!/^https?:$/.test(location.protocol))throw Error()
      const r=await fetch('/api/voice',{cache:'no-store'})
      available=r.ok&&(await r.json()).offline===true
    }catch{available=false}
    toggle.disabled=!available||!window.AudioContext
    mic.disabled=toggle.disabled||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder
    statusHint()
  }
  function audioContext(){
    context ||= new AudioContext()
    return context
  }
  async function request(path,type,body,job){
    const timer=setTimeout(()=>job.controller.abort(),45000)
    try{
      const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':type,'X-Island':'1'},
        body,signal:job.controller.signal,cache:'no-store'})
      if(!r.ok)throw Error('M2 '+r.status)
      return await r.arrayBuffer()
    }finally{clearTimeout(timer)}
  }
  function stopReading(){
    const item=playback
    playback=null
    item?.controller.abort()
    if(item?.source)item.source.stop()
    sky.classList.remove('talking')
  }
  async function readOut(text){
    if(!toggle.checked||toggle.disabled||document.hidden||listening||box.open)return
    stopReading()
    const job=playback={controller:new AbortController()}
    try{
      const ctx=audioContext()
      await ctx.resume()
      const pieces=text.match(/[^，。！？、；]+[，。！？、；]?/g)||[text]
      const chunks=[]
      for(const part of pieces){
        if(chunks.length&&chunks[chunks.length-1].length+part.length<=14)chunks[chunks.length-1]+=part
        else chunks.push(part)
      }
      let ended=Promise.resolve()
      note('M2 正在合成语音…')
      for(const chunk of chunks){
        if(playback!==job)return
        if(!/[一-鿿a-zA-Z0-9]/.test(chunk))continue
        const bytes=await request('speak','application/json',JSON.stringify({text:chunk,speed:role()[4]}),job)
        const audio=await ctx.decodeAudioData(bytes)
        await ended
        if(playback!==job)return
        const src=job.source=ctx.createBufferSource()
        src.buffer=audio
        src.connect(ctx.destination)
        ended=new Promise(resolve=>{src.onended=()=>{if(playback===job)sky.classList.remove('talking');resolve()}})
        sky.classList.add('talking')
        note('M2 正在朗读，点击「说话」可打断。')
        src.start()
      }
      await ended
      if(playback===job){playback=null;statusHint()}
    }catch{
      if(playback===job){stopReading();note('朗读失败，请检查 M2 服务和播放权限。')}
    }
  }
  function stopMic(rec){
    clearTimeout(rec.timer)
    if(rec.recorder?.state==='recording')rec.recorder.stop()
    rec.stream?.getTracks().forEach(track=>track.stop())
  }
  function resetMic(rec){
    if(listening!==rec)return
    listening=null
    stopMic(rec)
    rec.controller.abort()
    mic.textContent='说话'
    mic.setAttribute('aria-pressed','false')
    statusHint()
  }
  function stopVoice(){
    if(listening)resetMic(listening)
    stopReading()
    statusHint()
  }
  async function recognize(rec){
    if(listening!==rec)return
    stopMic(rec)
    mic.textContent='取消'
    note('M2 正在识别…')
    try{
      const bytes=await new Blob(rec.parts).arrayBuffer()
      const audio=await audioContext().decodeAudioData(bytes)
      const frames=Math.min(192000,Math.ceil(audio.duration*16000))
      const off=new OfflineAudioContext(1,frames,16000)
      const src=off.createBufferSource()
      src.buffer=audio
      src.connect(off.destination)
      src.start()
      const samples=(await off.startRendering()).getChannelData(0)
      if(listening!==rec)return
      const pcm=Int16Array.from(samples,x=>Math.max(-32768,Math.min(32767,x*32767)))
      const data=await request('listen','application/octet-stream',pcm,rec)
      if(listening!==rec)return
      const text=JSON.parse(new TextDecoder().decode(data)).text.replace(/\s+/g,'')
      resetMic(rec)
      if(text)send(text)
      else note('没有听清，请靠近麦克风再说一次。')
    }catch{
      if(listening===rec){resetMic(rec);note('识别失败，请完整说一句话，或检查 M2 服务。')}
    }
  }
  mic.onclick=async()=>{
    if(listening){
      if(listening.recorder?.state==='recording')stopMic(listening)
      else resetMic(listening)
      return
    }
    stopReading()
    const rec=listening={controller:new AbortController(),parts:[]}
    mic.textContent='取消'
    note('等待麦克风权限…')
    try{
      await audioContext().resume()
      if(listening!==rec)return
      rec.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true}})
      if(listening!==rec){stopMic(rec);return}
      const r=rec.recorder=new MediaRecorder(rec.stream)
      r.ondataavailable=e=>{if(e.data.size)rec.parts.push(e.data)}
      r.onstop=()=>recognize(rec)
      r.onerror=()=>{if(listening===rec){resetMic(rec);note('录音被中断。')}}
      r.start()
      mic.setAttribute('aria-pressed','true')
      mic.textContent='结束'
      note('正在听…说完请点「结束」，录音仅传给 M2。')
      rec.timer=setTimeout(()=>stopMic(rec),10000)
    }catch(e){
      if(listening===rec){resetMic(rec);note(e.name==='NotAllowedError'?'请允许当前网页使用麦克风。':'麦克风不可用，请检查输入设备。')}
    }
  }
  toggle.onchange=()=>{stopVoice();if(toggle.checked)readOut('我在这里。')}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopVoice()})
  window.addEventListener('pagehide',stopVoice)
  new MutationObserver(()=>{if(box.open)stopVoice()}).observe(box,{attributes:true,attributeFilter:['open']})
  connect()
  return {readOut,stopVoice,active:()=>Boolean(listening||playback)}
}
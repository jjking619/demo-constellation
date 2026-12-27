'use strict'
// Phones only queue commands; the display runs them through the same buttons and save path.
let linkInfo=null, linkBusy=false, linkSeq=0
const roleNames={view:'仅查看',control:'可操作'}
function runCommand(c){
 if(busy||(box.open&&!$('pairView')))return '展示端正忙，请稍后再试'
 if(c.cmd==='switch'){
   if(!db.pets[c.arg])return '还没有孵化'+names[c.arg]
   choose(c.arg)
   return '已切换到'+names[c.arg]
 }
 if(c.cmd==='immerse'){
   immerse()
   return document.body.classList.contains('immersive')?'已进入沉浸陪伴':'已退出沉浸陪伴'
 }
 if(c.cmd==='trip'&&c.arg<0){
   if(!p?.end)return '没有进行中的旅行'
   if(saves.clock()<p.end)return '还在路上 · '+remain()
   claim()
   if(box.open)box.close()
   return $('msg').textContent
 }
 if(['wish','scene','trip','game'].includes(c.cmd)){
   if(!ready())return $('msg').textContent
   const d=daily()
   if(c.cmd==='wish'){
     if(d.paid)return '今日心愿奖励已经领过啦'
     if(d.list.length<3)return '今日心愿还差 '+(3-d.list.length)+' 项'
     bonus()
   }else if(c.cmd==='scene'){
     if(c.arg<0){
       if(d.scene==null){d.scene=Math.floor(Math.random()*3);d.extra=Math.random()<0.5;save()}
       return '今日奇遇 · '+islandEvent(d)[0]
     }
     if(d.scene==null)return '先揭晓今日奇遇吧'
     if(d.choice!=null)return '今天已经做过选择啦'
     resolveScene(c.arg)
   }else if(c.cmd==='trip')depart(c.arg)
   else if(c.arg===0)starPairs.win()
   else showerWin(Math.min(20,c.arg*2),Math.ceil(c.arg/3))
   return $('msg').textContent
 }
 if(!p)return '还没有孵化星灵'
 if(p.end)return names[id]+'正在旅行，回来后再互动吧'
 const before=$('msg').textContent
 care(c.cmd==='feed'?'喂食':c.cmd==='pet'?'摸摸':p.sleep?'唤醒':'睡觉')
 return $('msg').textContent||before
}
async function linkPoll(){
 if(linkBusy||saves.local())return
 // Retry when the server was unreachable while the page loaded.
 if(!linkInfo){linkBusy=true;try{linkInfo=await linkLoad()}catch{}finally{linkBusy=false}return}
 if(!linkInfo.enabled||!buddy)return
 linkBusy=true
 try{
   const r=await fetch('/api/remote/inbox',{headers:{'X-Island':'1'},cache:'no-store',signal:AbortSignal.timeout(5000)})
   if(!r.ok)return
   for(const c of await r.json()){
     let msg
     try{msg=runCommand(c)}catch{msg='执行失败'}
     await fetch('/api/remote/done',{method:'POST',headers:{'X-Island':'1','Content-Type':'application/json'},
       body:JSON.stringify({id:c.id,msg:String(msg||'已执行').slice(0,80)}),signal:AbortSignal.timeout(5000)}).then(r=>r.text()).catch(()=>{})
   }
 }catch{}finally{linkBusy=false}
}
async function linkLoad(action){
 const opts=action?{method:'POST',headers:{'X-Island':'1','Content-Type':'application/json'},body:JSON.stringify(action)}:{headers:{'X-Island':'1'}}
 const r=await fetch('/api/remote',{...opts,cache:'no-store',signal:AbortSignal.timeout(8000)})
 if(!r.ok)throw Error()
 return r.json()
}
async function pairing(action,refresh){
 if(saves.local())return openBox('手机配对','<p>静态预览不支持手机配对。请启动 M2 服务后使用。</p>')
 if(action?.action==='revoke'&&!confirm('移除「'+action.name+'」？它将无法再查看或操作星灵岛。'))return
 const n=++linkSeq
 let info
 try{info=await linkLoad(action&&{action:action.action,id:action.id,role:action.role})}
 catch{return n===linkSeq&&!refresh&&openBox('手机配对','<p>无法连接 M2，请稍后重试。</p>')}
 // Ignore an older background refresh that resolves after a newer change.
 if(n!==linkSeq||(refresh&&!(box.open&&$('pairView'))))return
 linkInfo=info
 if(!box.open||!$('pairView'))openBox('手机配对','<div id="pairView"></div>')
 const root=$('pairView'),add=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;root.append(el);return el}
 root.replaceChildren()
 if(!linkInfo.enabled){
   add('p','手机配对尚未开启。在 M2 上设置 ISLAND_REMOTE=8770 启动服务后，同一局域网内的手机即可连接。')
   return
 }
 add('p','手机与 M2 连接同一网络后，用浏览器打开：')
 for(const url of linkInfo.urls)add('p',url,'pairUrl')
 if(!linkInfo.urls.length)add('p','未检测到局域网地址，请检查 M2 网络。')
 const row=add('div','','row')
 for(const role of ['view','control']){
   const b=document.createElement('button')
   b.textContent='生成配对码 · '+roleNames[role]
   if(role==='control')b.className='hot'
   b.onclick=()=>pairing({action:'invite',role})
   row.append(b)
 }
 if(linkInfo.code){
   add('p',linkInfo.code.code,'pairCode')
   add('small','权限：'+roleNames[linkInfo.code.role]+' · '+linkInfo.code.ttl+' 秒内有效，仅可使用一次')
 }
 add('h3','已配对设备')
 for(const d of linkInfo.devices){
   const line=add('div',(d.online?'● ':'○ ')+d.name+' · '+roleNames[d.role],'point')
   const swap=document.createElement('button'),drop=document.createElement('button')
   swap.textContent=d.role==='view'?'允许操作':'改为仅查看'
   swap.onclick=()=>pairing({action:'role',id:d.id,role:d.role==='view'?'control':'view'})
   drop.textContent='移除'
   drop.onclick=()=>pairing({action:'revoke',id:d.id,name:d.name})
   line.append(swap,drop)
 }
 if(!linkInfo.devices.length)add('p','暂无设备。')
}
linkLoad().then(info=>{linkInfo=info}).catch(()=>{})
setInterval(linkPoll,1500)
setInterval(()=>{if(box.open&&$('pairView'))pairing(null,true)},3000)

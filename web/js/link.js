'use strict'
// Phone commands settle on M2 (backend/rules.py). The display follows the saved revision
// and only runs immersive mode, which has no save effect.
let linkInfo=null, linkBusy=false, linkSeq=0
const roleNames={view:'仅查看',control:'可操作'}
function runCommand(c){
 if(c.cmd!=='immerse')return '展示端版本较旧，请刷新页面'
 if(busy||(box.open&&!$('pairView')))return '展示端正忙，请稍后再试'
 immerse()
 return document.body.classList.contains('immersive')?'已进入沉浸陪伴':'已退出沉浸陪伴'
}
saves.onSync(()=>{
 refreshLife()
 if(db.id!==id&&!busy&&!box.open)return choose(db.id,true)
 p=db.pets[id]
 if(!busy)draw()
})
async function linkPoll(){
 if(linkBusy||saves.local())return
 // Retry when the server was unreachable while the page loaded.
 if(!linkInfo){linkBusy=true;try{linkInfo=await linkLoad()}catch{}finally{linkBusy=false}return}
 if(!linkInfo.enabled||!buddy)return
 linkBusy=true
 try{
   const r=await fetch('/api/remote/inbox',{headers:{'X-Island':'1'},cache:'no-store',signal:AbortSignal.timeout(5000)})
   if(!r.ok)return
   const mail=await r.json()
   if(mail.revision>saves.revision()&&await saves.sync()&&mail.news.length)say('📱 '+mail.news[mail.news.length-1])
   else if(db.id!==id&&!busy&&!box.open&&saves.idle())choose(db.id,true)
   for(const c of mail.cmds){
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

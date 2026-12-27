'use strict'
let managing=false
async function backups(action,entry){
  if(managing||busy)return
  const title='存档管理 · M2'
  const note=text=>openBox(title,'<p>'+text+'</p>')
  if(saves.local())return note('静态预览仅保存在浏览器中。请启动 M2 服务后使用恢复点。')
  if(!saves.idle())return note('存档正在同步，请稍后重试。')
  if(!saves.revision())return note('先孵化一只星灵，完成首次保存。')
  if(action==='restore'&&!confirm('恢复到 '+entry.created.replace('T',' ')+' 的全部星灵、星粮、日记和记忆？当前进度会保留为一个撤销点。'))return
  managing=true
  note('正在连接 M2…')
  const closeButton=box.querySelector('button')
  closeButton.disabled=true
  const prevent=e=>e.preventDefault()
  box.addEventListener('cancel',prevent)
  try {
    const headers={'X-Island':'1','Content-Type':'application/json'}
    const r=await fetch('/api/backups',{headers,cache:'no-store',signal:AbortSignal.timeout(12000),
      ...(action?{method:'POST',body:JSON.stringify({action,id:entry?.id,revision:saves.revision()})}:{})})
    if(r.status===409)return note('进度已在其他页面更新，请刷新后重试。')
    if(!r.ok)throw Error()
    const info=await r.json()
    if(action==='restore'){location.reload();return}
    if(info.revision!==saves.revision())return note('请刷新页面加载最新进度。')
    openBox(title,'<p>当前版本 '+info.revision+' · 全岛进度与日记</p><button class="hot" id="createPoint">新建恢复点</button><p role="status">'+(action==='create'?'已保存恢复点。':'')+'保留最近 5 个手动、7 个每日和 1 个撤销点。恢复后时间仍会向前推进。</p><div id="points"></div>')
    $('createPoint').onclick=()=>backups('create')
    for(const item of info.entries){
      const row=document.createElement('div'),button=document.createElement('button')
      row.className='point'
      const kind={manual:'手动',daily:'每日',undo:'恢复前'}[item.kind]
      row.textContent=kind+' · '+item.created.replace('T',' ')+' · v'+item.revision
      button.textContent='恢复'
      button.onclick=()=>backups('restore',item)
      row.append(button)
      $('points').append(row)
    }
    if(!info.entries.length)$('points').textContent='暂无恢复点。'
  }catch{
    note('无法确认操作结果。请检查 M2 连接，刷新后核对版本。')
  }finally{
    closeButton.disabled=false
    box.removeEventListener('cancel',prevent)
    managing=false
  }
}

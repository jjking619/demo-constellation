'use strict'
// Keep the original browser save intact. A revision is committed only by M2.
const moments=[]
function eventForPet(action){
  if(!saves.local())moments.push([String(id),action])
}
const saves = (() => {
  let offset=0
  let revision = 0, localOnly = false, writing = false, pending = false, conflict = false
  let migrated = false, retry, flight=null, syncing=false, synced=()=>{}
  const status = $('save')
  const label = message => { status.textContent = message }

  // Phone commands settle on M2 and bump the revision; take the newer save as-is.
  function adopt(data) {
    revision = data.revision
    if(data.serverTime)offset=data.serverTime-Date.now()
    const settings=db.companion
    db = data.state
    if(settings)db.companion=Object.assign(settings,db.companion)
    moments.length=0
    synced()
  }

  async function sync(note) {
    if (localOnly || syncing || writing || pending || flight || conflict) return false
    syncing = true
    try {
      const r = await fetch('/api/state', {headers:{'X-Island':'1'}, cache:'no-store', signal:AbortSignal.timeout(8000)})
      if (!r.ok) return false
      const data = await r.json()
      if (!data.state || data.revision <= revision || writing || pending || flight) return false
      adopt(data)
      label(note || '已同步手机端操作 · 存档版本 '+revision)
      return true
    } catch { return false } finally { syncing = false }
  }

  function legacy() {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const state = JSON.parse(raw)
    if (!state?.pets || !signs[state.id]) throw Error('Invalid legacy data')
    return state
  }

  async function open() {
    const http = /^https?:$/.test(location.protocol)
    if (http) {
      const r = await fetch('/api/state', {headers:{'X-Island':'1'}, cache:'no-store', signal:AbortSignal.timeout(10000)})
      if (r.ok) {
        const data = await r.json()
        revision = data.revision
        if(data.serverTime)offset=data.serverTime-Date.now()
        if (data.state) {
          db = data.state
          label('已从 M2 载入 · 存档版本 '+revision)
          return
        }
        const old = legacy()
        if (old && Object.keys(old.pets).length) {
          db = old
          migrated = true
          save()
        } else label('孵化第一只星灵后，进度将保存在 M2 上。')
        return
      }
      if (r.status !== 404) throw Error('Storage unavailable')
    }
    localOnly = true
    db = legacy() || db
    label('静态预览 · 仅使用当前浏览器存档')
  }

  function save() {
    if (localOnly) {
      try { localStorage.setItem(key, JSON.stringify(db)) }
      catch { label('浏览器存档写入失败') }
      return
    }
    if (!Object.keys(db.pets).length || conflict) return
    pending = true
    if (!writing) flush()
  }

  async function flush() {
    clearTimeout(retry)
    writing = true
    label('正在保存到 M2…')
    try {
      while (pending || flight) {
        if (!flight) pending = false
        if (!flight) {
          const events=moments.slice(0,256)
          flight={body:JSON.stringify({revision,state:db,events}),count:events.length}
        }
        const r = await fetch('/api/state', {
          method:'POST', headers:{'Content-Type':'application/json','X-Island':'1'},
          body:flight.body, keepalive:true,
          signal:AbortSignal.timeout(12000)
        })
        if (r.status === 409 && !migrated) {
          // Usually a phone command landed first. Keep M2's result and drop this local change.
          const stale = flight
          flight = null
          pending = false
          writing = false
          if (await sync('手机端刚刚更新了进度，已同步（本机上一步未保存）')) return
          flight = stale
          writing = true
        }
        if ([400,409,413].includes(r.status)) {
          conflict = true
          pending = false
          document.querySelector('main').inert = true
          if (box.open) box.close()
          const warning = document.createElement('dialog')
          warning.innerHTML = '<h2>存档冲突或操作未通过校验</h2><p>当前操作未写入。重新载入后将使用 M2 的最新存档。</p><button class="hot">载入最新存档</button>'
          warning.querySelector('button').onclick = () => location.reload()
          warning.oncancel = e => e.preventDefault()
          document.body.append(warning)
          warning.showModal()
          label('存档冲突，请重新载入。')
          return
        }
        if (!r.ok) throw Error('Write failed')
        revision = (await r.json()).revision
        moments.splice(0,flight.count)
        flight=null
        if(moments.length)pending=true
        refreshLife()
      }
      label((migrated?'旧存档已导入 · ':'')+'已保存到 M2 · 版本 '+revision)
    } catch {
      label('尚未保存，请保持页面打开。连接恢复后自动重试。')
      retry = setTimeout(flush, 4000)
    } finally { writing = false }
  }
  window.addEventListener('beforeunload', e => {
    if (pending || writing || flight) { e.preventDefault(); e.returnValue = '' }
  })
  return {open,save,sync,onSync:f=>{synced=f},local:()=>localOnly,idle:()=>!writing&&!pending&&!flight&&!conflict,revision:()=>revision,clock:()=>Date.now()+offset}
})()
function save(){ saves.save() }

'use strict'
// Keep the original browser save intact. A revision is committed only by M2.
const moments=[]
function eventForPet(action){
  if(!saves.local())moments.push([String(id),action])
}
const saves = (() => {
  let revision = 0, localOnly = false, writing = false, pending = false, conflict = false
  let migrated = false, retry
  const status = $('save')
  const label = message => { status.textContent = message }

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
      while (pending) {
        pending = false
        const events=moments.slice(0,256)
        const r = await fetch('/api/state', {
          method:'POST', headers:{'Content-Type':'application/json','X-Island':'1'},
          body:JSON.stringify({revision,state:db,events}), keepalive:true,
          signal:AbortSignal.timeout(12000)
        })
        if (r.status === 409) {
          conflict = true
          pending = false
          document.querySelector('main').inert = true
          if (box.open) box.close()
          const warning = document.createElement('dialog')
          warning.innerHTML = '<h2>另一页面已保存新进度</h2><p>当前操作未写入。重新载入后将使用 M2 的最新存档。</p><button class="hot">载入最新存档</button>'
          warning.querySelector('button').onclick = () => location.reload()
          warning.oncancel = e => e.preventDefault()
          document.body.append(warning)
          warning.showModal()
          label('存档冲突，请重新载入。')
          return
        }
        if (!r.ok) throw Error('Write failed')
        revision = (await r.json()).revision
        moments.splice(0,events.length)
        if(moments.length)pending=true
        refreshLife()
      }
      label((migrated?'旧存档已导入 · ':'')+'已保存到 M2 · 版本 '+revision)
    } catch {
      label('尚未保存，请保持页面打开。连接恢复后自动重试。')
      pending = true
      retry = setTimeout(flush, 4000)
    } finally { writing = false }
  }
  window.addEventListener('beforeunload', e => {
    if (pending || writing) { e.preventDefault(); e.returnValue = '' }
  })
  return {open,save,local:()=>localOnly}
})()
function save(){ saves.save() }

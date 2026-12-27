'use strict'
// Deterministic scenery. Rebuild only on resize or theme change.
let vistaKey=''
function renderVista(){
 const canvas=$('vista'),w=sky.clientWidth,h=sky.clientHeight
 if(!w||!h||document.body.classList.contains('prism'))return
 const theme=db.theme||0, asleep=!!p?.sleep
 const key=[w,h,theme,asleep,id].join('/')
 if(vistaKey===key)return
 vistaKey=key
 const d=Math.min(1.6,devicePixelRatio,1600/w)
 canvas.width=w*d;canvas.height=h*d
 const ctx=canvas.getContext('2d')
 ctx.scale(d,d)
 let seed=131+id*47+theme*39
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 const tau=Math.PI*2
 function oval(x,y,a,b,c,stroke=false){
  ctx.beginPath();ctx.ellipse(x,y,a,b,0,0,tau)
  if(stroke){ctx.strokeStyle=c;ctx.stroke()}else{ctx.fillStyle=c;ctx.fill()}
 }
 function poly(pts,c){
  ctx.beginPath();pts.forEach(([x,y])=>ctx.lineTo(x,y));ctx.closePath();ctx.fillStyle=c;ctx.fill()
 }
 function glow(x,y,r,c){
  const g=ctx.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,c);g.addColorStop(1,'transparent');oval(x,y,r,r,g)
 }
 const palette=[
 ['#09162f','#314878','#fc9985','#ffdfac','#64f4e1'],
 ['#061c30','#14606b','#72c89d','#fff6c0','#93ffcb'],
 ['#0c1942','#345ba3','#8be2ff','#c3fbff','#7edfff'],
 ['#190e36','#793f83','#fb879f','#ffd4e8','#e5aaff']
 ][theme]
 const [dark,mid,light,sun,ice]=palette
 const grad=ctx.createLinearGradient(0,0,0,h)
 ;[dark,mid,light,mid,dark].forEach((v,i)=>grad.addColorStop([0,.39,.62,.655,1][i],v))
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h)
 glow(w*.3,h*.39,w*.44,ice+'44')
 for(let i=0;i<w*.36;i++){
  const x=w*rand(), y=h*.6*rand(),r=rand()**4*1.5+.22
  oval(x,y,r,r,'#fffde5bb')
  if(r>1.6){glow(x,y,10,'#fff9');oval(x,y,.42,5,'#fff');oval(x,y,4,.42,'#fff')}
 }
 // Backlit planet with inclined orbital rings.
 ctx.save();ctx.translate(w*.78,h*.29);ctx.rotate(-.35)
 const r=Math.min(w*.077,h*.14)
 glow(0,0,r*2.8,sun+'99')
 oval(0,0,r*1.94,r*.31,sun+'77',true)
 const orb=ctx.createLinearGradient(-r,-r,0,r)
 orb.addColorStop(0,'#fffbea');orb.addColorStop(.38,sun);orb.addColorStop(1,mid)
 oval(0,0,r,r,orb)
 for(let i=0;i<7;i++){
  ctx.beginPath();ctx.ellipse(0,0,r*(1.52+i*.045),r*(.23+i*.008),0,0,Math.PI)
  ctx.strokeStyle=sun+(i===1?'ee':'57');ctx.stroke()
 }
 ctx.restore()
 for(let i=0;i<125;i++){
  const x=rand()*w,y=h*(.43+rand()*.2)
  oval(x,y,w*rand()*.12,h*rand()*.01,sun+'18')
 }
 // Perspective projection of a faceted terrain mesh, painted far to near.
 for(let z=16;z>=3;z--){
  function vertex(j,k){
   const x=j/14
   const ridge=(.35+Math.abs(x)*1.9)*(.68+.24*Math.sin(j*.86+k*.42)+.12*Math.sin(j*4+k))
   return [w*(.5+x*1.25),h*(.615+(1.02-ridge*1.48)/k)]
  }
  for(let j=-7;j<7;j++){
   const a=vertex(j,z),b=vertex(j+1,z),c=vertex(j,z+1),e=vertex(j+1,z+1)
   ctx.globalAlpha=.4+(16-z)*.04
   poly([a,b,e],z<6?dark:mid);poly([a,c,e],rand()>.5?dark:mid)
  }
 }
 ctx.globalAlpha=1
 for(let i=0;i<380;i++){
  const y=.63+rand()*.35,x=rand()*w
  oval(x,y*h,w*rand()*.035,.3+rand()*.5,Math.abs(x/w-.78)<.09?sun+'63':ice+'22')
 }
 for(const side of [0,1])for(let j=0;j<54;j++){
  const x=rand()**2*.31,y=h*(.83+rand()*.18-x*.41),size=h*(.04+rand()*.28)*(1-x*2.7)
  const u=w*Math.abs(side-x)
  for(let k=0;k<4;k++){
   const b=y-k*size*.19,a=size*(.22-.032*k)
   poly([[u-a,b],[u,b-.48*size],[u+a,b]],'#07182c')
  }
 }
 if(asleep){ctx.fillStyle='#070a31a1';ctx.fillRect(0,0,w,h)}
 const x=w*.5,y=h*.786,R=Math.min(w*.295,h*.47)
 glow(x,y,R*1.25,ice+'60')
 oval(x,y+R*.14,R,R*.22,'#06132cbd')
 const disk=ctx.createLinearGradient(0,y-R*.2,0,y+R*.2)
 disk.addColorStop(0,ice+'9a');disk.addColorStop(1,'#123755')
 oval(x,y,R,R*.205,disk)
 for(const s of [1,.94,.72,.54])oval(x,y,R*s,R*.205*s,ice,true)
 for(let i=0;i<56;i++){
  const a=i*tau/56
  oval(x+Math.cos(a)*R*.83,y+Math.sin(a)*R*.17,i%7?1:3,1.5,sun)
 }
 oval(x,y,R*.38,R*.07,'#09112d88')
}

function showModes(){
 openBox('展示模式',`<p>本页继续养成。另开一页展示，同一台 M2 每两秒同步进度。</p>
 <a class="mode" href="pet.html?layout=stage" target="_blank" rel="noopener">◉　沉浸桌面 <small>全景 · 时钟 · 只读</small></a>
 <a class="mode" href="pet.html?layout=prism" target="_blank" rel="noopener">◇　四向棱镜 <small>黑底 · 可调大小 · 只读</small></a>
 <a class="mode" href="pet.html?layout=control">⊞　移动控制 <small>紧凑布局 · 保留养成</small></a>
 <p>请只保留一个控制页。手机需先连接 M2 本地服务。</p>`)
}
function initializeStudio(){
 const mode=new URLSearchParams(location.search).get('layout')||location.hash.slice(1)
 if(!['stage','prism'].includes(mode)){
  sky.addEventListener('pointermove',e=>{
   const bounds=sky.getBoundingClientRect()
   const x=(e.clientX-bounds.left)/bounds.width-.5
   $('vista').style.translate=(-2.8*x)+'% 0'
   $('dust').style.translate=(7*x)+'% 0'
  })
  sky.addEventListener('pointerleave',()=>{
   $('vista').style.translate=$('dust').style.translate='0 0'
  })
 }
 new ResizeObserver(renderVista).observe(sky)
 $('dust').innerHTML=Array.from({length:22},(_,i)=>'<i style="left:'+((i*47)%100)+'%;top:'+(84-i*i%41)+'%;animation-delay:-'+i*.71+'s"></i>').join('')
 if(!['stage','prism'].includes(mode)){
  if(mode==='control'){
   document.body.classList.add('compact')
   $('gallery').outerHTML='<a id="gallery" href="pet.html">标准视图</a>'
  }
  startIsland()
  return
 }
 const prism=mode==='prism'
 document.body.className='immersive monitor '+mode
 pet.disabled=true
 $('watch').innerHTML='<time id="clock"></time><span id="caption"></span>'
 document.body.insertAdjacentHTML('beforeend','<div id="lens">'+(prism?'<button id="minus">−</button><button id="plus">＋</button><button id="mirror">镜像</button>':'')+'<button id="screen">全屏</button><a href="pet.html">返回</a></div><span id="linkStatus" role="status">连接 M2…</span>')
 let hide,size=32,reflected=false
 function wake(){
  $('lens').hidden=false
  clearTimeout(hide)
  hide=setTimeout(()=>$('lens').hidden=true,4000)
 }
 for(const event of ['pointermove','pointerdown','keydown','focusin'])document.addEventListener(event,wake)
 wake()
 $('screen').onclick=async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen()
   else await document.documentElement.requestFullscreen()
  }catch{$('screen').textContent='浏览器限制全屏'}
 }
 document.addEventListener('fullscreenchange',()=>$('screen').textContent=document.fullscreenElement?'退出全屏':'全屏')
 if(prism){
  sky.insertAdjacentHTML('beforeend','<div id="quad"></div>')
  function resize(n){
   size=Math.max(18,Math.min(38,size+n))
   $('quad').style.setProperty('--size',size+'vmin')
  }
  $('minus').onclick=()=>resize(-2)
  $('plus').onclick=()=>resize(2)
  $('mirror').onclick=()=>{
   reflected=!reflected
   $('quad').style.setProperty('--flip',reflected?-1:1)
   $('mirror').textContent=reflected?'取消镜像':'镜像'
  }
 }
 let version=-1,previous='',happyUntil=0
 async function poll(){
  try{
   const snapshot=await obtainLife('state')
   if(version!==snapshot.revision){
    const next=snapshot.state
    const incoming=next?.pets[next.id]
    if(p&&id===next?.id&&incoming?.b>p.b)happyUntil=Date.now()+2300
    if(next)db=next
    id=db.id;p=db.pets[id]
    version=snapshot.revision
    previous=''
    document.body.style.setProperty('--a','#'+colors[id])
    paintHome()
   }
   const info=(await obtainLife('life'))[id]
   $('linkStatus').textContent=p?'':'请在控制页孵化或选择星灵'
   const feeling=heart.render(snapshot.state?.pets[id],info?.mode||'',true,snapshot.serverTime||Date.now())
   const act=info?.mode||''
   sky.dataset.act=act
   const state=p?.sleep?'sleep':p?.end?'trip':Date.now()<happyUntil?'happy':act==='打盹'?'sleep':''
   $('clock').textContent=new Date().toTimeString().slice(0,5)
   $('caption').textContent=names[id]+' · '+(act&&act!==feeling?feeling+' · '+act:feeling)
   if(previous!==state+id){
    previous=state+id
    sky.dataset.mood=state
    if(prism)$('quad').innerHTML=[0,90,180,270].map(a=>'<div style="--angle:'+a+'deg">'+art(id,level(p),state,'face'+a)+'</div>').join('')
    else pet.innerHTML=art(id,level(p),state)
   }
  }catch{$('linkStatus').textContent='M2 未连接 · 自动重试中'}
  setTimeout(poll,2000)
 }
 poll()
}

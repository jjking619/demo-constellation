'use strict'
const fs=require('node:fs'),path=require('node:path')
const heart=fs.readFileSync(path.join(__dirname,'web/js/heart.js'),'utf8')
const rules=new Function(heart.split('const heart =')[0]+';return heartRules')()
function checkHeart(r){
  let passed=0
  function check(value,msg){if(!value)throw Error(msg);passed++}
  const t=1800000000000
  const q={h:70,e:50,m:70,b:30}
  check(r.read(null,t)==='egg','egg')
  check(r.read(q,t)==='serene','legacy save')
  check(r.suggest(q,2,'',t,0)==='stars','Gemini')
  check(r.suggest(q,2,'',t,1)!=='stars','rotation')
  check(r.read(q,t,'探索小岛')==='curious'&&r.read(q,t,'想起你')==='warm'&&r.read(q,t,'追星光')==='bright','autonomy mood')
  check(r.suggest(q,0,'探索小岛',t,0)==='stars'&&r.suggest(q,2,'追星光',t,0)==='five','autonomy invite')
  check(r.suggest({...q,m:28},2,'',t,0)==='hug','lonely')
  check(r.suggest({...q,sleep:true},2,'',t,1)===null,'sleep')
  check(r.suggest({...q,h:3},2,'',t,1)===null,'food first')
  check(r.respond({...q,end:t+1},'five',t)===null,'travel')
  check(r.respond(q,'toString',t)===null,'unrecognized action')
  check(r.respond(q,'hug',t).delta===2 && q.m===74,'first reward')
  check(r.read(q,t)==='warm','hug')
  check(!r.respond(q,'five',t+10).gain && q.b===32,'rapid tap')
  check(r.read(JSON.parse(JSON.stringify(q)),t+20)==='bright','persist')
  check(r.read(q,t+7*60000)==='serene','decay')
  check(r.respond(q,'stars',t+1800000).gain && q.b===34,'cooldown')
  r.feel(q,'gentle',t)
  check(r.read(q,t)==='gentle','empathy')
  check(r.read({...q,h:20},t)==='hungry','priority')
  check(r.read({...q,e:10},t)==='tired','tired')
  check(r.read({...q,end:t},t)==='home','home')
  check(r.read({...q,sleep:true},t)==='sleep','rest')
  const cap={m:99,b:100,h:90,e:80}
  check(r.respond(cap,'five',t).delta===0 && cap.m===100,'cap')
  check(r.read({...q,trace:{kind:'constructor',at:t}},t)==='serene','invalid trace')
  return passed
}
console.log(checkHeart(rules)+' emotion checks passed')
const html=fs.readFileSync(path.join(__dirname,'web/pet.html'),'utf8')
const scripts=Array.from(html.matchAll(/src="(js\/[a-z]+\.js)"/g),m=>fs.readFileSync(path.join(__dirname,'web',m[1]),'utf8')).join('\n;\n')
new Function(scripts)
const flow=new Function("let ms=1800000000000\nconst Date=class extends globalThis.Date{static now(){return ms}}\nconst elements={}\nfunction element(){return {children:[],open:false,hidden:false,textContent:'',value:'',dataset:{},style:{setProperty(){}},classList:{remove(){},add(){},contains(){return false}},replaceChildren(){this.children=[]},append(e){this.children.push(e)},insertAdjacentHTML(pos,html){this.innerHTML+=html},addEventListener(){},close(){this.open=false},showModal(){this.open=true},querySelectorAll(){return []}}}\nconst document={getElementById(id){return elements[id]??=element()},body:element(),createElement:element,addEventListener(){},hidden:false}\nconst window={addEventListener(){}},location={protocol:'file:'},MutationObserver=class{observe(){}},localStorage={setItem(k,v){this[k]=v},getItem(k){return this[k]}}\nconst setInterval=()=>{},setTimeout=()=>{},clearTimeout=()=>{},clearInterval=()=>{},matchMedia=()=>({matches:false})\n"+scripts.replace(/initializeStudio\(\)\s*$/,'')+'\n'+"let passed=0\nfunction ok(test,s){if(!test)throw Error(s);passed++}\nsaves.open()\ndb.pets[2]={h:60,e:80,m:65,b:20,x:41,time:ms}\nbuddy=createCompanion()\nchoose(2,true)\nok($('actions').innerHTML.includes('陪一会'),'missing action')\nms+=36000;buddy.pulse()\nok(!$('invitation').hidden&&$('acceptInvite').textContent==='一起观星','first invitation')\n$('laterInvite').onclick()\nms+=60000;buddy.pulse()\nok(heart.quiet()&&$('invitation').hidden,'snooze')\nms+=900000\nconst send=text=>{$('words').value=text;$('talk').onsubmit({preventDefault(){}})}\nsend('我有点累')\nok(sky.dataset.emotion==='gentle'&&face!=='happy','empathy')\ntick();const initialM=p.m;send('抱抱')\nok(p.b===22&&p.m===initialM+4&&sky.dataset.emotion==='warm','hug')\nsend('击掌')\nok(p.b===22&&sky.dataset.emotion==='bright','no repeated gain')\nsend('一起观星')\nok(sky.dataset.emotion==='curious'&&$('glints').children.length===9,'stars')\nsend('你心情怎么样')\nok($('history').children.at(-1).textContent.includes('背面'),'mood answer')\nok(JSON.parse(localStorage[key]).pets[2].trace.kind==='curious','save')\ncare('睡觉')\nok(heart.respond('five').includes('睡')&&sky.dataset.emotion==='sleep','sleep')\ncare('唤醒')\nheart.menu()\nok(box.open&&$('body').innerHTML.includes('一起观星'),'menu')\nbox.close()\n$('initiative').onchange({target:{checked:false}})\nms+=500000;buddy.pulse()\nok($('invitation').hidden,'quiet switch')\nchoose(1)\nok(sky.dataset.emotion==='egg'&&$('invitation').hidden,'switch')\nreturn passed")
console.log(flow()+' mock UI checks passed')

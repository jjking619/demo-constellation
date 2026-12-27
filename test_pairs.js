'use strict'
const fs=require('node:fs')
const src=fs.readFileSync('web/js/pairs.js','utf8')
function testPairs(game){
 let n=0
 function check(x){if(!x)throw Error('failed check '+(n+1));n++}
 for(let i=0;i<30;i++)check(game.deck().sort().join('')==='00112233')
 const a=game.round([0,1,2,3,0,1,2,3])
 check(!a.flip(-1)&&!a.flip(8))
 check(a.flip(0).type==='first'&&!a.flip(0))
 check(a.flip(1).type==='miss'&&!a.flip(4))
 a.unlock()
 for(let i=0;i<4;i++){
   check(a.flip(i).type==='first')
   const result=a.flip(i+4)
   check(result.pairs===i+1&&result.type===(i===3?'won':'match'))
   check(!a.flip(i)&&!a.flip(i+4))
 }
 const data={}
 check(!game.toggle(data,0))
 for(let i=0;i<3;i++){
   data.pairWins=1+i*2
   check(game.toggle(data,i)&&game.placed(JSON.parse(JSON.stringify(data)),i))
   check(!game.toggle(data,i+1))
   check(game.toggle(data,i)&&!game.placed(data,i))
 }
 check(game.wins({pairWins:'5'})===0)
 check(game.wins({pairWins:-1})===0)
 return n
}

console.log('Rules',testPairs(new Function(src+'\nreturn starPairs')()))
console.log('Flows',new Function(src+'\n'+"let p={},db={food:0},n=0,callbacks=[],events=0,earned=0,taskCount=0,root,box={open:false,close(){this.open=false}}\nconst $=id=>id==='matches'?root:{}\nfunction check(x){if(!x)throw Error('flow '+(n+1));n++}\nconst document={createElement(){return {setAttribute(){}}}}\nfunction openBox(){if(root)root.isConnected=false;box.open=true;root={isConnected:true,children:[],append(b){this.children.push(b)}}}\nfunction openWorld(){root.isConnected=false}\nfunction setTimeout(fn){callbacks.push(fn)}\nfunction reward(x){earned+=x}\nfunction task(){taskCount++}\nfunction eventForPet(){events++}\nfunction advancePath(){}\nfunction ready(){return true}\nconst heart={feel(){}}\nstarPairs.play()\nconst old=root\nold.children[0].onclick()\nconst other=old.children.find(b=>!b.innerHTML)\nother.onclick()\nbox.close()\nstarPairs.play()\ncallbacks.forEach(fn=>fn())\ncheck(root.children.every(b=>!b.innerHTML))\nold.children.forEach(b=>b.onclick())\ncheck(events===0)\nfor(let cycle=1;cycle<=5;cycle++){\n if(cycle>1)starPairs.play()\n const cards=root.children\n for(let i=0;i<cards.length;i++){\n   if(cards[i].disabled)continue\n   for(let j=i+1;j<cards.length;j++){\n     if(cards[j].disabled)continue\n     cards[i].onclick();cards[i].onclick();cards[j].onclick()\n     while(callbacks.length)callbacks.shift()()\n     if(cards[i].disabled)break\n   }\n }\n cards.forEach(b=>b.onclick())\n check(earned===8*cycle&&events===cycle&&db.food===2*cycle&&db.pairWins===cycle&&taskCount===cycle)\n}\nreturn n")())

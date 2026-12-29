import os,tempfile,time,sqlite3,unittest,copy,sys,json,threading,http.client
from collections import Counter
from contextlib import closing
from datetime import datetime,timedelta
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock
sys.path.insert(0,str(Path(__file__).resolve().parent/'backend'))
import storage
import life
import remote
import rules
import server
class Saves(unittest.TestCase):
 def setUp(self):
    tmp=tempfile.TemporaryDirectory()
    self.addCleanup(tmp.cleanup)
    storage.DATA=Path(tmp.name)
    storage.FILE=storage.DATA/'island.sqlite3'
    storage.init()
    self.pet=dict(h=70,m=70,b=30,e=50,x=5,time=int(time.time()*1000))
    self.state=dict(id=2,pets={'2':self.pet},items=[],food=5)
 def write(self,rev,*actions):
    return storage.write(dict(revision=rev,state=self.state,events=[['2',a] for a in actions]))
 def test_replay(self):
    self.assertEqual(self.write(0,'游戏'),1)
    storage.init()
    self.assertEqual(self.write(0,'游戏'),1)
    self.assertIsNone(self.write(0,'喂食'))
    with closing(sqlite3.connect(storage.FILE)) as c:
        self.assertEqual(c.execute('SELECT sum(n) FROM moments').fetchone()[0],1)
 def test_travel(self):
    self.pet.update(end=int(time.time()*1000)-100,dest=0)
    self.write(0)
    del self.pet['end']
    self.pet.update(cards=[0],stamps=1,x=20)
    self.state.update(items=[0],food=7)
    with self.assertRaises(ValueError):self.write(1,'探索','探索')
    self.state['food']=20
    with self.assertRaises(ValueError):self.write(1,'探索')
    self.state['food']=7
    self.assertEqual(self.write(1,'探索'),2)
    self.assertEqual(self.write(1,'探索'),2)
    with self.assertRaises(ValueError):self.write(2,'探索')
 def test_early(self):
    self.pet.update(end=int(time.time()*1000)+60000,dest=1)
    self.write(0)
    del self.pet['end']
    with self.assertRaises(ValueError):self.write(1,'探索')
    with self.assertRaises(ValueError):self.write(1)
 def test_restore(self):
    self.write(0,'游戏')
    snap=storage.snapshots(dict(action='create',revision=1))['entries'][0]
    self.state['food']=9
    self.write(1,'摸摸')
    restore=dict(action='restore',revision=1,id=snap['id'])
    self.assertIsNone(storage.snapshots(restore))
    restore['revision']=2
    result=storage.snapshots(restore)
    self.assertEqual(result['revision'],3)
    self.assertEqual(storage.read()['state']['food'],5)
    self.assertNotIn('摸了摸',str(storage.observe(True)))
    self.assertIsNone(self.write(1,'摸摸'))
    storage.snapshots(dict(action='restore',revision=3,id=result['entries'][0]['id']))
    self.assertEqual(storage.read()['state']['food'],9)
    self.assertIn('摸了摸',str(storage.observe(True)))
 def test_rollover(self):
    self.write(0)
    for i in range(8):storage.snapshots(dict(action='create',revision=1))
    self.write(1)
    self.write(2)
    self.assertEqual(len(storage.snapshots()['entries']),6)
    self.write(3,'清空')
    self.assertFalse(storage.snapshots()['entries'])
 def test_daily(self):
    self.state['day']=dict(date='test',list=[0,1,2],paid=True)
    self.write(0)
    self.state['day']['paid']=False
    with self.assertRaises(ValueError):self.write(1)
 def test_behaviour(self):
    pet=dict(h=70,m=70,b=30,e=80,x=5,time=0)
    calm=[40,40,40,40,30]
    def tally(traits=calm,state={},q=pet,done={}):
        return Counter(life.behave('2',q,traits,state,s,done)[0] for s in range(3000))
    plain=tally()
    self.assertFalse({'追星光','想起你','摆弄纪念品'}&set(plain))
    curious=tally([40,40,95,95,30],dict(pairWins=5,lights=4,items=[0,1,2]))
    self.assertGreater(curious['观星']+curious['探索小岛'],1.4*(plain['观星']+plain['探索小岛']))
    self.assertNotIn('追星光',tally(state=dict(pairWins=0,lights=1)))
    self.assertIn('追星光',tally(state=dict(pairWins=1,lights=1)))
    tired=tally(q=dict(pet,e=30))
    self.assertFalse({'雀跃','追星光','探索小岛'}&set(tired))
    self.assertGreater(tired['伸懒腰'],plain['伸懒腰'])
    fond=dict(pet,memory=dict(like='看海'),cards=[0,1])
    self.assertTrue({'想起你','摆弄纪念品'}<=set(tally(q=fond)))
    self.assertIn('看海',next(life.behave('2',fond,calm,{},s,{})[1] for s in range(3000)
                              if life.behave('2',fond,calm,{},s,{})[0]=='想起你'))
    habit=tally(done={'观星':12,'雀跃':2})
    self.assertGreater(habit['观星'],plain['观星'])
    self.assertEqual(life.behave('2',pet,calm,{},7,{}),life.behave('2',pet,calm,{},7,{}))
 def test_autonomy(self):
    noon=datetime(2026,12,25,14,5)
    class Clock(datetime):
        @classmethod
        def now(cls,tz=None):return noon
    self.pet['time']=int(noon.timestamp()*1000)
    with mock.patch.object(storage,'datetime',Clock):
        self.write(0)
        info=storage.observe(background=True)['2']
        storage.observe(background=True)
        self.assertIn(info['mode'],life.HOBBIES)
        self.assertTrue(info['why'])
        self.assertEqual((storage.read()['revision'],storage.read()['state']['food']),(1,5))
        with closing(sqlite3.connect(storage.FILE)) as c:
            self.assertEqual(c.execute('SELECT action,n FROM moments').fetchall(),[(info['mode'],1)])
            for day in ('2026-12-22','2026-12-23','2026-12-24'):
                c.execute('INSERT INTO moments VALUES(?,?,?,?,1)',('2',day,14,'观星'))
            c.commit()
        journal=storage.observe(True)['2']
        self.assertIsNone(journal['hour'])
        self.assertEqual(journal['hobby'],'观星')
        self.assertIn(life.HOBBIES[info['mode']],str(journal['pages']))
        with self.assertRaises(ValueError):self.write(1,'探索小岛')
        self.pet['h']=10
        self.write(1)
        hungry=storage.observe(background=True)['2']
        self.assertEqual((hungry['mode'],storage.read()['state']['food']),('想吃星粮',5))
class Remote(unittest.TestCase):
 def setUp(self):
    Saves.setUp(self)
    remote.init()
    remote.offer=None
    remote.display=-1e9
    for store in (remote.queue,remote.sent,remote.results,remote.active,remote.played,remote.seen,remote.news,rules.petted):
        store.clear()
    storage.write(dict(revision=0,state=self.state,events=[]))
 def paired(self,role):
    remote.invite(role)
    got=remote.pair(remote.pending()['code'],'p')
    return got['token'],remote.device(got['token'])
 def later(self,seconds):
    real=datetime.now()
    class Clock(datetime):
        @classmethod
        def now(cls,tz=None):return real+timedelta(seconds=seconds)
    return mock.patch.object(storage,'datetime',Clock)
 def test_pairing(self):
    self.assertIsNone(remote.pair('000000','x'))
    remote.invite('view')
    code=remote.pending()['code']
    wrong=str((int(code)+1)%10**6).zfill(6)
    for _ in range(remote.TRIES):self.assertIsNone(remote.pair(wrong,'x'))
    self.assertIsNone(remote.pair(code,'x'))
    remote.invite('view')
    code=remote.pending()['code']
    later=time.monotonic()+remote.CODE_TTL+1
    with mock.patch.object(remote.time,'monotonic',return_value=later):
        self.assertIsNone(remote.pair(code,'x'))
    got=remote.pair(code,' 小安\x00的手机 ')
    self.assertEqual((got['role'],got['name']),('view','小安的手机'))
    self.assertIsNone(remote.pair(code,'again'))
    with closing(sqlite3.connect(storage.FILE)) as c:
        self.assertNotIn(got['token'],str(c.execute('SELECT * FROM devices').fetchall()))
    with self.assertRaises(PermissionError):remote.enqueue(remote.device(got['token']),'feed')
    self.assertEqual(storage.read()['revision'],1)
 def test_commands(self):
    token,dev=self.paired('control')
    # The display page is closed: the command still settles on M2.
    got=remote.enqueue(dev,'feed')
    self.assertEqual((got['msg'],got['revision']),('好吃！成长 +6',2))
    saved=storage.read()['state']
    self.assertEqual((saved['food'],saved['pets']['2']['h'],saved['pets']['2']['x'],saved['day']['list']),(4,95,11,[0]))
    with closing(sqlite3.connect(storage.FILE)) as c:
        self.assertEqual(c.execute('SELECT action FROM moments').fetchall(),[('喂食',)])
    # A display tab holding the old revision cannot overwrite the phone's result.
    self.assertIsNone(storage.write(dict(revision=1,state=self.state,events=[])))
    self.assertEqual(remote.enqueue(dev,'switch',3)['error'],'还没有孵化月光水母')
    for bad in (('switch',12),('switch','3'),('save',None),('feed',None,'x'*41),('feed',None,7)):
        with self.assertRaises(ValueError):remote.enqueue(dev,*bad)
    self.assertIn('展示端',remote.enqueue(dev,'immerse')['error'])
    box=remote.inbox()
    self.assertEqual((box['cmds'],box['news'],box['revision']),([],['好吃！成长 +6'],2))
    n=remote.enqueue(dev,'immerse')['id']
    self.assertEqual(remote.inbox()['cmds'],[dict(id=n,cmd='immerse',arg=None)])
    remote.done(dict(id=n,msg='已进入沉浸陪伴'))
    info=remote.status(dev)
    self.assertEqual([r['msg'] for r in info['results']],['好吃！成长 +6','已进入沉浸陪伴'])
    self.assertEqual((info['island']['food'],info['island']['pets'][0]['sign'],info['display']),(4,2,True))
    remote.manage(dict(action='role',id=dev['id'],role='view'))
    with self.assertRaises(PermissionError):remote.enqueue(remote.device(token),'feed')
    remote.manage(dict(action='revoke',id=dev['id']))
    self.assertIsNone(remote.device(token))
 def test_retry(self):
    _,dev=self.paired('control')
    first=remote.enqueue(dev,'feed',nonce='a1')
    self.assertEqual(remote.enqueue(dev,'feed',nonce='a1'),first)
    self.assertEqual(storage.read()['state']['food'],4)
    self.assertIn('msg',remote.enqueue(dev,'pet',nonce='a2'))
    self.assertEqual(remote.enqueue(dev,'pet',nonce='a3')['error'],'再等一小会儿，摸摸就能增加成长啦。')
    self.assertEqual(storage.read()['revision'],3)
    with mock.patch.object(remote.time,'monotonic',return_value=time.monotonic()+rules.PET_GAP+1):
        self.assertIn('msg',remote.enqueue(dev,'pet'))
    self.assertEqual(storage.read()['state']['pets']['2']['x'],5+6+2+2)
 def test_play(self):
    _,dev=self.paired('control')
    for bad in (('scene',2),('trip',3),('trip',-2),('game',26),('game',True)):
        with self.assertRaises(ValueError):remote.enqueue(dev,*bad)
    self.assertEqual(remote.enqueue(dev,'trip',-1)['error'],'没有进行中的旅行')
    self.assertEqual(remote.enqueue(dev,'scene',0)['error'],'先揭晓今日奇遇吧')
    self.assertIn('今日奇遇',remote.enqueue(dev,'scene',-1)['msg'])
    rev=storage.read()['revision']
    remote.enqueue(dev,'scene',-1)
    self.assertEqual(storage.read()['revision'],rev)
    self.assertIn('获得 3 颗星粮',remote.enqueue(dev,'scene',1)['msg'])
    self.assertEqual(remote.enqueue(dev,'scene',0)['error'],'今天已经做过选择啦')
    self.assertEqual(remote.enqueue(dev,'game',0)['msg'],'翻牌完成！星粮 +2，成长 +8')
    self.assertEqual(remote.enqueue(dev,'game',3)['error'],'休息一下再领奖励吧')
    with mock.patch.object(remote.time,'monotonic',return_value=time.monotonic()+remote.GAP+1):
        self.assertEqual(remote.enqueue(dev,'game',3)['error'],'休息一下再领奖励吧')
    with mock.patch.object(remote.time,'monotonic',return_value=time.monotonic()+remote.SHOWER_GAP+1):
        self.assertEqual(remote.enqueue(dev,'game',3)['msg'],'挑战结束！星粮 +1，成长 +6')
    state=storage.read()['state']
    self.assertEqual((state['food'],state['pairWins'],state['pets']['2']['x'],state['day']['games']),(11,1,19,2))
    self.assertEqual(remote.enqueue(dev,'wish')['error'],'今日心愿还差 2 项')
    self.assertIn('出发',remote.enqueue(dev,'trip',0)['msg'])
    self.assertEqual(remote.enqueue(dev,'feed')['error'],'双生星狐正在旅行，回来后再互动吧')
    self.assertIn('还在路上',remote.enqueue(dev,'trip',-1)['error'])
    with self.later(31):
        self.assertEqual(remote.enqueue(dev,'trip',-1)['msg'],'月光花 · 星粮 +2 · 成长 +15')
        self.assertEqual(remote.enqueue(dev,'trip',-1)['error'],'没有进行中的旅行')
    state=storage.read()['state']
    pet=state['pets']['2']
    self.assertEqual((state['items'],state['food'],pet['x'],pet['stamps'],len(pet['cards']),pet['memory']['keepsake']),
                     ([0],13,34,1,1,'月光花'))
    self.assertEqual((round(pet['e']),round(pet['h'])),(30,60))
    self.assertEqual(remote.enqueue(dev,'feed')['msg'],'好吃！成长 +6 ✦ 进化为成长期！')
    self.assertEqual(remote.enqueue(dev,'wish')['msg'],'今日心愿全部达成，收到了 5 颗星粮！')
    self.assertEqual(remote.enqueue(dev,'wish')['error'],'今日心愿奖励已经领过啦')
    info=remote.status(dev)['island']
    self.assertEqual((info['food'],info['items'],info['wins']),(17,[0],1))
 def test_rest(self):
    _,dev=self.paired('control')
    self.state['pets']['3']=dict(self.pet)
    storage.write(dict(revision=1,state=self.state,events=[]))
    self.assertEqual(remote.enqueue(dev,'switch',3)['msg'],'已切换到月光水母')
    self.assertEqual(storage.read()['state']['id'],3)
    self.assertEqual(remote.enqueue(dev,'sleep')['msg'],'晚安，休息时会恢复能量。')
    self.assertEqual(remote.enqueue(dev,'feed')['error'],'先唤醒我吧。')
    self.assertEqual(remote.enqueue(dev,'wish')['error'],'先唤醒星灵吧。')
    self.assertEqual(remote.enqueue(dev,'sleep')['msg'],'睡醒啦，一起来玩！')
    state=storage.read()['state']
    self.assertEqual((state['pets']['3']['sleep'],state['pets']['2'].get('sleep')),(False,None))
    full=dict(self.state,food=0,day=dict(date=rules.today(datetime.now()),list=[],paid=False,games=rules.GAMES_PER_DAY))
    with self.assertRaises(rules.Refused):rules.apply(copy.deepcopy(full),'game',0,0,datetime.now())
    with self.assertRaises(rules.Refused):rules.apply(copy.deepcopy(full),'feed',None,0,datetime.now())
 def test_lan(self):
    srv=ThreadingHTTPServer(('127.0.0.1',0),server.Phone)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    self.addCleanup(srv.server_close)
    self.addCleanup(srv.shutdown)
    def call(method,path,body=None,token=None):
        c=http.client.HTTPConnection('127.0.0.1',srv.server_port,timeout=5)
        h={'X-Island':'1','Content-Type':'application/json'}
        if token:h['Authorization']='Bearer '+token
        c.request(method,path,body if body is None else json.dumps(body),h)
        r=c.getresponse()
        data=r.read()
        c.close()
        return r.status,data
    for path in ('/api/state','/api/backups','/api/remote','/api/life','/js/pet.js','/js/storage.js'):
        self.assertEqual(call('GET',path)[0],404)
    for path in ('/index.html','/hologram.html','/phone.html'):
        self.assertEqual(call('GET',path)[0],200)
    self.assertEqual(call('GET','/pet.html?sign=2')[0],302)
    self.assertEqual(call('POST','/api/state',dict(revision=1,state=self.state))[0],404)
    self.assertEqual(call('GET','/api/status')[0],401)
    self.assertEqual(call('GET','/api/status',token='x'*43)[0],401)
    self.assertEqual(call('POST','/api/command',dict(cmd='feed'))[0],401)
    self.assertEqual(call('POST','/api/pair',dict(code='123456'))[0],403)
    remote.invite('control')
    status,data=call('POST','/api/pair',dict(code=remote.pending()['code'],name='phone'))
    token=json.loads(data)['token']
    status,data=call('GET','/api/status',token=token)
    self.assertEqual((status,json.loads(data)['role']),(200,'control'))
    self.assertEqual(call('GET','/phone.html')[0],200)
    self.assertEqual(storage.read()['revision'],1)
    status,data=call('POST','/api/command',dict(cmd='feed',nonce='n-1'),token=token)
    self.assertEqual((status,json.loads(data)['msg']),(200,'好吃！成长 +6'))
    self.assertEqual(call('POST','/api/command',dict(cmd='feed',nonce='n-1'),token=token),(200,data))
    self.assertEqual(call('POST','/api/command',dict(cmd='feed',nonce=5),token=token)[0],400)
    self.assertEqual((storage.read()['revision'],storage.read()['state']['food']),(2,4))
if __name__=='__main__':unittest.main()

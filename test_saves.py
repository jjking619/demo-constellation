import os,tempfile,time,sqlite3,unittest,copy,sys
from collections import Counter
from contextlib import closing
from datetime import datetime
from pathlib import Path
from unittest import mock
sys.path.insert(0,str(Path(__file__).resolve().parent/'backend'))
import storage
import life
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
if __name__=='__main__':unittest.main()

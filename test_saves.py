import os,tempfile,time,sqlite3,unittest,copy,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent/'backend'))
import storage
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
    with sqlite3.connect(storage.FILE) as c:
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
if __name__=='__main__':unittest.main()


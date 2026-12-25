"""Time-based simulation and personal history. All timestamps use M2 local time."""
from datetime import datetime

ACTIONS = {
    '奇遇': '今天岛上发生了奇遇，我们一起做了选择。',
    '孵化': '我第一次睁开眼睛，看见了这座岛。',
    '喂食': '我们一起吃了星粮。',
    '摸摸': '你摸了摸我的头，我悄悄往前靠了一点。',
    '睡觉': '你陪我进入梦乡。', '唤醒': '醒来第一眼就看到了你。',
    '聊天': '我们聊了一会儿天。', '游戏': '我们一起完成了星空挑战。',
    '探索': '我带着礼物从远方回来啦。'
}


def init(c):
    c.executescript("""
        CREATE TABLE IF NOT EXISTS moments(
            pet TEXT, day TEXT, hour INTEGER, action TEXT, n INTEGER,
            PRIMARY KEY(pet,day,hour,action));
        CREATE TABLE IF NOT EXISTS diary(
            pet TEXT, day TEXT, opening TEXT, PRIMARY KEY(pet,day));
    """)


def record(c, events, pets, now):
    if not isinstance(events, list) or len(events)>256:
        raise ValueError()
    for item in events:
        if not isinstance(item,list) or len(item)!=2:
            raise ValueError()
        k, action = item
        if not isinstance(k,str) or k not in pets or not isinstance(action,str):
            raise ValueError()
        if action == '清空':
            for table in ('moments','diary'):
                c.execute('DELETE FROM '+table+' WHERE pet=?',(k,))
        elif action in ACTIONS:
            c.execute("""INSERT INTO moments VALUES(?,?,?,?,1)
                         ON CONFLICT DO UPDATE SET n=n+1""",
                      (k,now.date().isoformat(),now.hour,action))
        else:
            raise ValueError()


def advance(p, ms):
    seconds = max(0, (ms-p['time'])//1000)
    p['time'] += seconds*1000
    p['h'] = max(0,p['h']-seconds/900)
    p['m'] = max(0,p['m']-seconds/1200)
    p['e'] = min(100,p['e']+seconds/(1 if p.get('sleep') else 300))


def profile(c,k,p,now):
    totals = dict(c.execute('SELECT action,sum(n) FROM moments WHERE pet=? GROUP BY action',(k,)))
    def score(action,offset):
        return min(100,30+(int(k)*13+offset)%35+3*totals.get(action,0))
    traits = [score('游戏',7),score('摸摸',15),score('聊天',21),score('探索',0),int(p['b'])]
    habit = c.execute("""SELECT hour,count(DISTINCT day) AS days FROM moments
                         WHERE pet=? AND day>=date(?,'-29 days') GROUP BY hour
                         HAVING days>=3 ORDER BY days DESC,max(day) DESC,hour LIMIT 1""",
                      (k,now.date().isoformat())).fetchone()
    ms = int(now.timestamp()*1000)
    advance(p,ms)
    if p.get('end'):
        mode = '归来' if ms>=p['end'] else '远行'
    elif p.get('sleep'):
        mode = '熟睡'
    elif p['h']<25:
        mode = '想吃星粮'
    elif p['e']<20 or now.hour<6 or now.hour>=23:
        mode = '打盹'
    elif p['m']<35:
        mode = '想抱抱'
    elif habit and now.hour==habit[0]:
        mode = '等你回家'
    else:
        # A stable weighted decision for each minute, shared by all displays.
        weights = [traits[0],traits[1]+traits[4],traits[2]+traits[3],55]
        roll = (ms//60000*137+int(k)*43)%sum(weights)
        for mode,weight in zip(['雀跃','撒娇','观星','伸懒腰'],weights):
            roll -= weight
            if roll<0:
                break
    return dict(mode=mode,traits=traits,hour=habit[0] if habit else None)


def daily(c,k,p,now):
    day = now.date().isoformat()
    if c.execute('SELECT 1 FROM diary WHERE pet=? AND day=?',(k,day)).fetchone():
        return
    mode = profile(c,k,p.copy(),now)['mode']
    opening = ['今天的第一缕星光落在了岛上。','星风吹过，我又长大了一点。','今天的云像一团星粮。'][(int(k)+now.toordinal())%3]
    c.execute('INSERT INTO diary VALUES(?,?,?)',(k,day,opening+' 当时的状态是'+mode+'。'))


def history(c,k):
    pages=[]
    for day,start in c.execute('SELECT day,opening FROM diary WHERE pet=? ORDER BY day DESC LIMIT 30',(k,)):
        rows=c.execute("""SELECT action,sum(n) FROM moments WHERE pet=? AND day=?
                          GROUP BY action ORDER BY min(hour),min(rowid)""",(k,day))
        pages.append([day,start+''.join(ACTIONS[a]+('（共%d次）'%n if n>1 else '') for a,n in rows)])
    return pages

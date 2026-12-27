"""Time-based simulation and personal history. All timestamps use M2 local time."""
from datetime import datetime
import hashlib

ACTIONS = {
    '奇遇': '今天岛上发生了奇遇，我们一起做了选择。',
    '孵化': '我第一次睁开眼睛，看见了这座岛。',
    '喂食': '我们一起吃了星粮。',
    '摸摸': '你摸了摸我的头，我悄悄往前靠了一点。',
    '睡觉': '你陪我进入梦乡。', '唤醒': '醒来第一眼就看到了你。',
    '聊天': '我们聊了一会儿天。', '游戏': '我们一起完成了星空挑战。',
    '探索': '我带着礼物从远方回来啦。'
}
# Idle activities chosen by the pet itself. Only the heartbeat records them,
# so a browser save cannot forge these diary lines.
HOBBIES = {
    '雀跃': '我在草地上蹦蹦跳跳。',
    '撒娇': '我在你常坐的地方蹭了好久。',
    '观星': '我抬头数了好一会儿星星。',
    '伸懒腰': '我舒舒服服地伸了个懒腰。',
    '探索小岛': '我自己绕着小岛探险了一圈。',
    '追星光': '我追着花园里的星光跑来跑去。',
    '摆弄纪念品': '我把旅行带回的纪念品擦得亮亮的。',
    '想起你': '我想起了你喜欢的东西。'
}
TEXTS = {**ACTIONS, **HOBBIES}
# Pair-game wins that unlock 月灯, 星芽 and 小望远镜, matching web/js/pairs.js.
LAMPS = (1, 3, 5)
SLOT = 600000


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


def garden(state):
    wins = state.get('pairWins')
    wins = wins if type(wins) is int and wins > 0 else 0
    lights = state.get('lights')
    lights = lights if type(lights) is int else 0
    return [wins >= need and bool(lights & 1 << i) for i, need in enumerate(LAMPS)]


def behave(k, p, traits, state, slot, done):
    """Pick an idle activity. Each 10-minute slot gives the same answer on every display."""
    lively, clingy, curious, brave, close = traits
    lamps = garden(state)
    tired = p['e'] < 40
    keepsakes = len(p.get('cards', [])) + len(state.get('display', []))
    memory = p.get('memory')
    like = memory.get('like') if isinstance(memory, dict) else None
    options = [
        ('雀跃', 0 if tired else lively, '活泼 %d，忍不住蹦跳' % lively),
        ('追星光', 0 if tired or not any(lamps[:2]) else lively//2 + 20*sum(lamps[:2]), '花园里的星光在闪'),
        ('撒娇', clingy + close + (30 if p['m'] < 50 else 0),
         '有点想你了' if p['m'] < 50 else '依恋 %d，想贴着你' % clingy),
        ('观星', curious + (40 if lamps[2] else 0),
         '小望远镜已经架好' if lamps[2] else '好奇 %d，想看星星' % curious),
        ('探索小岛', 0 if tired else (curious+brave)//2 + 10*len(state.get('items', [])),
         '好奇 %d · 勇气 %d' % (curious, brave)),
        ('摆弄纪念品', 12*min(keepsakes, 5), '收藏了 %d 件旅行纪念' % keepsakes),
        ('想起你', close//2 if isinstance(like, str) and like else 0, '记得你喜欢%s' % like),
        ('伸懒腰', 60 if tired else 35, '精力 %d，先歇一歇' % p['e'] if tired else '享受悠闲时光'),
    ]
    # Long-term memory: activities done more often in the last 30 days become a little more likely.
    most = max(done.values(), default=0)
    options = [(mode, weight + (15*done.get(mode, 0)//most if most else 0), why)
               for mode, weight, why in options if weight > 0]
    seed = hashlib.sha256(('%s:%d' % (k, slot)).encode()).digest()
    roll = int.from_bytes(seed[:4], 'big') % sum(weight for _, weight, _ in options)
    for mode, weight, why in options:
        roll -= weight
        if roll < 0:
            break
    if most >= 3 and done.get(mode) == most:
        why += ' · 最近最爱'
    return mode, why


def profile(c,k,p,now,state=None):
    totals = dict(c.execute('SELECT action,sum(n) FROM moments WHERE pet=? GROUP BY action',(k,)))
    def score(action,offset):
        return min(100,30+(int(k)*13+offset)%35+3*totals.get(action,0))
    traits = [score('游戏',7),score('摸摸',15),score('聊天',21),score('探索',0),int(p['b'])]
    # Autonomous activities run around the clock, so only user interactions form the meeting habit.
    habit = c.execute("""SELECT hour,count(DISTINCT day) AS days FROM moments
                         WHERE pet=? AND day>=date(?,'-29 days') AND action NOT IN (%s) GROUP BY hour
                         HAVING days>=3 ORDER BY days DESC,max(day) DESC,hour LIMIT 1""" % ','.join('?'*len(HOBBIES)),
                      (k,now.date().isoformat(),*HOBBIES)).fetchone()
    done = dict(c.execute("""SELECT action,count(*) FROM moments WHERE pet=? AND day>=date(?,'-29 days')
                             AND action IN (%s) GROUP BY action""" % ','.join('?'*len(HOBBIES)),
                          (k,now.date().isoformat(),*HOBBIES)))
    ms = int(now.timestamp()*1000)
    advance(p,ms)
    if p.get('end'):
        mode, why = ('归来','带着礼物回来了，等你打开') if ms>=p['end'] else ('远行','正在旅途中')
    elif p.get('sleep'):
        mode, why = '熟睡', '你哄我睡着了'
    elif p['h']<25:
        mode, why = '想吃星粮', '肚子饿了，等你喂星粮'
    elif p['e']<20 or now.hour<6 or now.hour>=23:
        mode, why = '打盹', '精力只剩 %d' % p['e'] if p['e']<20 else '夜深了'
    elif p['m']<35:
        mode, why = '想抱抱', '心情低落，想要抱抱'
    elif habit and now.hour==habit[0]:
        mode, why = '等你回家', '%d 点常和你见面' % habit[0]
    else:
        mode, why = behave(k,p,traits,state or {},ms//SLOT,done)
    hobby = max(done, key=done.get) if done and max(done.values())>=3 else None
    return dict(mode=mode,why=why,traits=traits,hour=habit[0] if habit else None,hobby=hobby)


def wander(c,k,info,now):
    # At most one line per activity per hour, however often the heartbeat runs.
    if info['mode'] in HOBBIES:
        c.execute('INSERT OR IGNORE INTO moments VALUES(?,?,?,?,1)',
                  (k,now.date().isoformat(),now.hour,info['mode']))


def daily(c,k,p,now,state=None):
    day = now.date().isoformat()
    if c.execute('SELECT 1 FROM diary WHERE pet=? AND day=?',(k,day)).fetchone():
        return
    mode = profile(c,k,p.copy(),now,state)['mode']
    opening = ['今天的第一缕星光落在了岛上。','星风吹过，我又长大了一点。','今天的云像一团星粮。'][(int(k)+now.toordinal())%3]
    c.execute('INSERT INTO diary VALUES(?,?,?)',(k,day,opening+' 当时的状态是'+mode+'。'))


def history(c,k):
    pages=[]
    for day,start in c.execute('SELECT day,opening FROM diary WHERE pet=? ORDER BY day DESC LIMIT 30',(k,)):
        rows=c.execute("""SELECT action,sum(n) FROM moments WHERE pet=? AND day=?
                          GROUP BY action ORDER BY min(hour),min(rowid)""",(k,day))
        pages.append([day,start+''.join(TEXTS[a]+('（共%d次）'%n if n>1 else '') for a,n in rows)])
    return pages

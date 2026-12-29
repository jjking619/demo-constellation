"""Server-side settlement for phone commands, mirroring the display rules in web/js
(pet.js care/reward, games.js, world.js, pairs.js win, heart.js feel) so a paired phone
works without the display page. Every function mutates a state copy inside storage.act."""
import math
import random
import time

NAMES = '烈焰幼龙 翠晶灵牛 双生星狐 月光水母 太阳幼狮 森林灵鹿 星羽蝶 暗夜灵蝎 星翼天马 岩晶山羊 机械星鲸 梦幻锦鲤'.split()
PHASE = ('星灵蛋', '幼生期', '成长期', '守护形态')
BRANCHES = ('星光守护者', '银河旅行者', '星图学者', '极光幻灵')
LOOT = ('月光花', '星晶石', '银河羽')
DUR = (30, 180, 600)
ENCOUNTERS = (('坠落的星芒', '帮它回家', '收集星尘'), ('水晶来客', '为它指路', '交换补给'),
              ('鲸歌电台', '陪它哼唱', '寻找信号'))
EXTRA = (('迷路的萤火虫', '陪它回家', '沿途采果'), ('冰晶画室', '一起画完', '收集晶砂'),
         ('远星邮差', '写封回信', '帮忙送信'))
# Matches Date.prototype.toDateString on the display, which keys the daily wishes.
DAYS = ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun')
MONTHS = ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')
PET_GAP = 2.6
GAMES_PER_DAY = 30

petted = {}


class Refused(Exception):
    """A valid command that the current state does not allow; nothing is written."""


def today(now):
    return f"{DAYS[now.weekday()]} {MONTHS[now.month - 1]} {now.day:02d} {now.year}"


def daily(state, now):
    day = state.get('day')
    if not isinstance(day, dict) or day.get('date') != today(now):
        day = state['day'] = dict(date=today(now), list=[], paid=False)
    return day


def task(state, now, k):
    day = daily(state, now)
    if k not in day['list']:
        day['list'].append(k)


def path(p, i, n):
    paths = p.setdefault('paths', [0, 0, 0])
    paths[i] = min(9999, paths[i] + n)


def feel(p, kind, ms):
    if not p.get('end') and not p.get('sleep'):
        p['trace'] = dict(kind=kind, at=ms)


def level(p):
    return 3 if p['x'] >= 100 else 2 if p['x'] >= 35 else 1


def form(p):
    if p['x'] < 100:
        return PHASE[level(p)]
    scores = p.get('paths', [0, 0, 0])
    if all(s >= 3 for s in scores) and p.get('stamps') == 7:
        return BRANCHES[3]
    return BRANCHES[scores.index(max(scores))]


def reward(p, x, msg):
    old = level(p)
    p['x'] = min(100, p['x'] + x)
    p['b'] = min(100, p['b'] + 2)
    p['m'] = min(100, p['m'] + 6)
    return msg + (' ✦ 进化为' + form(p) + '！' if level(p) > old else '')


def ready(p):
    if not p:
        raise Refused('先孵化一只星灵吧！')
    if p.get('sleep'):
        raise Refused('先唤醒星灵吧。')
    if p.get('end'):
        raise Refused('星灵正在外面，先查看探索进度。')


def scene(day):
    return (EXTRA if day.get('extra') is True else ENCOUNTERS)[day['scene']]


def claim(state, key, p, ms, now):
    i = p['dest']
    cards = p.setdefault('cards', [])
    before = len(cards)
    p['stamps'] = p.get('stamps', 0) | 1 << i
    card = 2 * i + random.randrange(2)
    if card in cards:
        card ^= 1
    if card in cards:
        state['food'] += 1
    else:
        cards.append(card)
    path(p, 1, 3)
    task(state, now, 2)
    if not isinstance(p.get('memory'), dict):
        p['memory'] = {}
    p['memory']['keepsake'] = LOOT[i]
    del p['end']
    feel(p, 'proud', ms)
    if i not in state['items']:
        state['items'].append(i)
    state['food'] += 2 + i
    msg = f"{LOOT[i]} · 星粮 +{2 + i + int(before == len(cards))} · 成长 +{15 + i * 5}"
    return reward(p, 15 + i * 5, msg), [[key, '探索']]


def apply(state, cmd, arg, ms, now):
    """Run one validated command. Returns (message, diary events) or raises Refused."""
    key = str(state['id'])
    p = state['pets'].get(key)
    if cmd == 'switch':
        if str(arg) not in state['pets']:
            raise Refused('还没有孵化' + NAMES[arg])
        state['id'] = arg
        return '已切换到' + NAMES[arg], []
    if cmd == 'trip' and arg < 0:
        if not p or not p.get('end'):
            raise Refused('没有进行中的旅行')
        if ms < p['end']:
            raise Refused('还在路上 · 剩余 %d 秒' % math.ceil((p['end'] - ms) / 1000))
        return claim(state, key, p, ms, now)
    if cmd in ('wish', 'scene', 'trip', 'game'):
        ready(p)
        day = daily(state, now)
        if cmd == 'wish':
            if day.get('paid'):
                raise Refused('今日心愿奖励已经领过啦')
            if len(day['list']) < 3:
                raise Refused('今日心愿还差 %d 项' % (3 - len(day['list'])))
            day['paid'] = True
            state['food'] += 5
            return '今日心愿全部达成，收到了 5 颗星粮！', []
        if cmd == 'scene':
            if arg < 0:
                if day.get('scene') is None:
                    day['scene'] = random.randrange(3)
                    day['extra'] = random.random() < 0.5
                return '今日奇遇 · ' + scene(day)[0], []
            if day.get('scene') is None:
                raise Refused('先揭晓今日奇遇吧')
            if day.get('choice') is not None:
                raise Refused('今天已经做过选择啦')
            day['choice'] = arg
            if arg:
                state['food'] += 3
            else:
                p['b'] = min(100, p['b'] + 4)
            path(p, arg, 1)
            return scene(day)[arg + 1] + ' ✦ ' + ('获得 3 颗星粮' if arg else '亲密提升了！'), [[key, '奇遇']]
        if cmd == 'trip':
            if p['e'] < 20 or p['h'] < 10:
                raise Refused('先喂食或休息，需要 20 能量和 10 饱食。')
            p['e'] -= 20
            p['h'] -= 10
            p['dest'] = arg
            p['end'] = ms + DUR[arg] * 1000
            return '我出发啦！可以切换到其他伙伴。', []
        played = day.get('games', 0)
        if type(played) is not int or played >= GAMES_PER_DAY:
            raise Refused('今天的游戏奖励已经领满啦，明天再来吧')
        day['games'] = played + 1
        path(p, 2, 2)
        task(state, now, 1)
        feel(p, 'bright', ms)
        if arg == 0:
            wins = state.get('pairWins')
            state['pairWins'] = min((wins if type(wins) is int and wins > 0 else 0) + 1, 999999)
            state['food'] += 2
            return reward(p, 8, '翻牌完成！星粮 +2，成长 +8'), [[key, '游戏']]
        x, f = min(20, arg * 2), math.ceil(arg / 3)
        state['food'] += f
        return reward(p, x, f'挑战结束！星粮 +{f}，成长 +{x}'), [[key, '游戏']]
    if not p:
        raise Refused('还没有孵化星灵')
    if p.get('end'):
        raise Refused(NAMES[state['id']] + '正在旅行，回来后再互动吧')
    if cmd == 'sleep':
        action = '唤醒' if p.get('sleep') else '睡觉'
        p.pop('trace', None)
        p['sleep'] = not p.get('sleep')
        return ('晚安，休息时会恢复能量。' if p['sleep'] else '睡醒啦，一起来玩！'), [[key, action]]
    if p.get('sleep'):
        raise Refused('先唤醒我吧。')
    if cmd == 'feed':
        if not state['food']:
            raise Refused('星粮用完了，去捕捉流星吧。')
        if p['h'] >= 99:
            raise Refused('我已经吃饱啦。')
        path(p, 0, 1)
        task(state, now, 0)
        state['food'] -= 1
        p['h'] = min(100, p['h'] + 25)
        feel(p, 'proud', ms)
        return reward(p, 6, '好吃！成长 +6'), [[key, '喂食']]
    if cmd == 'pet':
        clock = time.monotonic()
        if clock - petted.get(key, -PET_GAP) < PET_GAP:
            raise Refused('再等一小会儿，摸摸就能增加成长啦。')
        petted[key] = clock
        path(p, 0, 1)
        task(state, now, 0)
        feel(p, 'warm', ms)
        return reward(p, 2, '喜欢你摸摸我的头！成长 +2'), [[key, '摸摸']]
    raise ValueError(cmd)

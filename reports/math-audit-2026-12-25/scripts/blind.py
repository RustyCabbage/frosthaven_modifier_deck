"""Exact Frosthaven attack-modifier odds from the reading in rules.md. Usage: python blind.py [--check]"""
import json, os, sys, random, time
from fractions import Fraction as F
from collections import Counter, defaultdict
HERE = os.path.dirname(os.path.abspath(__file__))

def damage(attack, pierce, tgt, rollers, card):
    """rollers: (sum of rolling faces, rolling pierce, rolling miss?, rolling x2 count); card: final card."""
    rsum, rp, rmiss, rx2 = rollers
    if card['face'] == 'miss' or rmiss: return 0
    v = attack + (1 if tgt['poison'] else 0) + rsum
    mult = 2 ** rx2
    if card['face'] == 'x2': mult *= 2
    else: v += card['face']
    v = max(0, v) * mult                        # FAQ: x2 may be applied last (rollers are never negative here)
    p = pierce + rp + card['pierce']
    v = max(0, v - max(0, tgt['shield'] - p))
    if tgt['ward'] != tgt['brittle']:           # both: cancel
        v = v // 2 if tgt['ward'] else v * 2
    return v

def value(a, card):                             # attack value after the card; no rollers, shield, ward
    return {'x2': 2 * a, 'miss': 0}.get(card['face'], None) if isinstance(card['face'], str) else a + card['face']

def worse(a, first, second):
    """Disadvantage: strictly-or-equally worse on BOTH number and effects, else ambiguous -> first drawn."""
    def le(x, y): return value(a, x) <= value(a, y) and not (x['eff'] - y['eff'])
    if le(first, second): return first
    if le(second, first): return second
    return first

def prep(case):
    cards = []
    for c in case['deck']:
        eff = Counter(json.dumps(e, sort_keys=True) for e in c['effects'])
        cards.append(dict(face=c['face'], rolling=c['rolling'], eff=eff,
                          pierce=sum(e.get('pierce', 0) for e in c['effects'])))
    return cards, tuple(c['count'] for c in case['deck'])

def add(r, c):
    f = c['face']
    return (r[0] + (f if isinstance(f, int) else 0), r[1] + c['pierce'], r[2] or f == 'miss', r[3] + (f == 'x2'))

def one_target(cards, start, s, tgt):
    """{(damage, remaining deck): prob}"""
    out = defaultdict(F); a = s['attack'] + (1 if tgt['poison'] else 0)
    layer = {(start, (0, 0, False, 0)): F(1)}
    while layer:
        nxt = defaultdict(F)
        for (deck, r), p in layer.items():
            n = sum(deck); assert n >= 2, 'deck would run out'
            for i, k in enumerate(deck):
                if not k: continue
                d = deck[:i] + (k - 1,) + deck[i+1:]; q = p * F(k, n); c = cards[i]
                if c['rolling']: nxt[d, add(r, c)] += q; continue
                if s['mode'] == 'none':
                    out[damage(s['attack'], s['pierce'], tgt, r, c), d] += q; continue
                for j, m in enumerate(d):       # one more card, rolling icon ignored
                    if not m: continue
                    c2 = cards[j]; d2 = d[:j] + (m - 1,) + d[j+1:]
                    if s['mode'] == 'adv':
                        x = max(damage(s['attack'], s['pierce'], tgt, r, z) for z in (c, c2))
                    else:
                        x = damage(s['attack'], s['pierce'], tgt, (0, 0, False, 0), worse(a, c, c2))
                    out[x, d2] += q * F(m, n - 1)
        layer = nxt
    return out

def solve(case):
    cards, start = prep(case); s = case['setup']
    states = {(0, start): F(1)}
    for t in s['targets']:
        new = defaultdict(F); cache = {}; last = t is s['targets'][-1]
        for (tot, deck), p in states.items():
            if deck not in cache:
                z = defaultdict(F)
                for (x, d), q in one_target(cards, deck, s, t).items(): z[x, None if last else d] += q
                cache[deck] = z
            for (x, d), q in cache[deck].items(): new[tot + x, d] += p * q
        states = new
    dist = [F(0)] * (max(k[0] for k in states) + 1)
    for (x, _), p in states.items(): dist[x] += p
    assert sum(dist) == 1
    return dist

def simulate(case, n, rng):
    """Separate check: shuffle physical cards and play them."""
    cards, cnt = prep(case); s = case['setup']; deck = [i for i, k in enumerate(cnt) for _ in range(k)]
    res = Counter()
    for _ in range(n):
        rng.shuffle(deck); it = iter(deck); tot = 0
        for t in s['targets']:
            roll = []; c = cards[next(it)]
            while c['rolling']: roll.append(c); c = cards[next(it)]
            r = (0, 0, False, 0)
            if s['mode'] != 'dis':
                for z in roll: r = add(r, z)
            D = lambda z: damage(s['attack'], s['pierce'], t, r, z)
            if s['mode'] == 'none': tot += D(c)
            else:
                c2 = cards[next(it)]
                tot += max(D(c), D(c2)) if s['mode'] == 'adv' else D(worse(s['attack'] + t['poison'], c, c2))
        res[tot] += 1
    return res

def check(cases, answers):
    def card(n, f, e=(), roll=False): return dict(count=n, face=f, rolling=roll, bless_or_curse=False, effects=list(e))
    base = [card(6,0), card(5,1), card(5,-1), card(1,2), card(1,-2), card(1,'x2'), card(1,'miss')]
    def run(deck, atk, mode, pierce=0, **t):
        T = dict(shield=0, hp=None, poison=False, ward=False, brittle=False); T.update(t)
        return solve(dict(deck=deck, setup=dict(attack=atk, pierce=pierce, mode=mode, targets=[T])))
    mean = lambda d: sum(i * p for i, p in enumerate(d))
    f = lambda a, b=1: F(a, b); E = [{'other': 'e1'}]; G = [{'other': 'e2'}]; P3 = [{'pierce': 3}]
    d = run(base, 3, 'none')
    assert d == [f(1,20), f(1,20), f(5,20), f(6,20), f(5,20), f(1,20), f(1,20)] and mean(d) == 3
    d = run(base, 3, 'adv'); assert d[0] == 0 and d[6] == f(1,10) and d[1] == 1 * f(1,190)   # only {-2,miss}
    d = run(base, 3, 'dis'); assert d[0] == f(1,10) and len(d) == 6 and d[5] == f(1,190)       # only {+2,x2}
    one = lambda deck, *a, **k: run(deck, *a, **k)
    assert one([card(2,0)], 5, 'none', shield=2, ward=True)[1] == 1          # 5-2=3, half down=1
    assert one([card(2,0)], 5, 'none', shield=2, brittle=True)[6] == 1
    assert one([card(2,0)], 5, 'none', shield=2, brittle=True, ward=True)[3] == 1
    assert one([card(2,0)], 5, 'none', shield=9, poison=True, pierce=1)[0] == 1
    # rolling +1 then x2, attack 3 -> 8 ; x2 first -> 6
    assert one([card(1,1,roll=True), card(2,'x2')], 3, 'none') == [0]*6 + [f(2,3), 0, f(1,3)]
    # dis, attack 3, {+0 e1, +2}: ambiguous, first drawn -> 3 or 5 evenly
    assert one([card(1,0,E), card(1,2)], 3, 'dis') == [0,0,0,f(1,2),0,f(1,2)]
    assert one([card(1,1,E), card(1,2,G)], 3, 'dis') == [0,0,0,0,f(1,2),f(1,2)]
    assert one([card(1,1,E), card(1,0,E)], 3, 'dis')[3] == 1                 # same effect: +0 worse
    assert one([card(1,1,E), card(1,0)], 3, 'dis')[3] == 1
    # dis, {rolling +1, 0, 0}: roller first (1/3) or third (1/3): 3; roller second: 0 vs +1 -> 3
    assert one([card(1,1,roll=True), card(2,0)], 3, 'dis')[3] == 1
    # adv same deck: roller first -> 4, second -> picks +1 -> 4, third -> 3
    assert one([card(1,1,roll=True), card(2,0)], 3, 'adv') == [0,0,0,f(1,3),f(2,3)]
    assert one([card(1,0,P3,True), card(2,0)], 3, 'dis', shield=2) == [0,1]  # lost, or plain 0 is worse
    print('hand cases ok')
    rng = random.Random(7); n = 40000; worst = (0, None)
    for c, a in zip(cases, answers):
        sim = simulate(c, n, rng)
        assert all(a['dist'][k] > 0 for k in sim)
        for i, p in enumerate(a['dist']):
            if p * n > 20:
                z = abs(sim[i] - n * p) / (n * p * (1 - p) + 1e-9) ** .5
                worst = max(worst, (z, c['id']))
    print('largest simulation z-score', worst)

if __name__ == '__main__':
    t = time.time(); cases = json.load(open(os.path.join(HERE, 'cases.json'), encoding='utf8'))
    ans = [dict(id=c['id'], dist=[float(p) for p in solve(c)]) for c in cases]
    assert all(abs(sum(a['dist']) - 1) < 1e-12 for a in ans)
    json.dump(ans, open(os.path.join(HERE, 'blind_answers.json'), 'w'))
    print(len(ans), 'cases in %.1fs' % (time.time() - t))
    if '--check' in sys.argv: check(cases, ans)

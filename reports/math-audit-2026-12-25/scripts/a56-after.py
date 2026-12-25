import json,sys,collections,glob,functools
SRC=sys.argv[1];D=json.load(open('decks.json',encoding='utf8'))
V={'minus2':-2,'minus1':-1,'plus0':0,'plus1':1,'plus2':2,'plus3':3,'plus4':4,'double':'x2'}
A={};mism=0
for c in D['out']:
    dk=json.load(open(f"{SRC}/data/fh/character/deck/{c['id']}.json",encoding='utf8'));L=[]
    def walk(l,lv,lost):
        for x in l or []:
            if x.get('type')=='attack' and not lost and x.get('valueType','fixed')=='fixed' and str(x.get('value','')).isdigit() and int(x['value'])>0:L.append((lv,max(2,int(x['value']))))
            if x.get('type')=='summon':
                v=x.get('valueObject');v=v if isinstance(v,list) else [v]
                for y in v:
                    if y and str(y.get('attack','')).isdigit() and int(y['attack'])>0:L.append((lv,int(y['attack'])))
            walk(x.get('subActions'),lv,lost)
    for a in dk['abilities']:
        lv=1 if a['level']=='X' else int(a['level'])
        walk(a.get('actions'),lv,a.get('lost') or a.get('loss'));walk(a.get('bottomActions'),lv,a.get('bottomLost') or a.get('bottomLoss'))
    A[c['id']]=L; mism+=collections.Counter(L)!=collections.Counter(map(tuple,c['attacks']))
print('A1 printed attacks: classes that differ',mism)
# --- one normal attack on a full deck: list of (prob, sum v, nx2, miss, pierce, splash)
def draws(cards):
    out=collections.Counter();cards=list(cards.items())
    def rec(left,p,v,m,ms,pi,sp):
        N=sum(left)
        if N==0: out[(v,m,ms,pi,sp)]+=p;return
        for i,((val,roll,pr,spl),_) in enumerate(cards):
            if not left[i]:continue
            q=p*left[i]/N;nv,nm,nms=v,m,ms
            if val=='x2':nm+=1
            elif val=='miss':nms=1
            else:nv+=val
            if roll:
                l=list(left);l[i]-=1;rec(l,q,nv,nm,nms,pi+pr,sp+spl)
            else: out[(nv,nm,nms,pi+pr,sp+spl)]+=q
    rec([n for _,n in cards],1.0,0,0,0,0,0);return out
BASE=collections.Counter({(0,False,0,0):6,(1,False,0,0):5,(-1,False,0,0):5,(2,False,0,0):1,(-2,False,0,0):1,('x2',False,0,0):1,('miss',False,0,0):1})
def conv(cd):
    a=cd['attackModifier'];ef=a.get('effects',[])
    return (V[a['type']],bool(a.get('rolling')),sum(int(e['value']) for e in ef if e['type']=='pierce'),sum(1 for e in ef if e.get('value')=='%data.custom.fh.drill.2%'))
def deck(src,t):
    c=collections.Counter(BASE)
    for p,k in zip(src['perks'],t):
        k=(1 if k>=p['count'] else 0) if p.get('combined') else k
        for i,cd in enumerate(p.get('cards',[])): c[conv(cd)]+=(-1 if p['type']=='remove' or (p['type']=='replace' and i==0) else 1)*k*cd['count']
    return c if min(c.values())>=0 else None
def dmg(d,atk,sh):
    v,m,ms,pi,sp=d
    return (0 if ms else max(0,(atk+v)*2**m-max(0,sh-pi)))+sp
# --- A5 hit points
def monsters(shieldmode):
    L=[[] for _ in range(8)];drop=0
    for f in glob.glob(SRC+'/data/fh/monster/*.json'):
        m=json.load(open(f,encoding='utf8'))
        if m.get('boss'):continue
        b=m.get('baseStat') or {}
        for s in m.get('stats') or []:
            h=str(s.get('health',b.get('health')))
            if not h.isdigit():drop+=1;continue
            sh=[int(x['value']) for x in (s.get('actions')or[])+(b.get('actions')or[]) if x.get('type')=='shield' and str(x.get('value')).isdigit()]
            sv=0 if not sh else sh[0] if shieldmode=='first' else sum(sh)
            L[s['level']].append((int(h),min(3,sv),.4 if (s.get('type') or b.get('type'))=='elite' else .6,sv))
    return L,drop
bd=draws(BASE)
def left(L,lev):
    lim=max(1,min(9,2*lev));pool=[v for c in A.values() for l,v in c if l<=lim];hit=collections.Counter()
    for v in pool:
        for d,p in bd.items():hit[dmg(d,v,0)]+=p/len(pool)
    res=[collections.Counter() for _ in range(4)]
    @functools.lru_cache(None)
    def visits(h0): # expected number of attacks taken at each hp, from h0
        out=collections.Counter();cur={h0:1.0}
        for h in range(h0,0,-1):
            a=cur.get(h,0)/(1-hit[0]);out[h]+=a
            for d,p in hit.items():
                if d and h-d>0:cur[h-d]=cur.get(h-d,0)+a*p
        return out
    for h,s,w,_ in L[lev]:
        for k,n in visits(h).items():res[s][k]+=w*n
    T=sum(sum(r.values()) for r in res);return [{k:v/T for k,v in r.items()} for r in res]
Ms,drop=monsters('first');mx=0;n=0;LE=[]
for lev in range(8):
    r=left(Ms,lev);LE.append(r)
    for s in range(4):
        page=D['left'][lev][s];n+=1
        for h in range(0,max(len(page),max(r[s],default=0)+1)):mx=max(mx,abs((page[h] if h<len(page) else 0)-r[s].get(h,0)))
kept=sum(map(len,Ms));print(f'A5 largest share difference {mx:.6f}; monster rows kept {kept}, left out {drop} ({100*drop/(kept+drop):.1f}%); shield over 3: {sum(x[3]>3 for l in Ms for x in l)} rows, max {max(x[3] for l in Ms for x in l)}')
# --- A6
worst=[0,0,0];cnt=0
for q in json.load(open('a6.json')):
    src=json.load(open(f"{SRC}/data/fh/character/{q['id']}.json",encoding='utf8'));L=q['L'];lf=D['left'][-(-L//2)];tot=sum(map(sum,lf));bon=1 if L==5 else 0
    vals=[v+bon for l,v in A[q['id']] if l<=L]
    def ev(t):
        c=deck(src,t)
        if c is None:return None
        dr=draws(c);avg=us=bad=0
        for v in set(vals):
            wv=vals.count(v)/len(vals)
            for s in range(4):
                ws=sum(lf[s])/tot
                if not ws: continue
                for d,p in dr.items():
                    x=dmg(d,v,s);avg+=wv*ws*p*x;us+=wv*p*sum(w*min(x,h) for h,w in enumerate(lf[s]))/tot
                    mod=None if d[2] else (v+d[0])*2**d[1]-v
                    bad+=wv*ws*p*(1 if mod is None else min(1,max(0,-mod/3)))
        return avg,us,bad
    b=ev(q['t0'])
    if b is None:continue
    for i in range(3):worst[i]=max(worst[i],abs(b[i]-q['base'][i]))
    for i,bx,g,u,bd_ in q['g']:
        t=list(q['t0']);t[i]+=bx;e=ev(t)
        if e is None:continue
        cnt+=1
        for k,x in enumerate((e[0]-b[0]-g,e[1]-b[1]-u,b[2]-e[2]-bd_)):worst[k]=max(worst[k],abs(x))
print('A6 perk gains compared',cnt,'largest difference average/useful/bad draws',['%.1e'%w for w in worst])

import json,collections,sys
sys.path.insert(0,'.')
SRC=sys.argv[1];D=json.load(open('decks.json',encoding='utf8'));V={'minus2':-2,'minus1':-1,'plus0':0,'plus1':1,'plus2':2,'plus3':3,'plus4':4,'double':'x2'}
base=[(6,'plus0'),(5,'plus1'),(5,'minus1'),(1,'plus2'),(1,'minus2'),(1,'double'),(1,'null')]
def sig(m): # full signature from raw source, effects kept as raw json
    return (V.get(m['type'],m['type']),bool(m.get('rolling')),json.dumps(m.get('effects',[]),sort_keys=True))
tot=bad=blocked=atk=0;labels=collections.defaultdict(set)
for c in D['out']:
    src=json.load(open(f"{SRC}/data/fh/character/{c['id']}.json",encoding='utf8'))
    assert [p['count'] for p in src['perks']]==c['perks']
    # printed attacks, own walk
    dk=json.load(open(f"{SRC}/data/fh/character/deck/{c['id']}.json",encoding='utf8'));A=[]
    def walk(l,lv):
        for x in l or []:
            if x.get('type')=='attack' and x.get('valueType','fixed')=='fixed' and str(x.get('value','')).isdigit() and int(x['value'])>0:A.append([lv,int(x['value'])])
            if x.get('type')=='summon':
                v=x.get('valueObject');v=v if isinstance(v,list) else [v]
                for y in v:
                    if y and str(y.get('attack','')).isdigit() and int(y['attack'])>0:A.append([lv,int(y['attack'])])
            walk(x.get('subActions'),lv)
    for a in dk['abilities']:
        lv=1 if a['level']=='X' else int(a['level'])
        if not a.get('lost'):walk(a.get('actions'),lv)
        if not a.get('bottomLost'):walk(a.get('bottomActions'),lv)
    if sorted(A)!=sorted(c['attacks']):atk+=1
    for d in c['decks']:
        if d['problems']:blocked+=1;continue
        cnt=collections.Counter()
        for n,t in base: cnt[(V.get(t,'miss'),False,'[]')]+=n
        for p,t in zip(src['perks'],d['t']):
            k=(1 if t>=p['count'] else 0) if p.get('combined') else t
            for i,cd in enumerate(p.get('cards',[])):
                rem=p['type']=='remove' or (p['type']=='replace' and i==0)
                cnt[sig(cd['attackModifier'])]+=(-1 if rem else 1)*k*cd['count']
        assert min(cnt.values())>=0
        mine=sorted((n,str(s[0]),s[1],len(json.loads(s[2]))) for s,n in cnt.items() if n)
        eng=collections.Counter()
        got=sorted((n,str(v),r,len(f)) for n,v,r,f in d['cards'])
        tot+=1
        if mine!=got:bad+=1; print(c['id'] if bad<4 else '',mine,got) if bad<3 else None
print('decks compared',tot,'different',bad,'with a blocked box (checked by tests only)',blocked,'| classes whose printed attacks differ',atk)

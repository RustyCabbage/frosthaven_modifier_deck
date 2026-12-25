import sys,json,collections
A=collections.defaultdict(lambda:[0,0,0.])
for f in sys.argv[1:]:
    for l in open(f):
        if not l.startswith('R\t'):continue
        _,k,j=l.strip().split('\t')
        for r,(n,h,s) in json.loads(j).items():
            for kk in (k,k.split(',')[0]+',*,'+k.split(',',2)[2]):
                a=A[kk,r];a[0]+=n;a[1]+=h;a[2]+=s
ks=[]
for k,_ in A:
    if k not in ks:ks.append(k)
for k in sorted(ks):print(f"{k:22}",' | '.join(f"{r} {100*A[k,r][2]/A[k,r][0]:.2f}" for r in ['now','no bonus','1/2','1','average','enemy level left at usual']),'n',A[k,'now'][0])

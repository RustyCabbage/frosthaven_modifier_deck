# how much is lost by keeping the perk that is best in the plain fights, when the setting changes
import sys,json,collections
B={}
for l in open(sys.argv[1]):
    if l.startswith('P\t'):
        _,k,c,j=l.strip().split('\t');g,L,rest=k.split(',',2);B[g,L,rest,c]={i:r for i,r,_ in json.loads(j)}
N={'1,1,1,0,3':'teammate','1,0,0.75,0,3':'movement','1,0,1,2,3':'very hard','1,1,0.75,2,3':'all three'}
A=collections.defaultdict(lambda:[0,0,0.])
for (g,L,rest,c),v in B.items():
    if rest not in N or (g,L,'1,0,1,0,3',c) not in B: continue
    b=B[g,L,'1,0,1,0,3',c]; i=max(b,key=b.get)
    for kk in((g,L),('all','')):
        a=A[(N[rest],)+kk]; a[0]+=1; a[1]+=v[i]<1-1e-4; a[2]+=1-v[i]
for k,(n,ch,s) in sorted(A.items()):print(*k,f'best perk changes {ch} of {n}; keeping the old one gives up {100*s/n:.2f}% on average')

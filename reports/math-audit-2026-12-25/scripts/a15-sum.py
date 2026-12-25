import glob,collections
T=collections.OrderedDict()
for f in sorted(glob.glob('h2_*.txt')):
    for l in open(f):
        if l.startswith('R\t'):
            _,b,L,n,s,c,t,x=l.split('\t')
            for k in ((b,n,'all'),(b,n,'L'+L)):
                o=T.setdefault(k,collections.OrderedDict()).setdefault(s,[0,0,0]);o[0]+=int(c);o[1]+=int(t);o[2]+=float(x)
for k,v in sorted(T.items()):
    if k[2]=='all' or 'share' in k[1]: print('+%s %s %s n=%d'%(*k,list(v.values())[0][0]),' | '.join('%s %.0f%%/%.1f'%(s,100*o[1]/o[0],100*o[2]/o[0]) for s,o in v.items()))

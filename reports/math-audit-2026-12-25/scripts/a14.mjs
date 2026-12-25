import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
const html=fs.readFileSync(process.argv[2],'utf8'),grab=id=>new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(html)[1];
const box={Math,Map,Set,console};box.self=box;vm.runInNewContext(grab('engine'),box);const E=box.FHEngine,D=JSON.parse(grab('fh-data'));
const all=D.open.concat(D.locked.map(b=>JSON.parse(Buffer.from(b.blob,'base64').toString('utf8'))));const bonus=+process.argv[4],R=E.rng(99+bonus),ri=n=>Math.floor(R()*n);
const M=process.argv[3]+'/data/fh/monster/',atk=Array.from({length:8},()=>[0,0]),mon=Array.from({length:8},()=>[]);
for(const n of fs.readdirSync(M)){if(!n.endsWith('.json'))continue;const m=JSON.parse(fs.readFileSync(M+n));if(m.boss)continue;for(const s of m.stats||[]){const el=(s.type||m.baseStat?.type)==='elite',w=el?.4:.6,a=+(s.attack??m.baseStat?.attack),h=+(s.health??m.baseStat?.health);const sh=(s.actions||[]).concat(m.baseStat?.actions||[]).find(x=>x.type==='shield');if(a>=0){atk[s.level][0]+=w*a;atk[s.level][1]+=w}if(h>0)mon[s.level].push([h,Math.min(3,sh?+sh.value||0:0),w])}}
const A=atk.map(x=>x[0]/x[1]);
const oldBad=m=>1-E.modAtLeast(m,-1);
const cache=new Map(),dist=(deck,a,s)=>{const k=deck.k+'|'+a+'|'+s;let r=cache.get(k);if(!r){r=E.evaluate(deck,{attack:a,pierce:0,attacks:1,order:'addFirst',advRule:'damage',ctx:{},extras:[],targets:[{shield:s,hp:null,s:{}}]},{}).total;cache.set(k,r)}return r};
const baseDeck=E.buildDeck([],[],{});baseDeck.k='base';
const poolAt=L=>all.flatMap(c=>c.attacks.filter(a=>a[0]<=L).map(a=>a[1]));
const mix=(deck,vals)=>[0,1,2,3].map(s=>{const o=[];for(const v of new Set(vals)){const w=vals.filter(x=>x===v).length/vals.length;dist(deck,v,s).dist.forEach((p,d)=>o[d]=(o[d]||0)+w*p)}return o});
/* expected enemy turns before death: K attacks between enemy turns, the first is yours, the others a team mate's with the base deck; averaged over who starts */
function turns(mine,team,lev,K){let tot=0,W=0;const memo=[0,1,2,3].map(()=>null);
 for(let s=0;s<4;s++){const top=Math.max(0,...mon[lev].filter(m=>m[1]===s).map(m=>m[0]));const f=Array.from({length:top+1},()=>new Float64Array(K));
  for(let h=1;h<=top;h++){/* f[h][k]: turns still to come when attack k is next; enemy acts after attack K-1 */
   const z=[],c=[];for(let k=0;k<K;k++){const d=k===0?mine[s]:team[s];let e=0,alive=0;z[k]=d[0]||0;alive=z[k];d.forEach((p,x)=>{if(x&&x<h){e+=p*f[h-x][(k+1)%K];alive+=p}});c[k]=e+(k===K-1?alive:0)}
   /* f_k = c_k + z_k f_{k+1} (cyclic) */let a=0,b=1;for(let k=0;k<K;k++){a+=b*c[k];b*=z[k]}f[h][0]=a/(1-b);for(let k=K-1;k>0;k--)f[h][k]=c[k]+z[k]*f[h][(k+1)%K]}
  memo[s]=f}
 for(const [h,s,w] of mon[lev]){let v=0;for(let k=0;k<K;k++)v+=memo[s][h][k]/K;tot+=w*v;W+=w}return tot/W}

/* two enemies, two attacks a turn: values drawn at random from the printed list, best order and targets, second choice made after seeing the first */
function plan(d,vals,lev,freq){const U=[...new Set(vals)],pr=U.map(v=>vals.filter(x=>x===v).length/vals.length);const res=[];const HANDS=[];{const f=[1,1,2,6,24],rec=(i,left,c,p)=>{if(i===U.length-1){c=[...c,left];p*=pr[i]**left/f[left];const have=c.flatMap((n,k)=>n?[k]:[]),ps=[];for(const x of have)for(const y of have)if(x<y||(x===y&&c[x]>1))ps.push([x,y]);HANDS.push([24*p,ps]);return}for(let k=0;k<=left;k++)rec(i+1,left-k,[...c,k],p*pr[i]**k/f[k])};rec(0,4,[],1)}
 let LOW=0,ALLA=0;
 for(let s1=0;s1<3;s1++)for(let s2=s1;s2<3;s2++){const m1=mon[lev].filter(m=>m[1]===s1),m2=mon[lev].filter(m=>m[1]===s2),H1=Math.max(...m1.map(m=>m[0])),H2=Math.max(...m2.map(m=>m[0]));
  const D1=U.map(v=>[...dist(d,v,s1).dist].map(x=>x||0)),D2=U.map(v=>[...dist(d,v,s2).dist].map(x=>x||0)),W=H2+1,V=new Float64Array((H1+1)*W),F=U.map(()=>new Float64Array((H1+1)*W));
  for(let a=0;a<=H1;a++)for(let b=0;b<=H2;b++){const c=a*W+b;if(!c){continue}
   const al=(a>0)+(b>0);let self=al*2;/* start guess */
   for(let it=0;it<400;it++){V[c]=self;let best=[];
    for(let u=0;u<U.length;u++){let x=1e9,y=1e9;if(a){x=0;const q=D1[u];for(let k=0;k<q.length;k++)if(q[k]){const n=a-k>0?a-k:0;x+=q[k]*(V[n*W+b]+(n>0)+(b>0))}}if(b){y=0;const q=D2[u];for(let k=0;k<q.length;k++)if(q[k]){const n=b-k>0?b-k:0;y+=q[k]*(V[a*W+n]+(a>0)+(n>0))}}F[u][c]=Math.min(x,y)}
    let t=0;const G=[];for(let u=0;u<U.length;u++)G[u]=U.map((_,w)=>{let x=1e9,y=1e9;if(a){x=0;const q=D1[u];for(let k=0;k<q.length;k++)if(q[k])x+=q[k]*F[w][(a-k>0?a-k:0)*W+b]}if(b){y=0;const q=D2[u];for(let k=0;k<q.length;k++)if(q[k])y+=q[k]*F[w][a*W+(b-k>0?b-k:0)]}return Math.min(x,y)});
    for(const [p,prs] of HANDS){let m=1e9;for(const [u,w] of prs){const g=Math.min(G[u][w],G[w][u]);if(g<m)m=g}t+=p*m}
    if(Math.abs(t-self)<1e-7){self=t;break}self=t}
   V[c]=self}
  if(freq){const O=new Float64Array(V.length);let tw=0;for(const [h,,w] of m1)for(const [g,,x] of m2){O[h*W+g]+=(s1===s2?1:2)*w*x}
   const best=(a,b,w)=>{/* target for one attack w at state, value */let x=1e9,y=1e9;if(a){x=0;D1[w].forEach((q,k)=>{if(q){const n=Math.max(0,a-k);x+=q*(V[n*W+b]+(n>0)+(b>0))}})}if(b){y=0;D2[w].forEach((q,k)=>{if(q){const n=Math.max(0,b-k);y+=q*(V[a*W+n]+(a>0)+(n>0))}})}return x<=y?0:1};
   const g1=(a,b,u,w)=>{let x=1e9,y=1e9;if(a){x=0;D1[u].forEach((q,k)=>{if(q)x+=q*F[w][Math.max(0,a-k)*W+b]})}if(b){y=0;D2[u].forEach((q,k)=>{if(q)y+=q*F[w][a*W+Math.max(0,b-k)]})}return[Math.min(x,y),x<=y?0:1]};
   for(let a=H1;a>=0;a--)for(let b=H2;b>=0;b--){const c=a*W+b,o=O[c];if(!c||!o)continue;let self=0;const add=[],lo=[0,0];const rec=(A,B,v,t,p)=>{const n=U[v]-(t?s2:s1),h=t?B:A;lo[1]+=p;if(n<2&&n<h)lo[0]+=p};
     for(const [p,prs] of HANDS){let m=[1e9];for(const [u,w] of prs)for(const [i,j] of [[u,w],[w,u]]){const g=g1(a,b,i,j);if(g[0]<m[0]-1e-12)m=[g[0],i,j,g[1]]}const [,i,j,t]=m;rec(a,b,i,t,p);(t?D2:D1)[i].forEach((q,k)=>{if(!q)return;const A=t?a:Math.max(0,a-k),B=t?Math.max(0,b-k):b;if(!A&&!B)return;const z=best(A,B,j);rec(A,B,j,z,p*q);(z?D2:D1)[j].forEach((r,l)=>{if(!r)return;const X=z?A:Math.max(0,A-l),Y=z?Math.max(0,B-l):B;if(X===a&&Y===b)self+=p*q*r;else if(X||Y)add.push([X*W+Y,p*q*r])})})}
     const v=o/(1-self);LOW+=v*lo[0];ALLA+=v*lo[1];for(const [n,p] of add)O[n]+=v*p}}
  for(const [h,,w] of m1)for(const [g,,x] of m2)res.push([(s1===s2?1:2)*w*x,V[h*W+g]])}
 if(freq)res.low=LOW/ALLA;return res}
const rows=[];let spoil={};const uniq=l=>{const m=new Map();for(const [h,s,w] of l){const k=h+','+s;m.set(k,(m.get(k)||0)+w)}return[...m].map(([k,w])=>[...k.split(',').map(Number),w])};for(let i=0;i<8;i++)mon[i]=uniq(mon[i]);
for(const L of [1,3,5,7]){const l=Math.ceil(L/2),left=D.left[l],team=mix(baseDeck,poolAt(L));
 for(const c of all){const vals=c.attacks.filter(a=>a[0]<=L).map(a=>a[1]+bonus),cases=E.typical({values:vals,bonus:0,adv:0,dis:0,left});const T=left.flat().reduce((a,b)=>a+b,0);
  for(let st=0;st<2;st++){const t=c.perks.map(p=>st===0?0:(R()<.25*st+.1?ri(p.count+1):0)).map((x,i)=>c.perks[i].combined&&x<c.perks[i].count?0:x);
   const ev=(t)=>{const d=E.buildDeck(c.perks,t,{});d.k=JSON.stringify(d.cards.map(x=>[x.key,x.n]));let u=0,b=0,ob=0,g=0,k=0,pu=0,pk=0,pw=0;const nb=[];
     for(const q of cases){const r=dist(d,q.setup.attack,q.setup.targets[0].shield),sz=q.left.reduce((a,b)=>a+b,0),lim=q.setup.attack-q.setup.targets[0].shield;b+=q.w*E.badness(r.mods);ob+=q.w*oldBad(r.mods);g+=q.w*r.mean;
       const ps=q.left.reduce((a,x,h)=>a+(h&&h<=lim?x:0),0)/sz;pw+=q.w*ps;
       r.dist.forEach((p,x)=>q.left.forEach((w,h)=>{const m=p*w/sz*q.w,y=Math.min(x,h),kl=h&&x>=h?1:0;u+=m*y;k+=m*kl;if(h&&h<=lim){pu+=m*y;pk+=m*kl}}))}
     const flt=(keep)=>{let W=0,U=0,B=0;for(const q of cases){const at=q.setup.attack,sh=q.setup.targets[0].shield,r=dist(d,at,sh),sz=q.left.reduce((a,b)=>a+b,0);let ks=0,uu=0;q.left.forEach((w,h)=>{if(h&&keep(at-sh,h)){ks+=w;r.dist.forEach((p,x)=>uu+=p*w*Math.min(x,h))}});if(!ks)continue;const z=q.w/sz;W+=z*ks;U+=z*uu;B+=z*ks*E.badness(r.mods)}return[U/W,B/W]};const R1=flt((n)=>n>=2),R2=flt((n,h)=>n>=2||n>=h);const mine=mix(d,vals);const cur=(()=>{let L=0;for(const q of cases){const at=q.setup.attack,sh=q.setup.targets[0].shield,sz=q.left.reduce((a,b)=>a+b,0);q.left.forEach((w,h)=>{if(h&&!(at-sh>=2||at-sh>=h))L+=q.w*w/sz})}return L})();const mb=E.badness;let ub=0,bb=0;{for(const q of cases){const r=dist(d,q.setup.attack,q.setup.targets[0].shield),sz=q.left.reduce((a,b)=>a+b,0);bb+=q.w*mb(r.mods);r.dist.forEach((p,x)=>q.left.forEach((w,h)=>ub+=q.w*p*w/sz*Math.min(x,h)))}}const K=1-cur,h4=(a,r)=>(.5*a+.5*K*r)/(.5+.5*K);return{cur,u4:h4(ub,R2[0]),b4:h4(bb,R2[1]),u1:R1[0],b1:R1[1],u2:R2[0],b2:R2[1],u,b,ob,g,k,pu:pu/pw,pk:pk/pw,t1:turns(mine,team,l,1),t2:turns(mine,team,l,2),t3:0,v:plan(d,vals,l)}};const mid=vals.slice().sort((a,b)=>a-b)[vals.length>>1],wt=mon[l].map(m=>m[2]),W=wt.reduce((a,b)=>a+b,0);
   const x=ev(t),G=E.nextPerks(c.perks,t).filter(o=>o.deck).map(o=>{const y=ev(o.ticks),n=o.boxes,z={i:o.i};for(const f of ['u','u1','u2','u4','g','k','pu','pk'])z[f]=(y[f]-x[f])/n;for(const f of ['b','b1','b2','b4','ob','t1','t2'])z[f]=(x[f]-y[f])/n;const TW=x.v.reduce((a,q)=>a+q[0],0);z.rel=x.v.reduce((a,q,i)=>a+q[0]*(q[1]-y.v[i][1])/q[1],0)/TW/n;z.tot=x.v.reduce((a,q,i)=>a+q[0]*(q[1]-y.v[i][1]),0)/TW/n;return z});
   if(G.length>1)rows.push({L,l,c:c.id,st,G})}}
 cache.clear()}
const S={average:x=>x.g,now:x=>x.u+.25*x.b,'useful only':x=>x.u,'rule 1':x=>x.u1+.25*x.b1,'rule 3':x=>x.u2+.25*x.b2,'rule 4':x=>x.u4+.25*x.b4};
const judge=(name,real,sel)=>{const o=[];for(const [n,f] of Object.entries(S)){let c=0,top=0,lost=0,wl=0,ws=0,big=0;for(const r of rows){if(sel&&!sel(r))continue;const v=r.G.map(x=>real(x,r)),m=Math.max(...v);if(m<=1e-6)continue;const s=r.G.map(f),i=s.indexOf(Math.max(...s));c++;top+=v[i]>=m-1e-9;const q=(m-v[i])/m;lost+=q;big=Math.max(big,q)}o.push(`${n} ${(100*top/c).toFixed(0)}%/${(100*lost/c).toFixed(1)}`)}console.log(`+${bonus} ${name.padEnd(34)} ${o.join(' | ')}`)};
const kill=q=>(x,r)=>(1-q)*(x.u+A[r.l]*x.k)+q*(x.pu+A[r.l]*x.pk);
judge('A14 planned, share of turns',x=>x.rel);judge('A14 planned, total turns',x=>x.tot);judge('A14 share, level 1',x=>x.rel,r=>r.L===1);{const by={};for(const L of [1,3,5,7]){const l=Math.ceil(L/2);let f=0,c0=0,n=0;for(const c of all){const vals=c.attacks.filter(a=>a[0]<=L).map(a=>a[1]+bonus);f+=plan(baseDeck,vals,l,true).low;const T=D.left[l].flat().reduce((a,b)=>a+b,0);let x=0;for(const v of vals)D.left[l].forEach((q,s)=>q.forEach((w,h)=>{if(s<3&&h&&!(v-s>=2||v-s>=h))x+=w/vals.length}));c0+=x/D.left[l].slice(0,3).flat().reduce((a,b)=>a+b,0);n++}by['level '+L]=(100*f/n).toFixed(1)+'% played / '+(100*c0/n).toFixed(1)+'% assumed'}console.log('+'+bonus,'low damage attacks',JSON.stringify(by))};if(process.argv[5]){const r=rows.find(r=>r.c==='drifter'&&r.L===1&&!r.st);r.G.forEach(x=>console.log('drifter',x.i,'score',(x.u+x.b).toFixed(3),'avg',x.g.toFixed(3),'u',x.u.toFixed(3),'saves share',x.rel.toFixed(4)))}

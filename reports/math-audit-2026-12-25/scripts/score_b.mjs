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
function turnsVec(mine,team,lev,K){const keep=mon[lev];return keep.map(m=>{mon[lev]=[m];const v=turns(mine,team,lev,K);mon[lev]=keep;return v})}
const rows=[];let spoil={};const uniq=l=>{const m=new Map();for(const [h,s,w] of l){const k=h+','+s;m.set(k,(m.get(k)||0)+w)}return[...m].map(([k,w])=>[...k.split(',').map(Number),w])};for(let i=0;i<8;i++)mon[i]=uniq(mon[i]);
for(const L of [1,3,5,7,9]){const l=Math.ceil(L/2),left=D.left[l],team=mix(baseDeck,poolAt(L));
 for(const c of all){const vals=c.attacks.filter(a=>a[0]<=L).map(a=>a[1]+bonus),cases=E.typical({values:vals,bonus:0,adv:0,dis:0,left});const T=left.flat().reduce((a,b)=>a+b,0);
  for(let st=0;st<3;st++){const t=c.perks.map(p=>st===0?0:(R()<.25*st+.1?ri(p.count+1):0)).map((x,i)=>c.perks[i].combined&&x<c.perks[i].count?0:x);
   const ev=(t)=>{const d=E.buildDeck(c.perks,t,{});d.k=JSON.stringify(d.cards.map(x=>[x.key,x.n]));let u=0,b=0,ob=0,g=0,k=0,pu=0,pk=0,pw=0;const nb=[];
     for(const q of cases){const r=dist(d,q.setup.attack,q.setup.targets[0].shield),sz=q.left.reduce((a,b)=>a+b,0),lim=q.setup.attack-q.setup.targets[0].shield;b+=q.w*E.badness(r.mods);ob+=q.w*oldBad(r.mods);g+=q.w*r.mean;
       const ps=q.left.reduce((a,x,h)=>a+(h&&h<=lim?x:0),0)/sz;pw+=q.w*ps;
       r.dist.forEach((p,x)=>q.left.forEach((w,h)=>{const m=p*w/sz*q.w,y=Math.min(x,h),kl=h&&x>=h?1:0;u+=m*y;k+=m*kl;if(h&&h<=lim){pu+=m*y;pk+=m*kl}}))}
     const mine=mix(d,vals);return{u,b,ob,g,k,pu:pu/pw,pk:pk/pw,t1:turns(mine,team,l,1),t2:turns(mine,team,l,2),t3:0,v:turnsVec(mine,team,l,2)}};const mid=vals.slice().sort((a,b)=>a-b)[vals.length>>1],wt=mon[l].map(m=>m[2]),W=wt.reduce((a,b)=>a+b,0);
   const x=ev(t),G=E.nextPerks(c.perks,t).filter(o=>o.deck).map(o=>{const y=ev(o.ticks),n=o.boxes,z={i:o.i};for(const f of ['u','g','k','pu','pk'])z[f]=(y[f]-x[f])/n;for(const f of ['b','ob','t1','t2'])z[f]=(x[f]-y[f])/n;z.rel=x.v.reduce((a,q,i)=>a+wt[i]*(q-y.v[i])/q,0)/W/n;z.low=x.v.reduce((a,q,i)=>a+(mon[l][i][1]<mid?wt[i]*(q-y.v[i])/q:0),0)/W/n;z.s0=x.v.reduce((a,q,i)=>a+(mon[l][i][1]===0?wt[i]*(q-y.v[i]):0),0)/W/n;return z});
   if(G.length>1)rows.push({L,l,c:c.id,st,G})}}
 cache.clear()}
const S={average:x=>x.g,useful:x=>x.u,old:x=>x.u+.5*x.ob,score:x=>x.u+x.b,'cost 0.25':x=>x.u+.25*x.b,'cost 0.5':x=>x.u+.5*x.b,'cost 2':x=>x.u+2*x.b};
const judge=(name,real,sel)=>{const o=[];for(const [n,f] of Object.entries(S)){let c=0,top=0,lost=0,wl=0,ws=0,big=0;for(const r of rows){if(sel&&!sel(r))continue;const v=r.G.map(x=>real(x,r)),m=Math.max(...v);if(m<=1e-6)continue;const s=r.G.map(f),i=s.indexOf(Math.max(...s));c++;top+=v[i]>=m-1e-9;const q=(m-v[i])/m;lost+=q;big=Math.max(big,q)}o.push(`${n} ${(100*top/c).toFixed(0)}%/${(100*lost/c).toFixed(1)}`)}console.log(`+${bonus} ${name.padEnd(34)} ${o.join(' | ')}`)};
const kill=q=>(x,r)=>(1-q)*(x.u+A[r.l]*x.k)+q*(x.pu+A[r.l]*x.pk);
judge('A9b share of each enemy\'s turns',x=>x.rel);judge('A9b shields below middle attack',x=>x.low);judge('A9b enemies with no shield',x=>x.s0);
if(process.argv[5]){const r=rows.find(r=>r.c==='drifter'&&r.L===1&&!r.st);r.G.forEach(x=>console.log('drifter',x.i,(x.u+x.b).toFixed(3),x.g.toFixed(3),'rel',x.rel.toFixed(4),'low',x.low.toFixed(4),'s0',x.s0.toFixed(4)))}

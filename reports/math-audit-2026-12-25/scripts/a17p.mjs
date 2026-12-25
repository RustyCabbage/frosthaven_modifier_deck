// node a17.mjs page.html source game level boost team reach harder maxShield
import fs from 'node:fs';import vm from 'node:vm';
const [,,page,src,GM,Ls,Bs,Ts,Rs,Hs,Ms,Sh='0/1']=process.argv,[shI,shN]=Sh.split('/').map(Number),L=+Ls,boost=+Bs,team=+Ts,reach=+Rs,harder=+Hs,maxS=+Ms;
const html=fs.readFileSync(page,'utf8'),grab=id=>new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(html)[1];
const box={Math,Map,Set,console};box.self=box;vm.runInNewContext(grab('engine'),box);const E=box.FHEngine,D=JSON.parse(grab('fh-data')).games[GM];
const all=D.open.concat(D.locked.map(b=>JSON.parse(Buffer.from(b.blob,'base64').toString('utf8'))));
const usual=Math.ceil(L/2),lev=Math.min(7,usual+harder),mon=[];
{const m=new Map(),dir=src+'/data/'+GM+'/monster/';for(const n of fs.readdirSync(dir)){if(!n.endsWith('.json'))continue;const x=JSON.parse(fs.readFileSync(dir+n));if(x.boss)continue;for(const s of x.stats||[]){if(s.level!==lev)continue;const el=(s.type||x.baseStat?.type)==='elite',h=+(s.health??x.baseStat?.health),sh=(s.actions||[]).concat(x.baseStat?.actions||[]).find(a=>a.type==='shield');if(h>0){const k=h+','+Math.min(3,sh?+sh.value||0:0);m.set(k,(m.get(k)||0)+(el?D.elite:1-D.elite))}}}for(const [k,w] of m)mon.push([...k.split(',').map(Number),w])}
const cache=new Map(),dist=(deck,a,s)=>{const k=deck.k+'|'+a+'|'+s;let r=cache.get(k);if(!r){r=E.evaluate(deck,{attack:a,pierce:0,attacks:1,order:'addFirst',advRule:'damage',rules:D.rules,ctx:{},extras:[],targets:[{shield:s,hp:null,s:{}}]},{}).total;cache.set(k,r)}return r};
const baseDeck=E.buildDeck([],[],{});baseDeck.k='base';
const pool=all.flatMap(c=>c.attacks.filter(a=>a[0]<=L).map(a=>a[1]));
const list=d=>[...d].map((x,k)=>[k,x||0]).filter(x=>x[1]>0);
const mate=[0,1,2,3].map(s=>{const o=[];for(const v of new Set(pool)){const w=pool.filter(x=>x===v).length/pool.length;dist(baseDeck,v+(s?boost:0),s).dist.forEach((p,k)=>o[k]=(o[k]||0)+w*p)}return list(o)});
const handOf=v=>{const s=v.slice().sort((a,b)=>a-b);return Array.from({length:6},(_,i)=>s[Math.floor((i+.5)/6*s.length)])};
const split=l=>[l.filter(x=>x[0]===0).reduce((a,x)=>a+x[1],0),l.filter(x=>x[0]>0)];
function plan(d,vals){const H=handOf(vals),U=[...new Set(H)],full=U.map(v=>H.filter(x=>x===v).length),hands=[];const r=(i,c)=>{if(i===U.length){hands.push(c);return}for(let k=0;k<=full[i];k++)r(i+1,[...c,k])};r(0,[]);hands.sort((a,b)=>a.reduce((x,y)=>x+y,0)-b.reduce((x,y)=>x+y,0));
 const idx=new Map(hands.map((h,i)=>[h.join(),i])),nx=hands.map(h=>U.map((_,u)=>h[u]?idx.get(h.map((x,k)=>x-(k===u)).join()):-1)),NH=hands.length,FULL=NH-1,nu=U.length,res=[];
 for(let s1=0;s1<=maxS;s1++)for(let s2=s1;s2<=maxS;s2++){const m1=mon.filter(m=>m[1]===s1),m2=mon.filter(m=>m[1]===s2);if(!m1.length||!m2.length)continue;const H1=Math.max(...m1.map(m=>m[0])),H2=Math.max(...m2.map(m=>m[0])),W=H2+1,size=(H1+1)*W;
  const me=[s1,s2].map(s=>U.map(v=>split(list(dist(d,v+(s?boost:0),s).dist)))),tm=[s1,s2].map(s=>split(mate[s]));
  /* V: enemy turns to come when it is your turn; N: after your attack, before the teammate and the enemies */
  const V=Array.from({length:NH},()=>new Float64Array(size)),N=Array.from({length:NH},()=>new Float64Array(size));
  const K=new Float64Array(NH*nu*2),TC=new Float64Array(NH*2),v=new Float64Array(NH),n=new Float64Array(NH);
  for(let a=0;a<=H1;a++)for(let b=0;b<=H2;b++){const c=a*W+b;if(!c)continue;const al=(a>0)+(b>0),on=[a>0,b>0];
   for(let t=0;t<2;t++)if(on[t]){const hp=t?b:a;
    for(let h=0;h<NH;h++){if(team){let x=0;for(const [k,q] of tm[t][1]){const z=hp>k?hp-k:0,cc=t?a*W+z:z*W+b;if(cc)x+=q*((t?a>0:b>0)+(z>0)+V[h][cc])}TC[h*2+t]=x}
     for(let u=0;u<nu;u++){const m=nx[h][u];if(m<0)continue;let x=0;for(const [k,q] of me[t][u][1]){const z=hp>k?hp-k:0,cc=t?a*W+z:z*W+b;if(cc)x+=q*N[m][cc]}K[(h*nu+u)*2+t]=x}}}
   v.fill(al*4);
   const p1=on[0]&&on[1]?reach*(1-reach):0,p2=on[0]&&on[1]?reach*reach:reach,p0=1-p2-2*p1;
   for(let it=0;it<3000;it++){its++;let gap=0;
    const upN=h=>{if(!team){n[h]=al+v[h];return}let x=1e9;for(let t=0;t<2;t++)if(on[t])x=Math.min(x,TC[h*2+t]+tm[t][0]*(al+v[h]));n[h]=x};
    for(let h=0;h<NH;h++)upN(h);
    for(let h=0;h<NH;h++){let x;if(!h)x=n[FULL];else{let g0=1e9,g1=1e9;for(let u=0;u<nu;u++){const m=nx[h][u];if(m<0)continue;const i=(h*nu+u)*2;if(on[0])g0=Math.min(g0,K[i]+me[0][u][0]*n[m]);if(on[1])g1=Math.min(g1,K[i+1]+me[1][u][0]*n[m])}
      x=on[0]&&on[1]?p2*Math.min(g0,g1)+p1*(g0+g1)+p0*n[h]:p2*Math.min(g0,g1)+p0*n[h]}
     gap=Math.max(gap,Math.abs(x-v[h])/(1+x));v[h]=x;upN(h)}
    if(gap<1e-8)break}
   for(let h=0;h<NH;h++){V[h][c]=v[h];N[h][c]=n[h]}}
  for(const [h,,w] of m1)for(const [g,,x] of m2)res.push([(s1===s2?1:2)*w*x,V[FULL][h*W+g]])}
 return res}
const R=E.rng(99+boost),ri=n=>Math.floor(R()*n);
const S={average:x=>x.g,now:x=>x.u+.25*x.b,'no bonus':x=>x.u,'1/2':x=>x.u+.5*x.b,'1':x=>x.u+x.b,'enemy level left at usual':x=>x.uu+.25*x.ub},T={};for(const k in S)T[k]=[0,0,0];
let its=0,states=0;const t0=Date.now();
for(const [ci,c] of all.entries()){const vals=c.attacks.filter(a=>a[0]<=L).map(a=>a[1]),cs=l=>E.typical({rules:D.rules,values:vals,bonus:0,shieldBonus:boost,adv:0,dis:0,left:D.left[l]}),A=cs(lev),B=cs(usual);
 for(let st=0;st<2;st++){const t=c.perks.map(p=>st===0?0:(R()<.35?ri(p.count+1):0)).map((x,i)=>c.perks[i].combined&&x<c.perks[i].count?0:x);
  if(ci%shN!==shI)continue;const ev=t=>{const d=E.buildDeck(c.perks,t,{});d.k=JSON.stringify(d.cards.map(x=>[x.key,x.n]));const sc=q=>{let u=0,b=0,g=0;for(const z of q){const r=dist(d,z.setup.attack,z.setup.targets[0].shield),n=z.left.reduce((a,b)=>a+b,0);b+=z.w*E.badness(r.mods);g+=z.w*r.mean;r.dist.forEach((p,x)=>z.left.forEach((w,h)=>u+=z.w*p*w/n*Math.min(x,h)))}return[u,b,g]};const [u,b,g]=sc(A),[uu,ub]=lev===usual?[u,b]:sc(B);return{u,b,g,uu,ub,v:plan(d,vals)}};
  const x=ev(t),TW=x.v.reduce((a,q)=>a+q[0],0),G=E.nextPerks(c.perks,t).filter(o=>o.deck).map(o=>{const y=ev(o.ticks),n=o.boxes;return{i:o.i,u:(y.u-x.u)/n,g:(y.g-x.g)/n,b:(x.b-y.b)/n,uu:(y.uu-x.uu)/n,ub:(x.ub-y.ub)/n,rel:x.v.reduce((a,q,i)=>a+q[0]*(q[1]-y.v[i][1])/q[1],0)/TW/n}});
  if(G.length<2)continue;const m=Math.max(...G.map(z=>z.rel));if(m<=1e-6)continue;console.log('P\t'+[GM,L,boost,team,reach,harder,maxS].join(',')+'\t'+ci+'.'+st+'\t'+JSON.stringify(G.map(z=>[z.i,+(z.rel/m).toFixed(5),+(z.u+.25*z.b).toFixed(5)])));for(const [k,f] of Object.entries(S)){const s=G.map(f),i=s.indexOf(Math.max(...s));T[k][0]++;T[k][1]+=G[i].rel>=m-1e-9;T[k][2]+=(m-G[i].rel)/m}}
 cache.forEach((_,k)=>{if(!k.startsWith('base|'))cache.delete(k)})}
console.error('time',(Date.now()-t0)/1000,'its',its);console.log('R\t'+[GM,L,boost,team,reach,harder,maxS].join(',')+'\t'+JSON.stringify(T));

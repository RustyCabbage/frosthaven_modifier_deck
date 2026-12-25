import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync(process.argv[2],'utf8'),grab=id=>new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(html)[1];
const box={Math,Map,Set,console};box.self=box;vm.runInNewContext(grab('engine'),box);const E=box.FHEngine,D=JSON.parse(grab('fh-data'));
const all=D.open.concat(D.locked.map(b=>JSON.parse(Buffer.from(b.blob,'base64').toString('utf8'))));const c=all[+process.argv[3]];
for(const [L,bonus,N] of [[1,0,3],[1,2,3],[5,1,5]]){const left=D.left[Math.ceil(L/2)],cs=E.typical({values:c.attacks.filter(a=>a[0]<=L).map(a=>a[1]),bonus,adv:0,dis:0,left}),memo=new Map();
 const val=(t,w)=>{const d=E.buildDeck(c.perks,t,{});if(d.problems.length)return[-9,-9];const k=JSON.stringify(d.cards.map(x=>[x.key,x.n]).sort());let v=memo.get(k);if(!v){const r=E.combine(d,cs,{});v=[r.useful,E.badness(r.mods)];memo.set(k,v)}return v};
 for(const w of [1,.25]){const sc=t=>{const v=val(t);return v[0]-w*v[1]};let g=c.perks.map(()=>0),n=0;const b0=sc(g);
  while(n<N){let best=null;for(const o of E.nextPerks(c.perks,g)){if(n+o.boxes>N)continue;const s=(sc(o.ticks)-sc(g))/o.boxes;if(!best||s>best.s+1e-12)best={s,o}}if(!best)break;g=best.o.ticks;n+=best.o.boxes}
  let top=-9;const rec=(i,left,t)=>{if(!left||i===c.perks.length){top=Math.max(top,sc(t));return}const p=c.perks[i];for(let k=0;k<=Math.min(left,p.count);k++){if(p.combined&&k&&k<p.count)continue;if(k&&!(p.add||p.remove))break;const u=t.slice();u[i]=k;rec(i+1,left-k,u)}};rec(0,N,c.perks.map(()=>0));
  console.log(['A11',+process.argv[3],L,bonus,N,w,((top-sc(g))/(top-b0)).toFixed(5),memo.size].join(' '))}}

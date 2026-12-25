import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync(process.argv[2],'utf8'),grab=id=>new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(html)[1];
const box={Math,Map,Set,console};box.self=box;vm.runInNewContext(grab('engine'),box);const E=box.FHEngine,D=JSON.parse(grab('fh-data'));
const all=D.open.concat(D.locked.map(b=>JSON.parse(Buffer.from(b.blob,'base64').toString('utf8'))));const R=E.rng(20261225),ri=n=>Math.floor(R()*n);
const cases=[],ans=[];const OK=new Set(['pierce','cond','push','track']);
for(let i=0;i<120;i++){const c=all[i%17];let ticks,deck,tries=0;do{ticks=c.perks.map(p=>R()<.5?ri(p.count+1):0);deck=E.buildDeck(c.perks,ticks,{bless:ri(3)*(R()<.4),curse:ri(3)*(R()<.4)})}while(tries++<200&&!deck.cards.every(t=>(t.fx||[]).every(f=>OK.has(f.k))));if(tries>200)continue;
 deck.adv=[];const nT=R()<.6?1:2,mode=['none','adv','dis'][i%3];
 const targets=Array.from({length:nT},()=>({shield:ri(4),hp:R()<.3?1+ri(8):null,poison:R()<.25,ward:R()<.2,brittle:R()<.2,adv:mode==='adv',dis:mode==='dis',s:{}}));
 const setup={attack:1+ri(6),pierce:R()<.3?1+ri(2):0,attacks:1,order:'addFirst',advRule:'damage',ctx:{},targets,extras:[]};
 const r=E.evaluate(deck,setup,{budget:3e6,n:1000000});
 let id=1;const fxid={};cases.push({id:i,deck:deck.cards.map(t=>({count:t.n,face:t.miss?'miss':t.x2?'x2':t.v,rolling:!!t.roll,bless_or_curse:!!t.gone,effects:(t.fx||[]).map(f=>f.k==='pierce'?{pierce:f.n}:f.k==='cond'&&/poison|brittle/.test(f.cond)?{condition:f.cond}:{other:'e'+(fxid[f.label]??=id++)})})),setup:{attack:setup.attack,pierce:setup.pierce,mode,targets:targets.map(({shield,hp,poison,ward,brittle})=>({shield,hp,poison,ward,brittle}))}});
 ans.push({id:i,method:r.method,n:r.n,dist:r.total.dist,mods:r.total.mods.map(m=>[m.v,m.p]),t:r.targets.map(o=>o.dist)});}
fs.writeFileSync(process.argv[3]+'/blind/cases.json',JSON.stringify(cases));fs.writeFileSync(process.argv[3]+'/answers.json',JSON.stringify(ans));
console.log(cases.length,'cases; exact',ans.filter(a=>a.method==='exact').length,'two targets',cases.filter(c=>c.setup.targets.length>1).length)

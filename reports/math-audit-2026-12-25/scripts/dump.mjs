import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync(process.argv[2],'utf8'),grab=id=>new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(html)[1];
const box={Math,Map,Set,console};box.self=box;vm.runInNewContext(grab('engine'),box);const E=box.FHEngine,D=JSON.parse(grab('fh-data'));
const all=D.open.concat(D.locked.map(b=>JSON.parse(Buffer.from(b.blob,'base64').toString('utf8'))));const R=E.rng(7),ri=n=>Math.floor(R()*n);
const out=all.map(c=>({id:c.id,perks:c.perks.map(p=>p.count),attacks:c.attacks,decks:Array.from({length:300},(_,i)=>{const f=[0,.3,.6,1][i%4],t=c.perks.map(p=>R()<f?1+ri(p.count):0);const d=E.buildDeck(c.perks,t,{});return{t,problems:d.problems.length,cards:d.cards.map(x=>[x.n,x.miss?'miss':x.x2?'x2':x.v,!!x.roll,(x.fx||[]).map(f=>f.k==='per'||f.k==='instead'||f.k==='kill'||f.k==='store'||f.k==='moved'||f.k==='splash'?'custom':f.label)])}})}));
fs.writeFileSync('decks.json',JSON.stringify({out,left:D.left}));

import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync(process.argv[2],'utf8'),grab=id=>new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(html)[1];
const box={Math,Map,Set,console};box.self=box;vm.runInNewContext(grab('engine'),box);const E=box.FHEngine,D=JSON.parse(grab('fh-data'));
const all=D.open.concat(D.locked.map(b=>JSON.parse(Buffer.from(b.blob,'base64').toString('utf8'))));const out=[];
for(const c of all)for(const L of [1,5,9]){const cs=E.typical({values:c.attacks.filter(a=>a[0]<=L).map(a=>a[1]),bonus:L===5?1:0,adv:0,dis:0,left:D.left[Math.ceil(L/2)]});const t0=c.perks.map((p,i)=>L===5&&i%2?p.count:0);const r=E.rankPerks(c.perks,t0,{},cs,{});
 out.push({id:c.id,L,t0,base:[r.base,r.useful,E.badness(r.mods)],g:r.list.map(o=>[o.i,o.boxes,o.gain,o.useful,E.badness(r.mods)-E.badness(o.mods)])})}
fs.writeFileSync('a6.json',JSON.stringify(out));

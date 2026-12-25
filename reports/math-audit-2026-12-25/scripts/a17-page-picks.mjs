import fs from 'node:fs';import vm from 'node:vm';
const h=fs.readFileSync(process.argv[2],'utf8'),g=id=>new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`).exec(h)[1],b={Math,Map,Set,console};b.self=b;vm.runInNewContext(g('engine'),b);const E=b.FHEngine,DD=JSON.parse(g('fh-data')).games;
const kind={};
for(const [gm,D] of Object.entries(DD)){const all=D.open.concat(D.locked.map(x=>({...JSON.parse(Buffer.from(x.blob,'base64').toString('utf8')),locked:1})));
 for(const up of [1,2]){let n=0,ch=0,loss=0;const ex=[];
 for(const c of all)for(const L of [1,3,5,7]){const u=Math.ceil(L/2);if(u+up>7)continue;const rk=l=>{const r=E.rankPerks(c.perks,c.perks.map(()=>0),{},E.typical({rules:D.rules,values:c.attacks.filter(a=>a[0]<=L).map(a=>a[1]),bonus:0,shieldBonus:1,adv:0,dis:0,left:D.left[l]}),{});return new Map(r.list.map(o=>[o.i,E.perkScore(r,o)/o.boxes]))};
  const a=rk(u),z=rk(u+up),top=m=>[...m].sort((x,y)=>y[1]-x[1])[0],[ia]=top(a),[iz,vz]=top(z);n++;if(ia!==iz){ch++;loss+=(vz-z.get(ia))/vz;if(!c.locked)ex.push(`${c.name} L${L}: ${c.perks[ia].text} -> ${c.perks[iz].text} (lead ${(vz-z.get(ia)).toFixed(3)})`)}}
 console.log(gm,'+'+up,'top pick changes',ch,'of',n,'mean score given up when it does',ch?(100*loss/ch).toFixed(1)+'%':'-');if(up===2)console.log(ex.map(x=>'   '+x).join('\n'))}}

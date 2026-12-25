import fs from 'node:fs';
const html=fs.readFileSync(process.argv[2],'utf8');const D=JSON.parse(/<script[^>]*id="fh-data"[^>]*>([\s\S]*?)<\/script>/.exec(html)[1]);
const cl=D.open.map(c=>c.attacks).concat(D.locked.map(b=>JSON.parse(Buffer.from(b.blob,'base64').toString('utf8')).attacks));
for(const bonus of [0,1,2]){let T=[0,0,0,0];for(let lvl=1;lvl<=9;lvl++){const left=D.left[Math.ceil(lvl/2)];let t=[0,0,0,0];
 for(const a of cl){const v=a.filter(x=>x[0]<=lvl).map(x=>x[1]+bonus);for(const A of v)left.forEach((l,s)=>l.forEach((w,h)=>{const d=m=>Math.max(0,Math.max(0,A+m)-s);if(h>0&&d(0)>=h){w/=v.length;t[0]+=w;if(d(-1)<h)t[1]+=w;if(d(-2)<h)t[2]+=w;t[3]+=w}}))}
 if([1,5,9].includes(lvl))console.log('+'+bonus,'level',lvl,'spoiled by -1',(t[1]/t[0]).toFixed(2),'-2',(t[2]/t[0]).toFixed(2),'miss 1');t.forEach((x,i)=>T[i]+=x)}
 console.log('+'+bonus,'ALL -1',(T[1]/T[0]).toFixed(3),'-2',(T[2]/T[0]).toFixed(3))}

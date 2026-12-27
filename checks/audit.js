// Psychometric audit of static items: key-length cue, option overlap, repeated stems
const fs=require('fs'),vm=require('vm');const files=['maths.js','bank.js','bank2.js','bank3.js','bank4.js','maths2.js','cape1.js','cape2.js','cape3.js'].filter(f=>fs.existsSync(f));
const c={console,Math,ROWS:[]};vm.createContext(c);
let src=files.map(f=>fs.readFileSync(f,'utf8')).join('\n')+';for(const k in POOL)for(const r of POOL[k])ROWS.push([k,r])';
vm.runInContext(src,c);const by={};let stems={};
for(const [k,r] of c.ROWS){const t=k.split('.')[0],L=r.slice(1,5).map(s=>s.replace(/<[^>]+>/g,'').length),mx=Math.max(...L.slice(1)),b=by[t]??={n:0,long:0,big:0,short:0};b.n++;if(L[0]>mx)b.long++;if(L[0]>mx*1.2&&L[0]-mx>5){b.big++;if(process.argv[2]===t||process.argv[2]==='all')console.log(k,'|',r[0].slice(0,70),'|',r.slice(1,5).join(' / '))}if(L[0]<Math.min(...L.slice(1)))b.short++;if(r.length!==6)console.log('ROWLEN',k,r.length,r[0]);if(new Set(r.slice(1,5)).size<4)console.log('DUPOPT',r[0]);if(stems[r[0]])console.log('DUPSTEM',r[0]);stems[r[0]]=1;}
let N=0,G=0,B=0;for(const t in by){N+=by[t].n;G+=by[t].long;B+=by[t].big}console.table(by);console.log('items',N,'key longest',(G/N*100).toFixed(0)+'% (chance 25%)','key much longer',(B/N*100).toFixed(0)+'%');

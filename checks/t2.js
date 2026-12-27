const fs=require('fs'),vm=require('vm');const c={console,Math};vm.createContext(c);
vm.runInContext(['maths','bank','bank2','bank3','bank4','maths2','cape1','cape2','cape3'].map(f=>fs.readFileSync(f+'.js','utf8')).join('\n')+`
let bad=0,cnt=0;for(const [k,s] of Object.entries(SUBJ)){let tot=0,nt=0;for(const m of s.mods)for(const [t,w,mw] of m[1]){tot+=mw??w;nt++;if(!T[t])console.log('no topic',t)}console.log(k,tot,nt,s.mods.map(m=>m[1].reduce((a,b)=>a+(b[2]??b[1]),0)).join('/'))}
const u={};for(const t of Object.values(T))for(const s of t.skills){cnt++;let ok=0,set=new Set;for(let i=0;i<3000;i++){let q;try{q=s.g()}catch(e){u[s.k]=e.message;break}if(!q)continue;ok++;set.add(q.q+(q.fig||''));if(q.o.length!==4||new Set(q.o).size!==4||q.o[q.a]===undefined)bad++;const z=[q.q,...q.o,...q.sol].join('|').replace(/<svg.*?<\\/svg>/g,'');if(/NaN|undefined|Infinity|null|\\d\\.\\d{5,}|\\+ −|− −|=\\s*-|e[+-]\\d/.test(z)&&!u[s.k])u[s.k]=z.replace(/<[^>]+>/g,' ').slice(0,240)}if(ok<80||set.size<4)console.log('few',s.k,ok,set.size)}
console.log('skills',cnt,'topics',Object.keys(T).length,'bad',bad);console.log(u);
for(const l of LONG){if(!SUBJ[l.s]||!T[l.t])console.log('long?',l.id);for(const p of l.p){const m=[...p[2].matchAll(/\\[(\\d+)\\]/g)].reduce((a,b)=>a+ +b[1],0);if(m&&m!==p[1])console.log('MARKS',l.id,p[0].slice(0,30),m,p[1])}}
`,c);
